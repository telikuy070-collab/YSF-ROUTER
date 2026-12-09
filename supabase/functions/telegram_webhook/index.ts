import { withCors, json, error } from "../_shared/http.ts";
import { getSupabaseClient } from "../_shared/supabase.ts";
import {
  answerCallback,
  backKeyboard,
  editMessage,
  escapeHtml,
  formatLead,
  getTelegramConfig,
  inlineKeyboard,
  leadKeyboard,
  mainKeyboard,
  sendMessage,
  sourceLabel,
} from "../_shared/telegram.ts";
import {
  contactsText,
  digestText,
  getCategoryRows,
  getCountries,
  getLatestLeads,
  getLeadById,
  getLeadStats,
  getLeadsByCategory,
  getQueueStats,
  getSourceHealth,
  getTelegramChatRows,
  getTopLeads,
  searchLeads,
  statsText,
} from "../_shared/telegram-data.ts";
import { extractChatRefs, normalizeChatRef } from "../_shared/chat-ref.ts";

const WEBHOOK_SECRET = Deno.env.get("TELEGRAM_WEBHOOK_SECRET") || "";

type Sb = ReturnType<typeof getSupabaseClient>;
type SourceFilter = "all" | "web" | "telegram";

function chatAllowed(configChatId: string, chat: { id?: number; username?: string }): boolean {
  const configured = String(configChatId).replace(/^@/, "").toLowerCase();
  return configured === String(chat.id) || (!!chat.username && configured === chat.username.toLowerCase());
}

function sourceFromArg(value?: string): SourceFilter {
  const arg = String(value || "all").toLowerCase();
  return arg === "web" || arg === "telegram" ? arg : "all";
}

function formatTime(value?: string | null): string {
  return value ? value.slice(0, 16).replace("T", " ") : "";
}

function helpText(): string {
  return [
    "<b>YSF Router</b> — центр цифрового спроса",
    "",
    "<b>Спрос</b>",
    "/leads [all|web|telegram] — топ лидов",
    "/last [N] — свежие лиды",
    "/find текст — поиск по лидам",
    "/digest [all|web|telegram] — дайджест",
    "",
    "<b>Аналитика</b>",
    "/stats [all|web|telegram] — статистика",
    "/categories [all|web|telegram] — категории",
    "/countries [all|web|telegram] — страны",
    "",
    "<b>Управление</b>",
    "/sources — состояние источников",
    "/queue — очередь классификации",
    "/chats — чаты userbot",
    "/addchat ссылка|@ник|ID — добавить чат",
    "/removechat ссылка|@ник|ID — убрать чат",
    "/pause и /resume — парсеры",
    "/id — chat id",
    "",
    "Просто пришли ссылку t.me/..., @username или -100... — добавлю автоматически.",
  ].join("\n");
}

function chatState(row: { enabled: boolean; status: string }): string {
  if (!row.enabled) return "пауза";
  if (row.status === "error") return "ошибка";
  if (row.status === "active") return "активен";
  return "ожидает";
}

async function respond(
  token: string,
  chatId: string,
  messageId: number | undefined,
  text: string,
  keyboard?: Record<string, unknown>
) {
  if (messageId) {
    try {
      await editMessage(token, chatId, messageId, text, keyboard);
      return;
    } catch {
      // fall back to a new message when edit is not possible
    }
  }
  await sendMessage(token, chatId, text, keyboard);
}

function leadCardText(lead: any): string {
  const contacts = ((lead.lead_contacts || []) as Array<{ kind: string; value: string }>)
    .filter((c) => c.kind === "phone" || c.kind === "telegram")
    .slice(0, 2)
    .map((c) => c.value);
  return [formatLead(lead), contacts.length ? `Контакты: <code>${escapeHtml(contacts.join(", "))}</code>` : null]
    .filter(Boolean)
    .join("\n");
}

