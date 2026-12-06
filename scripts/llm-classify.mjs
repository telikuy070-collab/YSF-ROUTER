import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { scoreLead } from "./lib/lead-rules.mjs";

if (fs.existsSync(".env.worker.local")) process.loadEnvFile(".env.worker.local");
const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const apiKey = process.env.LLM_API_KEY || process.env.OPENAI_API_KEY;
const baseUrl = (process.env.LLM_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
const model = process.env.LLM_MODEL;
const limit = Math.max(1, Number(process.env.LLM_LIMIT || 50));
const batchSize = Math.max(1, Math.min(25, Number(process.env.LLM_BATCH || 20)));

if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.worker.local");
  process.exit(1);
}
if (!apiKey || !model) {
  console.log("LLM not configured: set LLM_API_KEY and LLM_MODEL in .env.worker.local");
  process.exit(0);
}

const supabase = createClient(url, key, { db: { schema: "ysf" } });
const { data: categories } = await supabase.from("categories").select("id, name, slug").order("id");
const categoryById = new Map((categories || []).map((c) => [c.id, c]));

const { data: rows, error } = await supabase
  .from("leads")
  .select("id, raw_text, city, district, geom, published_at, lead_contacts(kind)")
  .is("duplicate_of", null)
  .order("created_at", { ascending: false })
  .limit(limit);
if (error) throw error;

let updated = 0;
let failed = 0;

for (let offset = 0; offset < (rows || []).length; offset += batchSize) {
  const batch = rows.slice(offset, offset + batchSize);
  const prompt = [
    "Ты классифицируешь объявления для посредника между спросом и предложением.",
    "Верни строго JSON: {\"items\":[{\"id\":\"...\",\"intent\":\"demand|supply|spam|ambiguous\",\"confidence\":0..1,\"category_id\":number|null,\"service\":\"...\",\"urgency\":\"low|normal|high|unknown\"}]}",
    "demand = человек ищет услугу/товар/исполнителя: ищу мастера, нужен электрик, требуется сотрудник, куплю.",
    "supply = предлагает услугу/товар/работу: продаю, сдаю, оказываю, ищу работу.",
    "spam = мусор/дубль без сути. ambiguous = непонятно.",
    "Категории: " + (categories || []).map((c) => `${c.id}=${c.name}`).join(", "),
    "items:",
    ...batch.map((row) => ({
      id: row.id,
      text: row.raw_text.slice(0, 1200),
      city: row.city,
    })),
  ]
    .map((x) => (typeof x === "string" ? x : JSON.stringify(x)))
    .join("\n");

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: "Отвечай только валидным JSON без markdown.",
          },
          { role: "user", content: prompt },
        ],
      }),
      signal: AbortSignal.timeout(90000),
    });
    if (!res.ok) throw new Error(`LLM HTTP ${res.status}`);
    const payload = await res.json();
    const content = payload.choices?.[0]?.message?.content || "";
    const parsed = JSON.parse(content.replace(/^```json\s*|```$/g, "").trim());
    const items = Array.isArray(parsed.items) ? parsed.items : [];

    for (const item of items) {
      const row = batch.find((r) => r.id === item.id);
      if (!row) continue;
      const intent = ["demand", "supply", "spam", "ambiguous"].includes(item.intent) ? item.intent : "ambiguous";
      const confidence = Math.max(0, Math.min(1, Number(item.confidence) || 0));
      const category = categoryById.get(Number(item.category_id)) || null;
      const hasPhone = (row.lead_contacts || []).some((c) => c.kind === "phone");
      const hasLocation = Boolean(row.geom) || Boolean(row.city);
      const scored = scoreLead({
        intent,
        confidence,
        hasPhone,
        hasLocation,
        hasCategory: Boolean(category),
        publishedAt: row.published_at,
      });
      const status =
        intent === "demand" && confidence >= 0.75
          ? "qualified"
          : intent === "ambiguous" || intent === "spam"
            ? "needs_review"
            : "new";
      const { error: updateError } = await supabase
        .from("leads")
        .update({
          intent,
          intent_confidence: confidence,
          category_id: category?.id ?? null,
          category_confidence: category ? 0.9 : 0,
          service: item.service || null,
          urgency: ["low", "normal", "high", "unknown"].includes(item.urgency) ? item.urgency : "unknown",
          score: scored.score,
          score_breakdown: scored.breakdown,
          status,
          classifier_version: "llm-v1",
          updated_at: new Date().toISOString(),
        })
        .eq("id", row.id);
      if (updateError) throw updateError;
      updated++;
    }
  } catch (e) {
    failed += batch.length;
    console.error(`batch ${offset}: ${e.message}`);
  }
}

console.log(JSON.stringify({ processed: rows?.length ?? 0, updated, failed }));
