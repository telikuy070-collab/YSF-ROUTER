import { withCors, json, error } from "../_shared/http.ts";
import { getSupabaseClient } from "../_shared/supabase.ts";

const NOMINATIM = "https://nominatim.openstreetmap.org/search";
const USER_AGENT = "YSFRouter/1.0 (ysf@example.com)";

Deno.serve(async (req) => {
  return withCors(req, async () => {
    const supabase = getSupabaseClient();
    const authHeader = req.headers.get("authorization");
    if (authHeader !== `Bearer ${Deno.env.get("CRON_SECRET")}`) {
      return error("Unauthorized", 401);
    }

    // Select listings without geom, with city, and with geocode_attempts < 3
    // Also skip those attempted in the last 24 hours
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { data: listings, error: lErr } = await supabase
      .from("listings")
      .select("id, city, district, region_id, raw_text, geocode_attempts, geocode_last_attempt_at")
      .is("geom", null)
      .not("city", "is", null)
      .lt("geocode_attempts", 3)
      .or(`geocode_last_attempt_at.is.null,geocode_last_attempt_at.lt.${dayAgo}`)
      .limit(50);

    if (lErr) return error(lErr.message, 500);
    if (!listings || listings.length === 0) return json({ processed: 0 });

    let processed = 0;
    for (const l of listings) {
      const query = [l.district, l.city].filter(Boolean).join(", ") + ", Кыргызстан";
      try {
        const res = await fetch(`${NOMINATIM}?format=json&q=${encodeURIComponent(query)}&limit=1`, {
          headers: { "User-Agent": USER_AGENT, "Accept-Language": "ru,ky" },
        });
        const data = await res.json();
        if (data[0]?.lat && data[0]?.lon) {
          const lat = parseFloat(data[0].lat);
          const lon = parseFloat(data[0].lon);
          await supabase
            .from("listings")
            .update({
              geom: `POINT(${lon} ${lat})`,
            })
            .eq("id", l.id);
          processed++;
        } else {
          // Mark as failed - increment attempts and set last attempt time
          await supabase.rpc("mark_geocode_failed", { p_listing_id: l.id });
        }
        // Rate limit: 1 req/sec
        await new Promise((r) => setTimeout(r, 1100));
      } catch (e) {
        // On error, still increment attempt count
        await supabase.rpc("mark_geocode_failed", { p_listing_id: l.id });
        await supabase.from("fetch_log").insert({
          source: "geocode",
          url: l.id,
          level: "error",
          message: e.message,
        });
      }
    }

    return json({ processed });
  });
});