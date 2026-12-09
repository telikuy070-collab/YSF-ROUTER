import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createClient } from "@supabase/supabase-js";

/*
Adapter contract:
- scripts/adapters/<name>.mjs exports meta { key, name } and collect({ pages, signal, logger }).
- collect resolves { items, pageErrors }; pageErrors entries are { page, message }.
- item is { source_id, url, title, text, price_text?, published_at?, raw? }.
- Adapters only fetch and parse; all persistence happens in this runner.
*/

if (fs.existsSync(".env.worker.local")) process.loadEnvFile(".env.worker.local");

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const requestedPages = Number(process.env.DIGITAL_PAGES || 2);
const PAGES = Number.isFinite(requestedPages) && requestedPages >= 1 ? Math.floor(requestedPages) : 2;
const requestedSources = new Set(
  String(process.env.DIGITAL_SOURCES || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
);
const controller = new AbortController();

const hash = (text) => crypto.createHash("sha256").update(text).digest("hex");
const clean = (text) => String(text || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

function formatError(e) {
  if (e instanceof Error) {
    return `${e.message}${e.cause ? ` (${e.cause.code || e.cause.message || String(e.cause)})` : ""}`;
  }
  return String(e);
}

function loggerFor(key) {
  return {
    info: (message) => console.log(`[${key}] ${message}`),
    warn: (message) => console.warn(`[${key}] ${message}`),
    error: (message) => console.error(`[${key}] ${message}`),
  };
}

function pageErrorMessage(pageError) {
  if (typeof pageError === "string") return pageError;
  if (pageError && typeof pageError === "object" && "message" in pageError) {
    return pageError.page > 0 ? `Page ${pageError.page}: ${pageError.message}` : String(pageError.message);
  }
  return String(pageError);
}

function sourceConfig(source) {
  if (!source?.config) return {};
  if (typeof source.config === "string") {
    try {
      return JSON.parse(source.config);
    } catch {
      return {};
    }
  }
  return typeof source.config === "object" ? source.config : {};
}

async function loadAdapters() {
  const adaptersDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "adapters");
  let files;
  try {
    files = (await fs.promises.readdir(adaptersDir)).filter((file) => file.endsWith(".mjs")).sort();
  } catch (e) {
    console.error(`adapters directory: ${formatError(e)}`);
    process.exitCode = 1;
    return [];
  }

  const adapters = [];
  for (const file of files) {
    try {
      const mod = await import(pathToFileURL(path.join(adaptersDir, file)).href);
      if (!mod.meta?.key || !mod.meta?.name || typeof mod.collect !== "function") {
        throw new Error(`Invalid adapter contract in ${file}: expected meta {key, name} and collect()`);
      }
      adapters.push(mod);
    } catch (e) {
      console.error(`adapter load ${file}: ${formatError(e)}`);
      process.exitCode = 1;
    }
  }
  return adapters;
}

async function writeFetchLog(supabase, key, message) {
  try {
    const { error } = await supabase.from("fetch_log").insert({ source: key, level: "error", message });
    if (error) console.warn(`fetch_log ${key}: ${error.message}`);
  } catch (e) {
    console.warn(`fetch_log ${key}: ${formatError(e)}`);
  }
}

async function updateCrawlRun(supabase, runId, fields) {
  if (!runId) return;
  try {
    const { error } = await supabase.from("crawl_runs").update(fields).eq("id", runId);
    if (error) console.warn(`crawl_runs update ${runId}: ${error.message}`);
  } catch (e) {
    console.warn(`crawl_runs update ${runId}: ${formatError(e)}`);
  }
}

async function updateSource(supabase, key, fields) {
  try {
    const { error } = await supabase.from("sources").update(fields).eq("key", key);
    if (error) console.warn(`sources update ${key}: ${error.message}`);
  } catch (e) {
    console.warn(`sources update ${key}: ${formatError(e)}`);
  }
}

async function insertRaw(supabase, row) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    const { error } = await supabase.from("raw_items").insert(row);
    if (!error) return null;
    if (attempt === 2) return error;
    await new Promise((resolve) => setTimeout(resolve, 800));
  }
  return null;
}

