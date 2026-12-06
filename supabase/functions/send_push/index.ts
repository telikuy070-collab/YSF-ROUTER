import { withCors, json, error } from "../_shared/http.ts";
import { getSupabaseClient } from "../_shared/supabase.ts";

const VAPID_PUBLIC = Deno.env.get("VAPID_PUBLIC_KEY")!;
const VAPID_PRIVATE = Deno.env.get("VAPID_PRIVATE_KEY")!;
const APP_BASE_PATH = Deno.env.get("APP_BASE_PATH") || "";

Deno.serve(async (req) => {
  return withCors(req, async () => {
    const supabase = getSupabaseClient();
    const authHeader = req.headers.get("authorization");
    if (authHeader !== `Bearer ${Deno.env.get("CRON_SECRET")}`) {
      return error("Unauthorized", 401);
    }

    // Check quiet hours (Asia/Bishkek = UTC+6)
    const now = new Date();
    const bishkekHour = (now.getUTCHours() + 6) % 24;
    if (bishkekHour >= 22 || bishkekHour < 8) {
      return json({ sent: 0, reason: "quiet_hours" });
    }

    // Get recent active demands (last 5 min)
    const fiveMinAgo = new Date(Date.now() - 5 * 60000).toISOString();
    const { data: demands, error: dErr } = await supabase
      .from("listings")
      .select("id, raw_text, city, region_id")
      .eq("type", "demand")
      .eq("status", "active")
      .gte("published_at", fiveMinAgo)
      .limit(50);

    if (dErr) return error(dErr.message, 500);
    if (!demands || demands.length === 0) return json({ sent: 0 });

    // Get all push subscriptions
    const { data: subs, error: sErr } = await supabase
      .from("push_subscriptions")
      .select("endpoint, keys, user_id");

    if (sErr) return error(sErr.message, 500);
    if (!subs || subs.length === 0) return json({ sent: 0 });

    const webpush = await import("npm:web-push@3.6.7");
    webpush.default.setVapidDetails("mailto:ysf@example.com", VAPID_PUBLIC, VAPID_PRIVATE);

    let sent = 0;
    for (const demand of demands) {
      const payload = JSON.stringify({
        title: "Новый спрос",
        body: demand.raw_text.slice(0, 120),
        data: { demand_id: demand.id, url: `${APP_BASE_PATH}/demand/?id=${demand.id}` },
      });

      for (const sub of subs) {
        // Deduplication check
        const { data: existing } = await supabase
          .from("push_send_log")
          .select("id")
          .eq("demand_id", demand.id)
          .eq("endpoint", sub.endpoint)
          .maybeSingle();

        if (existing) continue;

        try {
          await webpush.default.sendNotification(
            { endpoint: sub.endpoint, keys: sub.keys },
            payload
          );

          // Log successful send
          await supabase.from("push_send_log").insert({
            demand_id: demand.id,
            endpoint: sub.endpoint,
          });
          sent++;
        } catch (e) {
          if (e.statusCode === 410 || e.statusCode === 404) {
            await supabase
              .from("push_subscriptions")
              .delete()
              .eq("endpoint", sub.endpoint);
          }
        }
      }
    }

    return json({ sent, demands: demands.length });
  });
});