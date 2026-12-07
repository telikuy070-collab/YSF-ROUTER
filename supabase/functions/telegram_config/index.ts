import { withCors, json, error } from "../_shared/http.ts";
import { getSupabaseClient } from "../_shared/supabase.ts";
import {
  getTelegramConfig,
  mainKeyboard,
  sendMessage,
  tgRequest,
} from "../_shared/telegram.ts";
import { digestText, getLeadStats, getTopLeads } from "../_shared/telegram-data.ts";

const ALLOWED_EMAILS = (Deno.env.get("ALLOWED_EMAILS") || "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);
const WEBHOOK_SECRET = Deno.env.get("TELEGRAM_WEBHOOK_SECRET") || "";

function webhookUrl() {
  return `${Deno.env.get("SUPABASE_URL")}/functions/v1/telegram_webhook`;
}

async function setWebhook(token: string) {
  if (!WEBHOOK_SECRET) throw new Error("TELEGRAM_WEBHOOK_SECRET is not configured");
  return tgRequest(token, "setWebhook", {
    url: webhookUrl(),
    secret_token: WEBHOOK_SECRET,
    allowed_updates: ["message", "callback_query"],
    drop_pending_updates: true,
  });
}

async function webhookInfo(token: string) {
  try {
    return await tgRequest<Record<string, unknown>>(token, "getWebhookInfo", {});
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  return withCors(req, async () => {
    const supabase = getSupabaseClient();
    const authHeader = req.headers.get("authorization");
    if (!authHeader) return error("Unauthorized", 401);

    const { data: { user } } = await supabase.auth.getUser(authHeader.replace("Bearer ", ""));
    if (!user) return error("Invalid token", 401);
    if (ALLOWED_EMAILS.length > 0 && !ALLOWED_EMAILS.includes(user.email?.toLowerCase() || "")) {
      return error("Access denied: email not in allowlist", 403);
    }

    const body = await req.json().catch(() => ({}));
    const { bot_token, chat_id, action } = body;

    if (action === "get") {
      const config = await getTelegramConfig(supabase);
      const info = config ? await webhookInfo(config.bot_token) : null;
      return json({
        connected: !!config,
        chat_id: config?.chat_id || null,
        bot_username: config?.bot_username || null,
        bind_code: config?.bind_code || null,
        verified: config?.verified === true,
        webhook: info
          ? {
              url: info.url || null,
              pending: info.pending_update_count || 0,
              last_error: info.last_error_message || null,
            }
          : null,
      });
    }

    if (action === "disconnect") {
      const config = await getTelegramConfig(supabase);
      if (config) await tgRequest(config.bot_token, "deleteWebhook", { drop_pending_updates: true }).catch(() => {});
      await supabase.from("app_settings").delete().like("key", `telegram_${user.id}`);
      return json({ success: true });
    }

    if (action === "setup_webhook") {
      const config = await getTelegramConfig(supabase);
      if (!config) return error("Telegram not configured", 400);
      await setWebhook(config.bot_token);
      return json({ success: true, webhook: await webhookInfo(config.bot_token) });
    }

    if (action === "digest") {
      const config = await getTelegramConfig(supabase);
      if (!config) return error("Telegram not configured", 400);
      const [stats, leads] = await Promise.all([getLeadStats(supabase), getTopLeads(supabase, 5)]);
      await sendMessage(config.bot_token, config.chat_id, digestText(stats, leads), mainKeyboard());
      return json({ success: true });
    }

    if (!bot_token || !chat_id) {
      return error("bot_token and chat_id required", 400);
    }

    const me = await tgRequest<{ username?: string }>(String(bot_token), "getMe", {});
    const normalizedChatId = String(chat_id).trim();
    if (!normalizedChatId) return error("chat_id required", 400);

    const bindCode = String(Math.floor(100000 + Math.random() * 900000));
    await supabase.from("app_settings").upsert({
      key: `telegram_${user.id}`,
      value: {
        bot_token: String(bot_token),
        chat_id: normalizedChatId,
        bot_username: me.username || null,
        bind_code: bindCode,
        verified: false,
      },
      description: "Telegram bot configuration for user",
      updated_at: new Date().toISOString(),
    });

    let webhook = null;
    let webhookError: string | null = null;
    try {
      await setWebhook(String(bot_token));
      webhook = await webhookInfo(String(bot_token));
    } catch (e) {
      webhookError = e instanceof Error ? e.message : String(e);
    }

    return json({
      success: true,
      bot_username: me.username || null,
      webhook,
      webhook_error: webhookError,
    });
  });
});
