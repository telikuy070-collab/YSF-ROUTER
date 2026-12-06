import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

if (fs.existsSync(".env.worker.local")) process.loadEnvFile(".env.worker.local");
const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.worker.local");
  process.exit(1);
}

const file = process.argv[2];
if (!file) {
  console.error("Usage: node scripts/eval-import.mjs eval/golden.local.csv");
  process.exit(1);
}

function parseCsv(text) {
  const clean = text.replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"' && clean[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch !== "\r") {
      field += ch;
    }
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function bool(value) {
  const v = String(value || "").trim().toLowerCase();
  if (!v) return null;
  if (["true", "1", "yes", "y", "да"].includes(v)) return true;
  if (["false", "0", "no", "n", "нет"].includes(v)) return false;
  return null;
}

const rows = parseCsv(fs.readFileSync(file, "utf8"));
const [header, ...data] = rows;
const index = Object.fromEntries(header.map((name, i) => [name.trim(), i]));
const labeler = process.env.EVAL_LABELER || "owner";
const labels = [];
const errors = [];

for (let i = 0; i < data.length; i++) {
  const row = data[i];
  const leadId = String(row[index.lead_id] || "").trim();
  const intent = String(row[index.label_intent] || "").trim().toLowerCase();
  if (!leadId || !intent) continue;
  if (!["demand", "supply", "spam", "ambiguous"].includes(intent)) {
    errors.push(`row ${i + 2}: invalid label_intent "${intent}"`);
    continue;
  }
  labels.push({
    lead_id: leadId,
    labeler,
    intent_gold: intent,
    category_gold: row[index.label_category] ? Number(row[index.label_category]) : null,
    phone_gold: bool(row[index.label_phone]),
    location_gold: bool(row[index.label_location]),
    duplicate_of: row[index.duplicate_of] || null,
    notes: row[index.notes] || null,
  });
}

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}

const supabase = createClient(url, key, { db: { schema: "ysf" } });
const { error } = await supabase.from("lead_labels").upsert(labels, {
  onConflict: "lead_id,labeler",
});
if (error) throw error;
console.log(JSON.stringify({ file, labeler, imported: labels.length }));