async function sendLeadCards(
  token: string,
  chatId: string,
  leads: any[],
  emptyText: string,
  backAction = "menu"
) {
  if (!leads.length) {
    await sendMessage(token, chatId, emptyText, backKeyboard(backAction));
    return;
  }
  for (const lead of leads) {
    await sendMessage(token, chatId, leadCardText(lead), leadKeyboard(lead.id));
  }
}

async function setPaused(supabase: Sb, paused: boolean) {
  await supabase
    .from("parser_settings")
    .update({ paused, updated_at: new Date().toISOString() })
    .eq("id", 1);
}

async function addChats(supabase: Sb, token: string, chatId: string, refs: string[], messageId?: number) {
  const unique = [...new Set(refs)].slice(0, 5);
  if (!unique.length) {
    await respond(
      token,
      chatId,
      messageId,
      "Не нашёл ссылку или ID. Пример: <code>/addchat https://t.me/channel</code> или просто пришли ссылку.",
      backKeyboard("chats:add")
    );
    return;
  }
  const now = new Date().toISOString();
  const { error: upsertError } = await supabase.from("telegram_chats").upsert(
    unique.map((chat_ref) => ({
      chat_ref,
      enabled: true,
      status: "pending",
      last_error: null,
      updated_at: now,
    })),
    { onConflict: "chat_ref" }
  );

  if (upsertError) {
    await respond(token, chatId, messageId, `Не удалось добавить: ${escapeHtml(upsertError.message)}`, backKeyboard("chats"));
    return;
  }

  const lines = [
    `<b>Добавлено чатов: ${unique.length}</b>`,
    unique.map((ref) => `• <code>${escapeHtml(ref)}</code>`).join("\n"),
    "",
    "Userbot подключит их в течение 30 секунд и покажет статус в /chats.",
    "Для приватных invite-ссылок аккаунт должен уже состоять в чате.",
  ];
  await respond(
    token,
    chatId,
    messageId,
    lines.join("\n"),
    inlineKeyboard([
      [
        { text: "Открыть чаты", callback_data: "chats" },
        { text: "Добавить ещё", callback_data: "chats:add" },
      ],
      [{ text: "В меню", callback_data: "menu" }],
    ])
  );
}

async function removeChats(supabase: Sb, token: string, chatId: string, refs: string[]) {
  const unique = [...new Set(refs)];
  if (!unique.length) {
    await sendMessage(token, chatId, "Укажи ссылку, @ник или ID: <code>/removechat @channel</code>.", backKeyboard("chats"));
    return;
  }
  const { error: deleteError } = await supabase.from("telegram_chats").delete().in("chat_ref", unique);
  await sendMessage(
    token,
    chatId,
    deleteError
      ? `Не удалось удалить: ${escapeHtml(deleteError.message)}`
      : `Удалено: ${unique.map((ref) => `<code>${escapeHtml(ref)}</code>`).join(", ")}. История лидов сохранена.`,
    backKeyboard("chats")
  );
}

async function chatsView(supabase: Sb, token: string, chatId: string, messageId?: number) {
  const rows = await getTelegramChatRows(supabase, 8);
  const active = rows.filter((r) => r.enabled && r.status === "active").length;
  const errors = rows.filter((r) => r.enabled && r.status === "error").length;

  if (!rows.length) {
    await respond(
      token,
      chatId,
      messageId,
      "<b>Чаты userbot</b>\nПока пусто. Пришли ссылку t.me/..., @username или -100...",
      inlineKeyboard([
        [{ text: "Как добавить", callback_data: "chats:add" }],
        [{ text: "В меню", callback_data: "menu" }],
      ])
    );
    return;
  }

  const lines = [
    "<b>Чаты userbot</b>",
    `Активны: ${active} · Ошибки: ${errors} · Всего: ${rows.length}`,
    "",
    ...rows.map((row) => {
      const title = escapeHtml(row.title || row.chat_ref);
      const state = chatState(row as { enabled: boolean; status: string });
      const errorText = row.enabled && row.last_error ? ` · ${escapeHtml(String(row.last_error).slice(0, 48))}` : "";
      return `${row.enabled ? "●" : "○"} <b>${title}</b> — <code>${escapeHtml(row.chat_ref)}</code> · ${state}${errorText}`;
    }),
  ];

  const keyboard = inlineKeyboard([
    ...rows.map((row) => [
      {
        text: `${row.enabled ? "Выключить" : "Включить"} ${String(row.title || row.chat_ref).slice(0, 24)}`,
        callback_data: `chat:toggle:${row.id}`,
      },
      { text: "Удалить", callback_data: `chat:delask:${row.id}` },
    ]),
    [
      { text: "Обновить", callback_data: "chats" },
      { text: "Добавить чат", callback_data: "chats:add" },
    ],
    [{ text: "В меню", callback_data: "menu" }],
  ]);
  await respond(token, chatId, messageId, lines.join("\n"), keyboard);
}

