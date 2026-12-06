import { withCors, json, error } from "../_shared/http.ts";
import { getSupabaseClient } from "../_shared/supabase.ts";

const ALLOWED_EMAILS = (Deno.env.get("ALLOWED_EMAILS") || "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);

Deno.serve(async (req) => {
  return withCors(req, async () => {
    const supabase = getSupabaseClient();

    const authHeader = req.headers.get("authorization");
    if (!authHeader) return error("Unauthorized", 401);

    const { data: { user } } = await supabase.auth.getUser(authHeader.replace("Bearer ", ""));
    if (!user) return error("Invalid token", 401);

    // Allowlist check
    if (ALLOWED_EMAILS.length > 0 && !ALLOWED_EMAILS.includes(user.email?.toLowerCase() || "")) {
      return error("Access denied: email not in allowlist", 403);
    }

    const { bot_token, chat_id } = await req.json();

    let token: string;
    let chatId: string;

    if (bot_token && chat_id) {
      token = bot_token;
      chatId = chat_id;
    } else {
      // Get from stored config
      const { data } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", `telegram_${user.id}`)
        .single();
      if (!data?.value?.bot_token || !data?.value?.chat_id) {
        return error("Telegram not configured", 400);
      }
      token = data.value.bot_token;
      chatId = data.value.chat_id;
    }

    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: "YSF Router: тестовое сообщение. Бот подключен успешно.",
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.description || "Telegram API error");
      }

      return json({ message: "Тестовое сообщение отправлено" });
    } catch (e) {
      return error(e.message, 500);
    }
  });
});