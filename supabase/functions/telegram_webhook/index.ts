import { withCors, json, error } from "../_shared/http.ts";
import { getSupabaseClient } from "../_shared/supabase.ts";
import {
  answerCallback,
  escapeHtml,
  getTelegramConfig,
  inlineKeyboard,
  leadKeyboard,
  mainKeyboard,
  sendMessage,
} from "../_shared/telegram.ts";
import {
  contactsText,
  digestText,
  getCountries,
  getCategories,
  getLeadById,
  getLeadStats,
  getTopLeads,
  statsText,
} from "../_shared/telegram-data.ts";

const WEBHOOK_SECRET = Deno.env.get("TELEGRAM_WEBHOOK_SECRET") || "";

function chatAllowed(configChatId: string, chat: { id?: number; username?: string }): boolean {
  const configured = String(configChatId).replace(/^@/, "").toLowerCase();
  return configured === String(chat.id) || (!!chat.username && configured === chat.username.toLowerCase());
}

function helpText(): string {
  return [
    "<b>YSF Router</b>",
    "Команды:",
    "/status — состояние источников",
    "/stats [all|web|telegram] — статистика лидов",
    "/top [all|web|telegram] — топ спроса",
    "/digest [all|web|telegram] — дайджест",
    "/countries [all|web|telegram] — страны",
    "/categories [all|web|telegram] — цифровые категории",
    "/pause — пауза парсеров",
    "/resume — продолжить парсеры",
    "/chats — чаты userbot",
    "/addchat @username|url|id — добавить чат",
    "/id — chat id",
  ].join("\n");
}

async function sendTop(supabase: ReturnType<typeof getSupabaseClient>, token: string, chatId: string, source: "all" | "web" | "telegram" = "all") {
  const leads = await getTopLeads(supabase, 5, source);
  if (!leads.length) {
    await sendMessage(token, chatId, "Спрос пока не найден.");
    return;
  }
  for (const lead of leads) {
    const contacts = ((lead as any).lead_contacts || [])
      .filter((c: any) => c.kind === "phone")
      .map((c: any) => c.value);
    const location = [lead.city, lead.district].filter(Boolean).join(", ");
    const sourceLabel = lead.source === "telegram" ? "Telegram" : String(lead.source || "web").toUpperCase();
    const text = [
      `<b>${escapeHtml(String(lead.raw_text).slice(0, 220))}</b>`,
      location ? `Место: ${escapeHtml(location)}` : null,
      `Score: ${lead.score ?? 0}`,
      `Источник: ${escapeHtml(sourceLabel)}`,
      contacts.length ? `Телефон: <code>${escapeHtml(contacts[0])}</code>` : "Телефон не найден",
    ]
      .filter(Boolean)
      .join("\n");
    await sendMessage(token, chatId, text, leadKeyboard(lead.id));
  }
}

async function setPaused(supabase: ReturnType<typeof getSupabaseClient>, paused: boolean) {
  await supabase
    .from("parser_settings")
    .update({ paused, updated_at: new Date().toISOString() })
    .eq("id", 1);
}

