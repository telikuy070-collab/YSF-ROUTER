import { withCors, json, error } from "../_shared/http.ts";
import { getSupabaseClient } from "../_shared/supabase.ts";
import { getTelegramConfig, mainKeyboard, sendMessage } from "../_shared/telegram.ts";

const ALLOWED_EMAILS = (Deno.env.get("ALLOWED_EMAILS") || "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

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

    const config = await getTelegramConfig(supabase);
    if (!config) return error("Telegram not configured", 400);

    await sendMessage(
      config.bot_token,
      config.chat_id,
      "<b>YSF Router</b>\nБот подключён. Команды и кнопки готовы.\n\n/pause — пауза парсера\n/resume — продолжить\n/top — топ спроса",
      mainKeyboard()
    );

    return json({ message: "Тестовое сообщение отправлено" });
  });
});
