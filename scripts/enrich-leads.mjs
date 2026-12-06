import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";
import {
  categorySlugFor,
  classify as classifyLead,
  scoreLead,
} from "./lib/lead-rules.mjs";

if (fs.existsSync(".env.worker.local")) process.loadEnvFile(".env.worker.local");
const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.worker.local");
  process.exit(1);
}

const supabase = createClient(url, key, { db: { schema: "ysf" } });
const { data: categories } = await supabase.from("categories").select("id, name, slug");
const bySlug = new Map((categories || []).map((c) => [c.slug, c]));
const { data: cities } = await supabase.from("regions").select("id, name").eq("type", "city");
const cityKey = (value) =>
  String(value || "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^a-zа-я0-9]/gi, "");
const cityId = new Map((cities || []).map((c) => [cityKey(c.name), c.id]));

const rows = [];
for (let from = 0; ; from += 1000) {
  const { data, error } = await supabase
    .from("leads")
    .select("id, raw_text, city, geom, published_at, duplicate_of, lead_contacts(kind)")
    .range(from, from + 999);
  if (error) throw error;
  rows.push(...(data || []));
  if (!data || data.length < 1000) break;
}

let updated = 0;
let demand = 0;
let failed = 0;
const concurrency = 8;
let index = 0;

async function worker() {
  while (true) {
    const current = index++;
    if (current >= (rows || []).length) return;
    const row = rows[current];
    try {
      const classified = classifyLead(row.raw_text);
      const slug = categorySlugFor(row.raw_text);
      const category = bySlug.get(slug) || null;
      const hasPhone = (row.lead_contacts || []).some((c) => c.kind === "phone");
      const hasLocation = Boolean(row.geom) || Boolean(row.city);
      const scored = scoreLead({
        intent: classified.intent,
        confidence: classified.confidence,
        hasPhone,
        hasLocation,
        hasCategory: Boolean(category) && slug !== "prochee",
        publishedAt: row.published_at,
      });
      const status = row.duplicate_of
        ? "archived"
        : classified.intent === "demand" && classified.confidence >= 0.8
          ? "qualified"
          : classified.intent === "ambiguous"
            ? "needs_review"
            : "new";
      const regionId = row.city ? cityId.get(cityKey(row.city)) ?? null : null;
      const { error: updateError } = await supabase
        .from("leads")
        .update({
          intent: classified.intent,
          intent_confidence: classified.confidence,
          category_id: category?.id ?? null,
          category_confidence: category && slug !== "prochee" ? 0.8 : 0.3,
          region_id: regionId,
          geo_confidence: row.geom ? 1 : row.city ? 0.5 : 0,
          score: scored.score,
          score_breakdown: scored.breakdown,
          status,
          classifier_version: classified.version,
          updated_at: new Date().toISOString(),
        })
        .eq("id", row.id);
      if (updateError) throw updateError;
      updated++;
      if (classified.intent === "demand") demand++;
    } catch (e) {
      failed++;
      console.warn(`${row.id}: ${e.message}`);
    }
  }
}

await Promise.all(Array.from({ length: concurrency }, worker));
console.log(JSON.stringify({ updated, demand, failed, total: rows?.length ?? 0 }));
