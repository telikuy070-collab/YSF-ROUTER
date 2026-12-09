import fs from "node:fs";
import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";

if (fs.existsSync(".env.worker.local")) process.loadEnvFile(".env.worker.local");
const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.worker.local");
  process.exit(1);
}

const supabase = createClient(url, key, { db: { schema: "ysf" } });
const PAGES = Math.max(1, Number(process.env.DIGITAL_PAGES || 2));
const FLRU_BASE = "https://www.fl.ru";
const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml",
  "Accept-Language": "ru-RU,ru;q=0.9",
  Referer: "https://www.fl.ru/projects/",
};

const hash = (text) => crypto.createHash("sha256").update(text).digest("hex");
const clean = (text) => String(text || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

async function fetchFlru(page) {
  const res = await fetch(`${FLRU_BASE}/projects/?page=${page}&kind=5`, {
    headers: HEADERS,
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`FL.ru HTTP ${res.status}`);
  const html = await res.text();
  const items = [];
  const regex = /<div[^>]*class="[^"]*b-post__grid[^"]*"[^>]*>([\s\S]*?)(?=<div[^>]*class="[^"]*b-post__grid|<\/main>|$)/gi;
  let match;
  while ((match = regex.exec(html)) !== null) {
    const article = match[1];
    const idMatch = article.match(/id="prj_name_(\d+)"/i) || article.match(/\/projects\/(\d+)\//i);
    const titleMatch = article.match(/<h2[^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i);
    const hrefMatch = article.match(/href="(\/projects\/[^"]+)"/i);
    const priceMatch = article.match(/b-post__price[^>]*>([\s\S]*?)<\/div>/i);
    if (!idMatch || !titleMatch || !hrefMatch) continue;
    const title = clean(titleMatch[1]);
    if (!title) continue;
    items.push({
      id: idMatch[1],
      title,
      url: `${FLRU_BASE}${hrefMatch[1]}`,
      price: priceMatch ? clean(priceMatch[1]) : null,
      description: "",
      source: "flru",
    });
  }
  return items;
}

async function updateCrawl(runId, fields) {
  if (runId) await supabase.from("crawl_runs").update(fields).eq("id", runId);
}

async function run() {
  const { data: source } = await supabase.from("sources").select("*").eq("key", "flru").maybeSingle();
  if (source && !source.enabled) {
    console.log(JSON.stringify({ skipped: "flru_disabled" }));
    return;
  }

  const { data: run } = await supabase
    .from("crawl_runs")
    .insert({ source: "flru", source_key: "flru", status: "running", meta: { pages: PAGES, local: true } })
    .select("id")
    .single();

  let fetched = 0;
  let inserted = 0;
  let duplicates = 0;
  let pageErrors = 0;
  let insertErrors = 0;

  const insertRaw = async (row) => {
    for (let attempt = 1; attempt <= 2; attempt++) {
      const { error } = await supabase.from("raw_items").insert(row);
      if (!error) return null;
      if (attempt === 2) return error;
      await new Promise((resolve) => setTimeout(resolve, 800));
    }
    return null;
  };

  try {
    for (let page = 1; page <= PAGES; page++) {
      let items;
      try {
        items = await fetchFlru(page);
      } catch (e) {
        pageErrors++;
        const detail = e instanceof Error
          ? `${e.message}${e.cause ? ` (${e.cause.code || e.cause.message || String(e.cause)})` : ""}`
          : String(e);
        await supabase.from("fetch_log").insert({
          source: "flru",
          level: "error",
          message: `Page ${page}: ${detail}`,
        });
        break;
      }
      if (!items.length) break;
      fetched += items.length;
      for (const item of items) {
        const text = clean(`${item.title} ${item.description}`);
        const contentHash = hash(text + "flru");
        const { data: existing } = await supabase
          .from("raw_items")
          .select("id")
          .eq("source", "flru")
          .eq("source_id", item.id)
          .maybeSingle();
        if (existing) {
          duplicates++;
          continue;
        }
        const error = await insertRaw({
          source: "flru",
          source_id: item.id,
          url: item.url,
          payload: { ...item, text },
          content_hash: contentHash,
          fetched_at: new Date().toISOString(),
        });
        if (error) {
          insertErrors++;
          console.warn(`insert ${item.id}: ${error.message}`);
        } else {
          inserted++;
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }

    const totalErrors = pageErrors + insertErrors;
    await updateCrawl(run?.id, {
      finished_at: new Date().toISOString(),
      status: pageErrors > 0 ? "error" : "ok",
      fetched,
      inserted,
      duplicates,
      errors: totalErrors,
      meta: { pages: PAGES, local: true },
    });
    await supabase
      .from("sources")
      .update({
        status: pageErrors > 0 ? "error" : "active",
        last_error: pageErrors > 0 ? "Some pages failed" : null,
        last_run_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("key", "flru");
    console.log(JSON.stringify({ fetched, inserted, duplicates, pageErrors, insertErrors }));
    if (pageErrors > 0) process.exitCode = 1;
  } catch (e) {
    await updateCrawl(run?.id, {
      finished_at: new Date().toISOString(),
      status: "error",
      fetched,
      inserted,
      duplicates,
      errors: pageErrors + insertErrors + 1,
      meta: { error: e instanceof Error ? e.message : String(e) },
    });
    console.error(e);
    process.exitCode = 1;
  }
}

const watchdog = setTimeout(() => {
  console.error("digital-worker timeout after 8 minutes");
  process.exit(2);
}, 8 * 60 * 1000);
watchdog.unref();

process.on("unhandledRejection", (e) => {
  console.error(e);
  process.exitCode = 1;
});

await run();
