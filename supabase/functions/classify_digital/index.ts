import { withCors, json, error } from "../_shared/http.ts";
import { getSupabaseClient } from "../_shared/supabase.ts";
import { sha256 } from "../_shared/utils.ts";
import {
  classifyItem,
  extractBudget,
  extractSkills,
  isProjectBoardSource,
} from "./rules.ts";

Deno.serve(async (req) => {
  return withCors(req, async () => {
    const supabase = getSupabaseClient();
    const authHeader = req.headers.get("authorization");
    if (authHeader !== `Bearer ${Deno.env.get("CRON_SECRET")}`) {
      return error("Unauthorized", 401);
    }

    const { data: rawItems, error: rawErr } = await supabase
      .from("raw_items")
      .select("id, source, source_id, url, payload, fetched_at")
      .is("processed_at", null)
      .limit(200);

    if (rawErr) return error(rawErr.message, 500);
    if (!rawItems || rawItems.length === 0) return json({ processed: 0 });

    let processed = 0;
    let qualified = 0;
    let rejected = 0;

    for (const item of rawItems) {
      const text = String(item.payload?.text || item.payload?.description || item.payload?.title || "");
      if (!text || text.length < 20) {
        await supabase.from("raw_items").update({ processed_at: new Date().toISOString() }).eq("id", item.id);
        rejected++;
        continue;
      }

      const classification = classifyItem({ source: item.source, text });
      const isProjectBoard = isProjectBoardSource(item.source);
      const budget = extractBudget(text);
      const skills = extractSkills(text);
      const categorySlug = classification.category;

      let digitalCategoryId: number | null = null;
      if (categorySlug) {
        const { data: cat } = await supabase
          .from("digital_categories")
          .select("id")
          .eq("slug", categorySlug)
          .maybeSingle();
        digitalCategoryId = cat?.id ?? null;
      }

      let sourceKind = "web";
      if (item.source === "telegram") sourceKind = "telegram";
      else if (item.source === "hhru") sourceKind = "api";

      const contentHash = await sha256(text + item.source);
      const status = classification.isDigitalDemand && classification.confidence >= 0.7
        ? "qualified"
        : classification.isDigitalDemand
          ? "needs_review"
          : "archived";

      let legacyListingId: string | null = null;
      if (classification.isDigitalDemand && item.url) {
        const { data: legacy } = await supabase
          .from("listings")
          .upsert(
            {
              type: "demand",
              source: item.source,
              url: item.url,
              content_hash: contentHash,
              raw_text: text,
              category_id: null,
              region_id: null,
              city: null,
              district: null,
              is_nearby: false,
              is_remote: true,
              published_at: item.fetched_at || new Date().toISOString(),
              time_source: "imported",
              status: "active",
              raw: item.payload,
            },
            { onConflict: "url" }
          )
          .select("id")
          .single();
        legacyListingId = legacy?.id ?? null;
      }

      const { error: leadErr } = await supabase
        .from("leads")
        .upsert({
          legacy_listing_id: legacyListingId,
          source: item.source,
          source_id: item.source_id,
          url: item.url,
          intent: classification.isDigitalDemand ? "demand" : "supply",
          intent_confidence: classification.confidence,
          digital_category_id: digitalCategoryId,
          country: null,
          language: "ru",
          currency: budget.text?.includes("$") ? "USD" : "RUB",
          budget_min: budget.min,
          budget_max: budget.max,
          budget_text: budget.text,
          is_remote: true,
          skills,
          source_kind: sourceKind,
          summary: text.slice(0, 300),
          ai_confidence: classification.confidence,
          ai_reason: classification.reason,
          raw_text: text,
          status,
          score: classification.isDigitalDemand ? Math.round(classification.confidence * 100) : 0,
          classifier_version: isProjectBoard ? "digital-board-v2" : "digital-rules-v2",
          updated_at: new Date().toISOString(),
        }, { onConflict: "source,source_id" });

      if (leadErr) {
        console.error(`lead upsert error for ${item.source_id}:`, leadErr.message);
      } else {
        if (classification.isDigitalDemand) qualified++; else rejected++;
      }

      await supabase.from("raw_items").update({ processed_at: new Date().toISOString() }).eq("id", item.id);
      processed++;
    }

    return json({ processed, qualified, rejected });
  });
});