async function sourcesView(supabase: Sb, token: string, chatId: string, messageId?: number) {
  const { sources, paused } = await getSourceHealth(supabase);
  const lines = ["<b>Источники</b>", paused ? "Парсеры: пауза" : "Парсеры: активны", ""];
  for (const source of sources) {
    const state = !source.enabled
      ? "выключен"
      : source.status === "error"
        ? "ошибка"
        : source.status === "active"
          ? "активен"
          : "ожидает";
    const last = source.last_run_at ? ` · ${formatTime(source.last_run_at)}` : "";
    const errorText = source.enabled && source.last_error ? `\n<code>${escapeHtml(String(source.last_error).slice(0, 90))}</code>` : "";
    lines.push(`<b>${escapeHtml(source.name || source.key)}</b> — ${state}${last}${errorText}`);
  }
  const keyboard = inlineKeyboard([
    [
      { text: paused ? "Возобновить парсеры" : "Пауза парсеров", callback_data: paused ? "resume" : "pause" },
    ],
    [
      { text: "Обновить", callback_data: "sources" },
      { text: "Очередь", callback_data: "queue" },
    ],
    [{ text: "В меню", callback_data: "menu" }],
  ]);
  await respond(token, chatId, messageId, lines.join("\n"), keyboard);
}

async function queueView(supabase: Sb, token: string, chatId: string, messageId?: number) {
  const queue = await getQueueStats(supabase);
  const lines = [
    "<b>Очередь и приём</b>",
    `Ждут классификации: <b>${queue.pendingTotal}</b>`,
    ...queue.pendingBySource.map(([source, count]) => `• ${escapeHtml(sourceLabel(source))}: ${count}`),
    "",
    `Последнее из Telegram: ${queue.lastTelegramAt ? formatTime(queue.lastTelegramAt) : "нет данных"}`,
    `Чаты: ${queue.activeChats} активны · ${queue.errorChats} с ошибкой · всего ${queue.totalChats}`,
  ];
  const keyboard = inlineKeyboard([
    [
      { text: "Обновить", callback_data: "queue" },
      { text: "Источники", callback_data: "sources" },
    ],
    [{ text: "В меню", callback_data: "menu" }],
  ]);
  await respond(token, chatId, messageId, lines.join("\n"), keyboard);
}

async function categoriesView(supabase: Sb, token: string, chatId: string, source: SourceFilter, messageId?: number) {
  const rows = await getCategoryRows(supabase, source, 8);
  if (!rows.length) {
    await respond(token, chatId, messageId, "Категорий пока нет.", backKeyboard("categories:all"));
    return;
  }
  const lines = ["<b>Цифровые категории</b>", ...rows.map((row) => `${escapeHtml(row.name)}: <b>${row.count}</b>`)];
  const buttons = rows.map((row) => ({
    text: `${row.name} (${row.count})`.slice(0, 40),
    callback_data: `cat:${row.id}`,
  }));
  const keyboardRows: Array<Array<{ text: string; callback_data: string }>> = [];
  for (let i = 0; i < buttons.length; i += 2) keyboardRows.push(buttons.slice(i, i + 2));
  keyboardRows.push([
    { text: "Обновить", callback_data: "categories:all" },
    { text: "В меню", callback_data: "menu" },
  ]);
  await respond(token, chatId, messageId, lines.join("\n"), inlineKeyboard(keyboardRows));
}

