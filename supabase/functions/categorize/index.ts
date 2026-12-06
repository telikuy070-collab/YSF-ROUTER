import { withCors, json, error } from "../_shared/http.ts";
import { getSupabaseClient } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  return withCors(req, async () => {
    const supabase = getSupabaseClient();
    const authHeader = req.headers.get("authorization");
    if (authHeader !== `Bearer ${Deno.env.get("CRON_SECRET")}`) {
      return error("Unauthorized", 401);
    }

    // Get listings without category_id
    const { data: listings, error: lErr } = await supabase
      .from("listings")
      .select("id, raw_text")
      .is("category_id", null)
      .limit(100);

    if (lErr) return error(lErr.message, 500);
    if (!listings || listings.length === 0) return json({ processed: 0 });

    let processed = 0;
    for (const l of listings) {
      const success = await supabase.rpc("categorize_listing", { p_listing_id: l.id });
      if (success.data) processed++;
      // If no match, leave category_id as NULL for retry later
    }

    return json({ processed });
  });
});