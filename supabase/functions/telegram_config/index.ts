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

    const { bot_token, chat_id, action } = await req.json();

    if (action === "get") {
      const { data } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", `telegram_${user.id}`)
        .single();
      return json({ connected: !!data, chat_id: data?.value?.chat_id || null });
    }

    if (bot_token === null && chat_id === null) {
      // Disconnect
      await supabase.from("app_settings").delete().eq("key", `telegram_${user.id}`);
      return json({ success: true });
    }

    if (!bot_token || !chat_id) {
      return error("bot_token and chat_id required", 400);
    }

    // Service-only table. The token never reaches the browser; at-rest encryption
    // can be added later by moving this value to Supabase Vault.
    await supabase.from("app_settings").upsert({
      key: `telegram_${user.id}`,
      value: { bot_token, chat_id },
      description: "Telegram bot configuration for user",
    });

    return json({ success: true });
  });
});