async function sendTop(supabase: Sb, token: string, chatId: string, source: SourceFilter) {
  const leads = await getTopLeads(supabase, 5, source);
  await sendLeadCards(token, chatId, leads, "Спрос пока не найден.", "leads:" + source);
}

async function sendLatest(supabase: Sb, token: string, chatId: string, limit: number) {
  const leads = await getLatestLeads(supabase, limit, "all");
  await sendLeadCards(token, chatId, leads, "Свежих лидов нет.", "latest");
}

async function sendFind(supabase: Sb, token: string, chatId: string, query: string) {
  const leads = await searchLeads(supabase, query, 5, "all");
  await sendLeadCards(token, chatId, leads, `По запросу «${escapeHtml(query)}» ничего не найдено.`, "menu");
}

async function sendCategoryLeads(
  supabase: Sb,
  token: string,
  chatId: string,
  categoryId: number,
  messageId?: number
) {
  const leads = await getLeadsByCategory(supabase, categoryId, 5);
  const name = leads[0]?.digital_category?.name || "Категория";
  await respond(
    token,
    chatId,
    messageId,
    `<b>${escapeHtml(name)}</b>\nЛидов: ${leads.length}`,
    backKeyboard("categories:all")
  );
  await sendLeadCards(token, chatId, leads, "В этой категории пока пусто.", "categories:all");
}

async function archiveLead(supabase: Sb, leadId: string): Promise<boolean> {
  const { error: updateError } = await supabase
    .from("leads")
    .update({ status: "archived", updated_at: new Date().toISOString() })
    .eq("id", leadId);
  return !updateError;
}

