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
      .from("ysf.listings")
      .select("id, raw_text")
      .is("category_id", null)
      .limit(100);

    if (lErr) return error(lErr.message, 500);
    if (!listings || listings.length === 0) return json({ processed: 0 });

    // Get all categories for keyword matching
    const { data: categories } = await supabase
      .from("ysf.categories")
      .select("id, name, slug");
    const catMap = new Map(categories?.map((c) => [c.name.toLowerCase(), c.id]) || []);

    let processed = 0;
    for (const l of listings) {
      const text = l.raw_text.toLowerCase();
      let matchedId: number | null = null;

      // Simple keyword match
      for (const [name, id] of catMap) {
        if (text.includes(name)) {
          matchedId = id;
          break;
        }
      }

      // Fallback: assign "Прочее"
      if (!matchedId) {
        const pro = catMap.get("прочее");
        if (pro) matchedId = pro;
      }

      if (matchedId) {
        await supabase
          .from("ysf.listings")
          .update({ category_id: matchedId })
          .eq("id", l.id);
        processed++;
      }
    }

    return json({ processed });
  });
});