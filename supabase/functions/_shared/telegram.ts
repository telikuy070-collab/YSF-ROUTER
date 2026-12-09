export type TelegramConfig = {
  bot_token: string;
  chat_id: string;
  bot_username?: string | null;
  bind_code?: string | null;
  verified?: boolean;
};

export function appUrl(path = ""): string {
  const origin = Deno.env.get("APP_ORIGIN") ?? "https://telikuy070-collab.github.io";
  const base = Deno.env.get("APP_BASE_PATH") ?? "/YSF-ROUTER";
  const suffix = path.startsWith("/") ? path : `/${path}`;
  return `${origin}${base}${suffix}`;
}

export async function getTelegramConfig(supabase: ReturnType<typeof import("./supabase.ts").getSupabaseClient>): Promise<TelegramConfig | null> {
  const { data } = await supabase
    .from("app_settings")
    .select("key, value")
    .like("key", "telegram_%")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data?.value?.bot_token || !data?.value?.chat_id) return null;
  return {
    bot_token: String(data.value.bot_token),
    chat_id: String(data.value.chat_id),
    bot_username: data.value.bot_username ?? null,
    bind_code: data.value.bind_code ?? null,
    verified: data.value.verified === true,
  };
}

export async function tgRequest<T>(
  token: string,
  method: string,
  body: Record<string, unknown>
): Promise<T> {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) {
    throw new Error(data.description || `Telegram HTTP ${res.status}`);
  }
  return data.result as T;
}

export async function sendMessage(
  token: string,
  chatId: string | number,
  text: string,
  keyboard?: Record<string, unknown>,
  disablePreview = true
): Promise<void> {
  await tgRequest(token, "sendMessage", {
    chat_id: chatId,
    text,
    parse_mode: "HTML",
    disable_web_page_preview: disablePreview,
    ...(keyboard ? { reply_markup: keyboard } : {}),
  });
}

export async function editMessage(
  token: string,
  chatId: string | number,
  messageId: number,
  text: string,
  keyboard?: Record<string, unknown>
): Promise<void> {
  await tgRequest(token, "editMessageText", {
    chat_id: chatId,
    message_id: messageId,
    text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    ...(keyboard ? { reply_markup: keyboard } : {}),
  });
}

export async function answerCallback(token: string, callbackId: string, text?: string): Promise<void> {
  try {
    await tgRequest(token, "answerCallbackQuery", {
      callback_query_id: callbackId,
      ...(text ? { text } : {}),
    });
  } catch {
    // expired or synthetic callback ids must not break the view
  }
}

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function inlineKeyboard(rows: Array<Array<{ text: string; callback_data?: string; url?: string }>>) {
  return { inline_keyboard: rows };
}

export function mainKeyboard() {
  return inlineKeyboard([
    [
      { text: "Лента спроса", callback_data: "leads:all" },
      { text: "Свежие", callback_data: "latest" },
    ],
    [
      { text: "Дайджест", callback_data: "digest:all" },
      { text: "Статистика", callback_data: "stats:all" },
    ],
    [
      { text: "Источники", callback_data: "sources" },
      { text: "Очередь", callback_data: "queue" },
    ],
    [
      { text: "Чаты", callback_data: "chats" },
      { text: "Добавить чат", callback_data: "chats:add" },
    ],
    [{ text: "Открыть кабинет", url: appUrl("/") }],
  ]);
}

export function backKeyboard(refreshAction = "menu") {
  return inlineKeyboard([
    [
      { text: "Обновить", callback_data: refreshAction },
      { text: "В меню", callback_data: "menu" },
    ],
  ]);
}

export function leadKeyboard(leadId: string) {
  return inlineKeyboard([
    [{ text: "Показать контакты", callback_data: `lead:contacts:${leadId}` }],
    [
      { text: "Открыть карточку", url: appUrl(`/lead/?id=${leadId}`) },
      { text: "Скрыть", callback_data: `lead:archive:${leadId}` },
    ],
  ]);
}

export function sourceLabel(source?: string | null): string {
  if (!source) return "web";
  if (source === "telegram") return "Telegram";
  return String(source).toUpperCase();
}

export function formatLead(lead: {
  raw_text: string;
  city?: string | null;
  district?: string | null;
  score?: number | null;
  intent_confidence?: number | null;
  published_at?: string | null;
  source?: string | null;
  digital_category?: { name?: string | null } | null;
}): string {
  const location = [lead.city, lead.district].filter(Boolean).join(", ");
  return [
    `<b>${escapeHtml(lead.raw_text.slice(0, 220))}</b>`,
    lead.digital_category?.name ? `Категория: ${escapeHtml(lead.digital_category.name)}` : null,
    location ? `Место: ${escapeHtml(location)}` : null,
    `Источник: ${escapeHtml(sourceLabel(lead.source))} · Score: ${lead.score ?? 0}`,
    lead.published_at ? `Опубликовано: ${escapeHtml(lead.published_at.slice(0, 16).replace("T", " "))}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}