async function handleCommand(
  supabase: Sb,
  token: string,
  chatId: string,
  fullText: string
) {
  const parts = fullText.trim().split(/\s+/);
  const baseCommand = parts[0].replace(/@\w+$/, "").toLowerCase();
  const arg = parts[1] || "";

  if (baseCommand === "/start" || baseCommand === "/help" || baseCommand === "/menu") {
    await sendMessage(token, chatId, helpText(), mainKeyboard());
    return;
  }
  if (baseCommand === "/status") {
    await sourcesView(supabase, token, chatId);
    return;
  }
  if (baseCommand === "/stats") {
    const source = sourceFromArg(arg);
    await sendMessage(token, chatId, statsText(await getLeadStats(supabase, source), source), mainKeyboard());
    return;
  }
  if (baseCommand === "/top" || baseCommand === "/leads") {
    await sendTop(supabase, token, chatId, sourceFromArg(arg));
    return;
  }
  if (baseCommand === "/last") {
    const parsed = Number(arg);
    const limit = Number.isFinite(parsed) && parsed > 0 ? Math.min(10, Math.floor(parsed)) : 5;
    await sendLatest(supabase, token, chatId, limit);
    return;
  }
  if (baseCommand === "/find" || baseCommand === "/search") {
    const query = parts.slice(1).join(" ").trim();
    if (!query) {
      await sendMessage(token, chatId, "Напиши, что искать: <code>/find сайт</code>.", backKeyboard("menu"));
      return;
    }
    await sendFind(supabase, token, chatId, query);
    return;
  }
  if (baseCommand === "/digest") {
    const source = sourceFromArg(arg);
    const [stats, leads] = await Promise.all([getLeadStats(supabase, source), getTopLeads(supabase, 5, source)]);
    await sendMessage(token, chatId, digestText(stats, leads, source), mainKeyboard());
    return;
  }
  if (baseCommand === "/pause") {
    await setPaused(supabase, true);
    await sendMessage(token, chatId, "Парсеры поставлены на паузу.", mainKeyboard());
    return;
  }
  if (baseCommand === "/resume") {
    await setPaused(supabase, false);
    await sendMessage(token, chatId, "Парсеры снова активны.", mainKeyboard());
    return;
  }
  if (baseCommand === "/chats") {
    await chatsView(supabase, token, chatId);
    return;
  }
  if (baseCommand === "/addchat" || baseCommand === "/add") {
    const value = parts.slice(1).join(" ").trim();
    if (!value) {
      await sendMessage(
        token,
        chatId,
        "Пришли ссылку, @ник или ID. Можно несколько через запятую.\nПример: <code>/addchat https://t.me/channel</code>",
        backKeyboard("chats:add")
      );
      return;
    }
    let refs = extractChatRefs(value).refs;
    if (!refs.length) {
      refs = value
        .split(/[\s,;]+/)
        .map((part) => normalizeChatRef(part))
        .filter((ref): ref is string => Boolean(ref));
    }
    await addChats(supabase, token, chatId, refs);
    return;
  }
  if (baseCommand === "/removechat" || baseCommand === "/rmchat" || baseCommand === "/delchat") {
    const value = parts.slice(1).join(" ").trim();
    const refs = extractChatRefs(value).refs;
    const fallback = value
      .split(/[\s,;]+/)
      .map((part) => normalizeChatRef(part))
      .filter((ref): ref is string => Boolean(ref));
    await removeChats(supabase, token, chatId, refs.length ? refs : fallback);
    return;
  }
  if (baseCommand === "/sources" || baseCommand === "/health") {
    await sourcesView(supabase, token, chatId);
    return;
  }
  if (baseCommand === "/queue") {
    await queueView(supabase, token, chatId);
    return;
  }
  if (baseCommand === "/categories") {
    await categoriesView(supabase, token, chatId, sourceFromArg(arg));
    return;
  }
  if (baseCommand === "/countries" || baseCommand === "/cities") {
    const source = sourceFromArg(arg);
    const lines = await getCountries(supabase, source);
    await sendMessage(token, chatId, lines.length ? lines.join("\n") : "Нет данных.", backKeyboard("menu"));
    return;
  }
  if (baseCommand === "/id") {
    await sendMessage(token, chatId, `Chat ID: <code>${escapeHtml(chatId)}</code>`);
    return;
  }

  const { refs, invalid } = extractChatRefs(fullText);
  if (refs.length) {
    await addChats(supabase, token, chatId, refs);
    return;
  }
  if (invalid.length) {
    await sendMessage(
      token,
      chatId,
      `Не понял ссылку: <code>${escapeHtml(invalid.join(", "))}</code>.\n\n` + helpText(),
      mainKeyboard()
    );
    return;
  }
  await sendMessage(token, chatId, "Неизвестная команда.\n\n" + helpText(), mainKeyboard());
}

