import { withCors, json, error } from "../_shared/http.ts";
import { getSupabaseClient } from "../_shared/supabase.ts";
import { getTelegramConfig, leadKeyboard, sendMessage } from "../_shared/telegram.ts";
import { leadText } from "../_shared/telegram-data.ts";

Deno.serve(async (req) => {
  return withCors(req, async () => {
    const supabase = getSupabaseClient();
    if (req.headers.get("authorization") !== `Bearer ${Deno.env.get("CRON_SECRET")}`) {
      return error("Unauthorized", 401);
    }

    const now = new Date();
    const bishkekHour = (now.getUTCHours() + 6) % 24;
    if (bishkekHour >= 22 || bishkekHour < 8) {
      return json({ sent: 0, reason: "quiet_hours" });
    }

    const config = await getTelegramConfig(supabase);
    if (!config) return json({ sent: 0, reason: "not_configured" });

    const since = new Date(Date.now() - 15 * 60000).toISOString();
    const { data: leads, error: leadsError } = await supabase
      .from("leads")
      .select("id, raw_text, city, district, score, published_at, lead_contacts(kind, value)")
      .eq("intent", "demand")
      .eq("status", "qualified")
      .is("duplicate_of", null)
      .gte("created_at", since)
      .order("score", { ascending: false })
      .limit(20);
    if (leadsError) return error(leadsError.message, 500);

    let sent = 0;
    for (const lead of leads || []) {
      if (sent >= 5) break;
      const { data: existing } = await supabase
        .from("telegram_send_log")
        .select("id")
        .eq("lead_id", lead.id)
        .eq("chat_id", config.chat_id)
        .maybeSingle();
      if (existing) continue;

      try {
        await sendMessage(config.bot_token, config.chat_id, leadText(lead), leadKeyboard(lead.id));
        await supabase.from("telegram_send_log").insert({
          lead_id: lead.id,
          chat_id: config.chat_id,
        });
        sent++;
      } catch (e) {
        console.error("telegram_notify", e);
      }
    }

    return json({ sent, candidates: leads?.length || 0 });
  });
});