async function runAdapter(supabase, adapter) {
  const key = adapter.meta.key;
  const logger = loggerFor(key);

  if (requestedSources.size && !requestedSources.has(key)) {
    console.log(JSON.stringify({ skipped: `${key}_not_requested` }));
    return false;
  }

  const { data: source, error: sourceError } = await supabase.from("sources").select("*").eq("key", key).maybeSingle();
  if (sourceError) {
    console.error(`[${key}] source lookup: ${sourceError.message}`);
    process.exitCode = 1;
    return false;
  }
  if (!source) {
    console.log(JSON.stringify({ skipped: `${key}_missing` }));
    return false;
  }
  if (!source.enabled) {
    console.log(JSON.stringify({ skipped: `${key}_disabled` }));
    return false;
  }
  if (source.status === "disabled") {
    console.log(JSON.stringify({ skipped: `${key}_status_disabled` }));
    return false;
  }
  if (sourceConfig(source).local !== true) {
    console.log(JSON.stringify({ skipped: `${key}_not_local` }));
    return false;
  }

  const { data: run, error: runError } = await supabase
    .from("crawl_runs")
    .insert({ source: key, source_key: key, status: "running", meta: { local: true, pages: PAGES } })
    .select("id")
    .single();
  if (runError || !run) {
    const message = runError ? runError.message : "crawl_runs insert returned no row";
    console.error(`[${key}] crawl_run: ${message}`);
    await writeFetchLog(supabase, key, `crawl_run create: ${message}`);
    process.exitCode = 1;
    return false;
  }

  let fetched = 0;
  let inserted = 0;
  let duplicates = 0;
  let pageErrors = 0;
  let insertErrors = 0;

  try {
    let collected = { items: [], pageErrors: [] };
    try {
      collected = (await adapter.collect({ pages: PAGES, signal: controller.signal, logger })) || collected;
    } catch (e) {
      collected = { items: [], pageErrors: [{ page: 0, message: formatError(e) }] };
    }

    const items = Array.isArray(collected.items) ? collected.items : [];
    const adapterPageErrors = Array.isArray(collected.pageErrors) ? collected.pageErrors : [];
    for (const pageError of adapterPageErrors) {
      pageErrors++;
      await writeFetchLog(supabase, key, pageErrorMessage(pageError));
    }

    fetched = items.length;
    for (const item of items) {
      const text = clean(item?.text || item?.title || "");
      if (!item?.source_id || !item?.url || !text) {
        insertErrors++;
        console.warn(`insert ${key}: invalid item ${JSON.stringify(item)}`);
        continue;
      }
      const contentHash = hash(text + key);
      const { data: existing, error: existingError } = await supabase
        .from("raw_items")
        .select("id")
        .eq("source", key)
        .eq("source_id", item.source_id)
        .maybeSingle();
      if (existingError) console.warn(`duplicate check ${key} ${item.source_id}: ${existingError.message}`);
      if (existing) {
        duplicates++;
        continue;
      }
      const error = await insertRaw(supabase, {
        source: key,
        source_id: item.source_id,
        url: item.url,
        payload: { ...item, text },
        content_hash: contentHash,
        fetched_at: new Date().toISOString(),
      });
      if (error) {
        insertErrors++;
        console.warn(`insert ${item.source_id}: ${error.message}`);
      } else {
        inserted++;
      }
    }

    const hasPageErrors = pageErrors > 0;
    await updateCrawlRun(supabase, run.id, {
      finished_at: new Date().toISOString(),
      status: hasPageErrors ? "error" : "ok",
      fetched,
      inserted,
      duplicates,
      errors: pageErrors + insertErrors,
      meta: { local: true, pages: PAGES },
    });
    await updateSource(supabase, key, {
      status: hasPageErrors ? "error" : "active",
      last_error: hasPageErrors ? "Some pages failed" : null,
      last_run_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    console.log(JSON.stringify({ source: key, fetched, inserted, duplicates, pageErrors, insertErrors }));
    if (hasPageErrors) process.exitCode = 1;
    return hasPageErrors;
  } catch (e) {
    const message = formatError(e);
    await updateCrawlRun(supabase, run.id, {
      finished_at: new Date().toISOString(),
      status: "error",
      fetched,
      inserted,
      duplicates,
      errors: pageErrors + insertErrors + 1,
      meta: { local: true, pages: PAGES, error: message },
    });
    await writeFetchLog(supabase, key, message);
    await updateSource(supabase, key, {
      status: "error",
      last_error: message,
      last_run_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    console.error(e);
    process.exitCode = 1;
    return true;
  }
}

async function main() {
  const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, { db: { schema: "ysf" } });
  const adapters = await loadAdapters();

  for (const adapter of adapters) {
    if (controller.signal.aborted) break;
    await runAdapter(supabase, adapter);
  }
}

const watchdog = setTimeout(() => {
  console.error("digital-worker timeout after 8 minutes");
  controller.abort(new Error("digital-worker timeout after 8 minutes"));
  process.exitCode = 1;
}, 8 * 60 * 1000);
watchdog.unref();

process.on("unhandledRejection", (e) => {
  console.error(e);
  process.exitCode = 1;
});

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.worker.local");
  process.exitCode = 1;
} else {
  await main();
}