async function handleCallback(
  supabase: Sb,
  token: string,
  callbackId: string,
  chatId: string,
  messageId: number | undefined,
  data: string
) {
  if (data === "top") {
    await answerCallback(token, callbackId);
    await sendTop(supabase, token, chatId, "all");
    return;
  }
  if (data === "addchat_help") {
    await answerCallback(token, callbackId);
    await respond(token, chatId, messageId, helpText(), mainKeyboard());
    return;
  }
  if (data.startsWith("contact:")) {
    const lead = await getLeadById(supabase, data.slice("contact:".length));
    await answerCallback(token, callbackId);
    if (lead) await sendMessage(token, chatId, contactsText(lead), leadKeyboard(lead.id));
    else await sendMessage(token, chatId, "Лид не найден.", backKeyboard("menu"));
    return;
  }
  if (data.startsWith("tog:") || data.startsWith("rm:")) {
    const chatRowId = data.split(":")[1];
    if (chatRowId) {
      if (data.startsWith("tog:")) {
        const { data: row } = await supabase
          .from("telegram_chats")
          .select("enabled")
          .eq("id", chatRowId)
          .maybeSingle();
        if (row) {
          await supabase
            .from("telegram_chats")
            .update({
              enabled: !row.enabled,
              status: row.enabled ? "disabled" : "pending",
              updated_at: new Date().toISOString(),
            })
            .eq("id", chatRowId);
        }
      } else {
        await supabase.from("telegram_chats").delete().eq("id", chatRowId);
      }
    }
    await answerCallback(token, callbackId);
    await chatsView(supabase, token, chatId, messageId);
    return;
  }

  const [action, arg1, arg2] = data.split(":");

  if (action === "menu") {
    await answerCallback(token, callbackId);
    await respond(token, chatId, messageId, helpText(), mainKeyboard());
    return;
  }
  if (action === "stats") {
    const source = sourceFromArg(arg1);
    await answerCallback(token, callbackId);
    await respond(token, chatId, messageId, statsText(await getLeadStats(supabase, source), source), mainKeyboard());
    return;
  }
  if (action === "digest") {
    const source = sourceFromArg(arg1);
    await answerCallback(token, callbackId);
    const [stats, leads] = await Promise.all([getLeadStats(supabase, source), getTopLeads(supabase, 5, source)]);
    await respond(token, chatId, messageId, digestText(stats, leads, source), mainKeyboard());
    return;
  }
  if (action === "leads") {
    const source = sourceFromArg(arg1);
    await answerCallback(token, callbackId);
    await sendTop(supabase, token, chatId, source);
    return;
  }
  if (action === "latest") {
    await answerCallback(token, callbackId);
    await sendLatest(supabase, token, chatId, 5);
    return;
  }
  if (action === "sources" || action === "status") {
    await answerCallback(token, callbackId);
    await sourcesView(supabase, token, chatId, messageId);
    return;
  }
  if (action === "queue") {
    await answerCallback(token, callbackId);
    await queueView(supabase, token, chatId, messageId);
    return;
  }
  if (action === "categories") {
    await answerCallback(token, callbackId);
    await categoriesView(supabase, token, chatId, sourceFromArg(arg1), messageId);
    return;
  }
  if (action === "cat") {
    const categoryId = Number(arg1);
    await answerCallback(token, callbackId);
    if (Number.isFinite(categoryId)) await sendCategoryLeads(supabase, token, chatId, categoryId);
    return;
  }
  if (action === "pause" || action === "resume") {
    await setPaused(supabase, action === "pause");
    await answerCallback(token, callbackId, action === "pause" ? "Пауза включена" : "Парсеры активны");
    await sourcesView(supabase, token, chatId, messageId);
    return;
  }
  if (action === "chats" && arg1 === "add") {
    await answerCallback(token, callbackId);
    await respond(
      token,
      chatId,
      messageId,
      [
        "<b>Добавить чат</b>",
        "Пришли ссылку или ID — добавлю автоматически.",
        "",
        "Примеры:",
        "• <code>https://t.me/channel</code>",
        "• <code>@channel</code>",
        "• <code>-1001234567890</code>",
        "• <code>https://t.me/+invite</code> (аккаунт должен состоять)",
        "",
        "Можно несколько через запятую.",
      ].join("\n"),
      backKeyboard("chats")
    );
    return;
  }
  if (action === "chats") {
    await answerCallback(token, callbackId);
    await chatsView(supabase, token, chatId, messageId);
    return;
  }
  if (action === "chat") {
    const chatRowId = arg2;
    if (arg1 === "toggle" && chatRowId) {
      const { data: row } = await supabase
        .from("telegram_chats")
        .select("enabled")
        .eq("id", chatRowId)
        .maybeSingle();
      if (row) {
        await supabase
          .from("telegram_chats")
          .update({
            enabled: !row.enabled,
            status: row.enabled ? "disabled" : "pending",
            updated_at: new Date().toISOString(),
          })
          .eq("id", chatRowId);
        await answerCallback(token, callbackId, row.enabled ? "Чат выключен" : "Чат включён");
      } else {
        await answerCallback(token, callbackId, "Чат не найден");
      }
    }
    if (arg1 === "delask" && chatRowId) {
      const { data: row } = await supabase
        .from("telegram_chats")
        .select("title, chat_ref")
        .eq("id", chatRowId)
        .maybeSingle();
      await answerCallback(token, callbackId);
      await respond(
        token,
        chatId,
        messageId,
        `<b>Удалить чат?</b>\n${escapeHtml(row?.title || row?.chat_ref || "чат")}\nИстория лидов сохранится.`,
        inlineKeyboard([
          [
            { text: "Удалить", callback_data: `chat:delete:${chatRowId}` },
            { text: "Отмена", callback_data: "chats" },
          ],
        ])
      );
      return;
    }
    if (arg1 === "delete" && chatRowId) {
      await supabase.from("telegram_chats").delete().eq("id", chatRowId);
      await answerCallback(token, callbackId, "Чат удалён");
    }
    await chatsView(supabase, token, chatId, messageId);
    return;
  }
  if (action === "lead") {
    const leadId = arg2;
    if (arg1 === "contacts" && leadId) {
      const lead = await getLeadById(supabase, leadId);
      await answerCallback(token, callbackId);
      if (!lead) {
        await sendMessage(token, chatId, "Лид не найден.", backKeyboard("menu"));
      } else {
        await sendMessage(token, chatId, contactsText(lead), leadKeyboard(lead.id));
      }
      return;
    }
    if (arg1 === "archive" && leadId) {
      const archived = await archiveLead(supabase, leadId);
      await answerCallback(token, callbackId, archived ? "Лид скрыт" : "Не удалось скрыть");
      if (archived) await sendMessage(token, chatId, "Лид скрыт из ленты.", backKeyboard("menu"));
      return;
    }
  }

  await answerCallback(token, callbackId, "Неизвестное действие");
}

