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
const { data, error } = await supabase.rpc("parser_metrics");
if (error) throw error;
console.log(JSON.stringify(data, null, 2));
