import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

if (fs.existsSync(".env.worker.local")) process.loadEnvFile(".env.worker.local");

const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.worker.local");
  process.exit(1);
}

const supabase = createClient(url, key, { db: { schema: "ysf" } });
const limit = Math.max(1, Number(process.env.EVAL_LIMIT || 300));

const { data, error } = await supabase
  .from("lead_eval")
  .select("id, source, intent, raw_text, city, district, has_phone, has_location, labeler")
  .is("labeler", null)
  .limit(1000);
if (error) throw error;

const rows = data || [];
for (let i = rows.length - 1; i > 0; i--) {
  const j = Math.floor(Math.random() * (i + 1));
  [rows[i], rows[j]] = [rows[j], rows[i]];
}

const escape = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
const header = [
  "lead_id",
  "source",
  "current_intent",
  "has_phone",
  "has_location",
  "raw_text",
  "label_intent",
  "label_category",
  "label_phone",
  "label_location",
  "duplicate_of",
  "notes",
];
const lines = [header.join(",")];
for (const row of rows.slice(0, limit)) {
  lines.push(
    [
      row.id,
      row.source,
      row.intent,
      row.has_phone,
      row.has_location,
      row.raw_text,
      "",
      "",
      "",
      "",
      "",
      "",
    ]
      .map(escape)
      .join(",")
  );
}

const out = "eval/golden.local.csv";
fs.writeFileSync(out, "\uFEFF" + lines.join("\r\n") + "\r\n", "utf8");
console.log(JSON.stringify({ file: out, exported: Math.min(rows.length, limit), available: rows.length }));