function normalizeChatRef(value: string): string {
  const cleaned = String(value || "")
    .trim()
    .replace(/^https?:\/\/t\.me\//i, "")
    .replace(/^@/, "")
    .replace(/\/$/, "");
  return /^-?\d+$/.test(cleaned) ? cleaned : `@${cleaned}`;
}

async function sendChats(
  supabase: ReturnType<typeof getSupabaseClient>,
  token: string,
  chatId: string
) {
  const { data } = await supabase
    .from("telegram_chats")
    .select("id, chat_ref, title, enabled, status, last_error")
    .order("created_at", { ascending: false });
  if (!data?.length) {
    await sendMessage(
      token,
      chatId,
      "Чатов пока нет. Добавьте: <code>/addchat @username</code> или через раздел Telegram.",
      inlineKeyboard([[{ text: "Добавить чат", callback_data: "addchat_help" }]])
    );
    return;
  }
  const total = data.length;
  const display = data.slice(0, 10);
  const lines = display.map((row) => {
    const state = row.status === "active" ? "активен" : row.status === "error" ? "ошибка" : row.status;
    return `${row.enabled ? "Активен" : "Пауза"} · <b>${escapeHtml(row.title || row.chat_ref)}</b> — ${escapeHtml(row.chat_ref)} · ${escapeHtml(state)}`;
  });
  if (total > 10) {
    lines.push(`\nИ ещё ${total - 10} чат(ов)...`);
  }
  const keyboard = inlineKeyboard([
    ...display.map((row) => [
      { text: `${row.enabled ? "Пауза" : "Включить"}: ${row.chat_ref}`.slice(0, 60), callback_data: `tog:${row.id}` },
      { text: "Удалить", callback_data: `rm:${row.id}` },
    ]),
    [{ text: "Добавить чат", callback_data: "addchat_help" }],
  ]);
  await sendMessage(token, chatId, "<b>Чаты userbot</b>\n" + lines.join("\n"), keyboard);
}

async function handleCommand(
  supabase: ReturnType<typeof getSupabaseClient>,
  token: string,
  chatId: string,
  fullText: string
) {
  const parts = fullText.trim().split(/\s+/);
  const baseCommand = parts[0].replace(/@\w+$/, "").toLowerCase();
  const arg = parts[1]?.toLowerCase() || "all";
  const source: "all" | "web" | "telegram" = ["all", "web", "telegram"].includes(arg) ? arg : "all";

  if (baseCommand === "/start" || baseCommand === "/help") {
    await sendMessage(token, chatId, helpText(), mainKeyboard());
    return;
  }
  if (baseCommand === "/status") {
    const stats = await getLeadStats(supabase, "web");
    await sendMessage(token, chatId, statsText(stats, "web"), mainKeyboard());
    return;
  }
  if (baseCommand === "/stats") {
    await sendMessage(token, chatId, statsText(await getLeadStats(supabase, source), source), mainKeyboard());
    return;
  }
  if (baseCommand === "/top" || baseCommand === "/leads") {
    await sendTop(supabase, token, chatId, source);
    return;
  }
  if (baseCommand === "/digest") {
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
    await sendChats(supabase, token, chatId);
    return;
  }
  if (baseCommand === "/addchat") {
    const ref = parts.slice(1).join(" ");
    if (!ref) {
      await sendMessage(token, chatId, "Отправьте: <code>/addchat @username</code> или ссылку t.me или числовой id.");
      return;
    }
    const chatRef = normalizeChatRef(ref);
    const { error } = await supabase.from("telegram_chats").upsert(
      { chat_ref: chatRef, enabled: true, status: "pending", updated_at: new Date().toISOString() },
      { onConflict: "chat_ref" }
    );
    await sendMessage(
      token,
      chatId,
      error ? `Не удалось добавить: ${escapeHtml(error.message)}` : `Чат ${escapeHtml(chatRef)} добавлен. Userbot подключит его в течение 30 секунд.`,
      mainKeyboard()
    );
    return;
  }
  if (baseCommand === "/id") {
    await sendMessage(token, chatId, `Chat ID: <code>${escapeHtml(chatId)}</code>`);
    return;
  }
  if (baseCommand === "/cities") {
    const lines = await getCountries(supabase, source);
    await sendMessage(token, chatId, lines.length ? lines.join("\n") : "Нет данных.", mainKeyboard());
    return;
  }
  if (baseCommand === "/countries") {
    const lines = await getCountries(supabase, source);
    await sendMessage(token, chatId, lines.length ? lines.join("\
") : "Нет данных.", mainKeyboard());
    return;
  }
  if (baseCommand === "/categories") {
    const lines = await getCategories(supabase, source);
    await sendMessage(token, chatId, lines.length ? lines.join("\n") : "Нет данных.", mainKeyboard());
    return;
  }
  await sendMessage(token, chatId, "Неизвестная команда.\n\n" + helpText(), mainKeyboard());
}

async function handleCallback(
  supabase: ReturnType<typeof getSupabaseClient>,
  token: string,
  callbackId: string,
  chatId: string,
  data: string
) {
  if (data === "stats" || data === "status" || data === "top" || data === "digest" || data === "pause" || data === "resume") {
    await answerCallback(token, callbackId);
    if (data === "top") {
      await sendTop(supabase, token, chatId, "all");
    } else if (data === "stats") {
      await sendMessage(token, chatId, statsText(await getLeadStats(supabase, "all"), "all"), mainKeyboard());
    } else if (data === "status") {
      const stats = await getLeadStats(supabase, "web");
      await sendMessage(
        token,
        chatId,
        stats.lastRun
          ? `<b>Источники</b>\nСтатус: ${escapeHtml(stats.lastRun.status)}\nНайдено: ${stats.lastRun.fetched}\nНовых: ${stats.lastRun.inserted}\nОшибок: ${stats.lastRun.errors}`
          : "Запусков источников пока нет.",
        mainKeyboard()
      );
    } else if (data === "digest") {
      const [stats, leads] = await Promise.all([getLeadStats(supabase, "all"), getTopLeads(supabase, 5, "all")]);
      await sendMessage(token, chatId, digestText(stats, leads, "all"), mainKeyboard());
    } else if (data === "pause") {
      await setPaused(supabase, true);
      await sendMessage(token, chatId, "Парсеры поставлены на паузу.", mainKeyboard());
    } else if (data === "resume") {
      await setPaused(supabase, false);
      await sendMessage(token, chatId, "Парсеры снова активны.", mainKeyboard());
    }
    return;
  }

  if (data === "chats") {
    await answerCallback(token, callbackId);
    await sendChats(supabase, token, chatId);
    return;
  }

  if (data === "addchat_help") {
    await answerCallback(token, callbackId);
    await sendMessage(
      token,
      chatId,
      "Отправьте команду:\n<code>/addchat @username</code>\nили\n<code>/addchat https://t.me/channel</code>\nили\n<code>/addchat -1001234567890</code>",
      mainKeyboard()
    );
    return;
  }

  if (data.startsWith("tog:") || data.startsWith("rm:")) {
    const id = Number(data.split(":")[1]);
    if (Number.isFinite(id)) {
      if (data.startsWith("tog:")) {
        const { data: row } = await supabase
          .from("telegram_chats")
          .select("enabled")
          .eq("id", id)
          .maybeSingle();
        if (row) {
          await supabase
            .from("telegram_chats")
            .update({
              enabled: !row.enabled,
              status: row.enabled ? "disabled" : "pending",
              updated_at: new Date().toISOString(),
            })
            .eq("id", id);
        }
      } else {
        await supabase.from("telegram_chats").delete().eq("id", id);
      }
    }
    await answerCallback(token, callbackId);
    await sendChats(supabase, token, chatId);
    return;
  }

  if (data.startsWith("contact:")) {
    const id = data.slice("contact:".length);
    const lead = await getLeadById(supabase, id);
    await answerCallback(token, callbackId);
    await sendMessage(token, chatId, lead ? contactsText(lead) : "Лид не найден.");
    return;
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