Deno.serve(async (req) => {
  return withCors(req, async () => {
    if (req.method !== "POST") return error("Method not allowed", 405);
    if (!WEBHOOK_SECRET || req.headers.get("x-telegram-bot-api-secret-token") !== WEBHOOK_SECRET) {
      return error("Unauthorized", 401);
    }

    const supabase = getSupabaseClient();
    const config = await getTelegramConfig(supabase);
    if (!config) return json({ ok: true, skipped: "not_configured" });

    let update: any;
    try {
      update = await req.json();
    } catch {
      return error("Invalid JSON", 400);
    }

    const message = update.message;
    const callback = update.callback_query;
    const chat = message?.chat || callback?.message?.chat;
    if (!chat) return json({ ok: true, skipped: "no_chat" });

    const bindMatch = String(message?.text || "").match(/^\/start(?:@\w+)?\s+(\d{6})\b/);
    if (bindMatch && config.bind_code && bindMatch[1] === config.bind_code) {
      const { data: row } = await supabase
        .from("app_settings")
        .select("key, value")
        .like("key", "telegram_%")
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (row?.key) {
        await supabase
          .from("app_settings")
          .update({
            value: { ...row.value, chat_id: String(chat.id), verified: true, bind_code: null },
            updated_at: new Date().toISOString(),
          })
          .eq("key", row.key);
      }
      await sendMessage(
        config.bot_token,
        String(chat.id),
        "<b>YSF Router</b>\nЧат привязан. Команды и кнопки активны.",
        mainKeyboard()
      );
      return json({ ok: true, bound: true });
    }

    if (!chatAllowed(config.chat_id, chat)) {
      return json({ ok: true, skipped: "chat_not_allowed" });
    }

    try {
      if (callback) {
        await handleCallback(
          supabase,
          config.bot_token,
          callback.id,
          String(chat.id),
          callback.message?.message_id,
          String(callback.data || "")
        );
      } else if (message?.text) {
        const fullText = String(message.text).trim();
        await handleCommand(supabase, config.bot_token, String(chat.id), fullText);
      }
    } catch (e) {
      console.error("telegram_webhook", e);
      return json({ ok: true, error: e instanceof Error ? e.message : String(e) });
    }

    return json({ ok: true });
  });
});
