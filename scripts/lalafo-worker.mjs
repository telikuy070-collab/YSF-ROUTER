import fs from "node:fs";
import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import {
  categorySlugFor,
  classify as classifyLead,
  emails as extractEmails,
  normalizeText as cleanText,
  phones as extractPhones,
  scoreLead,
  stripEmoji,
  telegrams as extractTelegrams,
  whatsapps as extractWhatsapps,
} from "./lib/lead-rules.mjs";

if (fs.existsSync(".env.worker.local")) process.loadEnvFile(".env.worker.local");

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.worker.local");
  process.exit(1);
}

const SOURCE = "lalafo";
const supabase = createClient(SUPABASE_URL, SERVICE_KEY, { db: { schema: "ysf" } });
const ENV_PAGES = Math.max(1, Number(process.env.LALAFO_PAGES || 1));
const QUERY_FILE = process.env.LALAFO_QUERIES_FILE;
const FILE_QUERIES =
  QUERY_FILE && fs.existsSync(QUERY_FILE) ? JSON.parse(fs.readFileSync(QUERY_FILE, "utf8")) : [];

function buildQuerySpecs(fileData, envQueries) {
  const specs = [];
  if (Array.isArray(fileData)) {
    for (const item of fileData) {
      if (typeof item === "string" && item.trim()) {
        specs.push({ id: `q:${item.trim()}`, query: item.trim() });
      } else if (item && typeof item === "object") {
        const query = String(item.query || "").trim();
        const cityId = item.cityId ?? item.city_id ?? null;
        const categoryId = item.categoryId ?? item.category_id ?? null;
        specs.push({
          id: item.id || `${cityId || 0}:${categoryId || 0}:${query}`,
          query,
          cityId,
          cityName: item.cityName || null,
          categoryId,
          categoryName: item.categoryName || null,
        });
      }
    }
    return specs;
  }
  if (!fileData || typeof fileData !== "object") return specs;

  const cities = Array.isArray(fileData.cities) ? fileData.cities : [];
  const categories = Array.isArray(fileData.categories) ? fileData.categories : [];
  const scopedCityIds = new Set(
    (Array.isArray(fileData.categoryCities) ? fileData.categoryCities : cities.map((c) => c.id)).map(Number)
  );

  for (const city of cities) {
    specs.push({
      id: `city:${city.id}`,
      query: "",
      cityId: city.id,
      cityName: city.name,
      categoryId: null,
      categoryName: null,
    });
  }

  for (const city of cities) {
    if (!scopedCityIds.has(Number(city.id))) continue;
    for (const category of categories) {
      for (const query of category.queries || []) {
        const text = String(query).trim();
        if (!text) continue;
        specs.push({
          id: `q:${city.id}:${category.id}:${text}`,
          query: text,
          cityId: city.id,
          cityName: city.name,
          categoryId: category.id,
          categoryName: category.name,
        });
      }
    }
  }

  for (const query of envQueries) {
    specs.push({ id: `q:${query}`, query });
  }

  const seen = new Set();
  return specs.filter((spec) => {
    const key = spec.id || `${spec.cityId || 0}:${spec.categoryId || 0}:${spec.query}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const ENV_QUERIES = (process.env.LALAFO_QUERIES || "")
  .split(",")
  .map((q) => q.trim())
  .filter(Boolean);
const { data: parserSettings } = await supabase
  .from("parser_settings")
  .select("paused, all_categories, pages, queries, run_requested")
  .eq("id", 1)
  .maybeSingle();

if (parserSettings?.paused) {
  console.log(JSON.stringify({ skipped: "paused" }));
  process.exit(0);
}

const PAGES = Math.max(1, Math.min(10, Number(parserSettings?.pages ?? ENV_PAGES)));
const ALL_CATEGORIES =
  parserSettings?.all_categories ?? process.env.LALAFO_ALL_CATEGORIES === "1";
const SETTINGS_QUERIES = Array.isArray(parserSettings?.queries)
  ? parserSettings.queries.map((q) => String(q).trim()).filter(Boolean)
  : [];
const QUERIES = buildQuerySpecs(FILE_QUERIES, [...ENV_QUERIES, ...SETTINGS_QUERIES]);
if (parserSettings?.run_requested) {
  await supabase.from("parser_settings").update({ run_requested: false }).eq("id", 1);
}
const DELAY_MS = Number(process.env.LALAFO_DELAY_MS || 1200);
const MAX_RUNTIME_MS = Number(process.env.LALAFO_MAX_RUNTIME_MS || 5 * 60 * 1000);
const CONCURRENCY = Math.max(1, Number(process.env.LALAFO_CONCURRENCY || 6));

const FEED_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36",
  Accept: "application/json, text/plain, */*",
  "Accept-Language": "ru-RU,ru;q=0.9",
  Referer: "https://lalafo.kg/",
  "country-id": "12",
  device: "web_android",
  language: "ru_RU",
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function mapLimit(items, limit, fn) {
  let index = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const current = index++;
      if (current >= items.length) return;
      await fn(items[current]);
    }
  });
  await Promise.all(workers);
}
const nowIso = () => new Date().toISOString();
const hash = (text) => crypto.createHash("sha256").update(text).digest("hex");

function absoluteUrl(value) {
  const url = String(value || "");
  if (!url) return "";
  if (url.startsWith("http")) return url;
  return `https://lalafo.kg${url.startsWith("/") ? "" : "/"}${url}`;
}

function isoFromUnix(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? new Date(n * 1000).toISOString() : null;
}

function cityKey(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^a-zа-я0-9]/gi, "");
}

function normalizeText(text) {
  return String(text || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function normalizePhone(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("996")) return `+${digits}`;
  if (digits.length === 10 && digits.startsWith("0")) return `+996${digits.slice(1)}`;
  if (digits.length === 9) return `+996${digits}`;
  return null;
}

function phones(text) {
  const found = String(text || "").match(/(?:\+?\d[\d\s\-()]{7,}\d)/g) || [];
  return [...new Set(found.map(normalizePhone).filter(Boolean))];
}

function telegrams(text) {
  const found = String(text || "").matchAll(/(?:^|[^\w@])@([a-zA-Z][a-zA-Z0-9_]{4,31})/g);
  return [...new Set([...found].map((m) => `@${m[1]}`))];
}

function emails(text) {
  return [...new Set(String(text || "").match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [])];
}

function whatsapps(text) {
  const found = String(text || "").matchAll(
    /(?:whatsapp(?:\.com)?|wa\.me|api\.whatsapp\.com)[\s/:\\-]*(\+?\d[\d\s\-()]{7,}\d)/gi
  );
  return [...new Set([...found].map((m) => normalizePhone(m[1])).filter(Boolean))];
}

function classify(text) {
  const workSeeking = /(ищу|ищем)\s+(работу|подработку|клиентов|покупател|заказы)/i.test(text);
  const offers = /(продаю|продам|продается|продаётся|сдам|сдается|сдаётся|оказываю|предлагаю|выкуп|покупаем|на заказ)/i.test(
    text
  );
  const strongDemand = /(куплю|сниму|найму|закажу|требуется|требуются|нужен|нужна|вакансия|ищем)/i.test(text);
  const serviceContext =
    /(мастер|электрик|сантехник|грузчик|разнорабоч|ремонт|услуг|работник|строител|водител|сварщик|уборк|нян|сиделк|курс|урок|перевозк|доставк|мебел|техник|кондиционер|окн|двер|плитк|обои|штукатур|маляр|кровл|фундамент|кран|экскаватор|погрузк|разгрузк|плотник|столяр|автоэлектрик|автослесар|шиномонтаж|клининг|отоплен|бурен|скважин|забор|натяжн|потолок|гипсокартон|кафел|монтаж|демонтаж)/i.test(
      text
    );
  const seek = /(^|\s)(ищу|ищем)(\s|$)/i.test(text);

  if (workSeeking || offers) return { intent: "supply", confidence: 0.9, version: "rules-v2" };
  if (strongDemand) return { intent: "demand", confidence: 0.85, version: "rules-v2" };
  if (seek && serviceContext) return { intent: "demand", confidence: 0.8, version: "rules-v2" };
  if (seek || /(нужно|нужна|нужен)/i.test(text)) return { intent: "ambiguous", confidence: 0.45, version: "rules-v2" };
  return { intent: "supply", confidence: 0.55, version: "rules-v2" };
}

async function fetchPage(spec, page) {
  const url = new URL("https://lalafo.kg/api/search/v3/feed");
  url.searchParams.set("expand", "url");
  url.searchParams.set("per-page", "50");
  url.searchParams.set("page", String(page));
  if (spec.query) url.searchParams.set("q", spec.query);
  if (spec.cityId) url.searchParams.set("city_id", String(spec.cityId));
  if (spec.categoryId) url.searchParams.set("category_id", String(spec.categoryId));

  const res = await fetch(url, { headers: FEED_HEADERS, redirect: "error", signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`Lalafo HTTP ${res.status}`);
  const data = await res.json();
  return { items: Array.isArray(data.items) ? data.items : [], url: url.toString() };
}

async function upsertLegacyListing(item, fields) {
  const { data, error } = await supabase
    .from("listings")
    .upsert(
      {
        type: fields.intent === "demand" ? "demand" : "supply",
        source: SOURCE,
        url: fields.url,
        content_hash: fields.contentHash,
        raw_text: fields.rawText,
        region_id: fields.regionId,
        category_id: fields.categoryId,
        city: fields.city,
        district: fields.district,
        geom: fields.geom,
        is_nearby: false,
        is_remote: false,
        published_at: fields.publishedAt,
        time_source: fields.publishedAt ? "parsed" : "imported",
        raw: item,
      },
      { onConflict: "url" }
    )
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

async function upsertLead(rawId, legacyId, fields) {
  const status =
    fields.intent === "demand" && fields.confidence >= 0.8
      ? "qualified"
      : fields.intent === "ambiguous"
        ? "needs_review"
        : "new";
  const { data, error } = await supabase
    .from("leads")
    .upsert(
      {
        raw_item_id: rawId,
        legacy_listing_id: legacyId,
        source: SOURCE,
        source_id: fields.sourceId,
        url: fields.url,
        intent: fields.intent,
        intent_confidence: fields.confidence,
        source_category_id: fields.sourceCategoryId,
        source_category_name: fields.sourceCategoryName,
        category_id: fields.categoryId,
        category_confidence: fields.categoryConfidence,
        raw_text: fields.rawText,
        city: fields.city,
        district: fields.district,
        region_id: fields.regionId,
        geom: fields.geom,
        geo_confidence: fields.geoConfidence,
        published_at: fields.publishedAt,
        time_source: fields.publishedAt ? "parsed" : "imported",
        score: fields.score,
        score_breakdown: fields.scoreBreakdown,
        status,
        classifier_version: fields.version,
        updated_at: nowIso(),
      },
      { onConflict: "source,source_id" }
    )
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

async function upsertContacts(leadId, legacyId, fields) {
  const phoneRows = [...new Set([...extractPhones(fields.rawText), ...extractPhones(fields.mobile)])];
  const contacts = [
    ...phoneRows.map((value) => ({ lead_id: leadId, kind: "phone", value, normalized_value: value, confidence: 0.9 })),
    ...extractTelegrams(fields.rawText).map((value) => ({
      lead_id: leadId,
      kind: "telegram",
      value,
      normalized_value: value,
    })),
    ...extractEmails(fields.rawText).map((value) => ({ lead_id: leadId, kind: "email", value, normalized_value: value, confidence: 0.8 })),
    ...extractWhatsapps(fields.rawText).map((value) => ({
      lead_id: leadId,
      kind: "whatsapp",
      value,
      normalized_value: value,
    })),
  ];

  if (contacts.length) {
    const { error } = await supabase
      .from("lead_contacts")
      .upsert(contacts, { onConflict: "lead_id,kind,value", ignoreDuplicates: true });
    if (error) console.warn("lead_contacts:", error.message);

    const legacy = contacts.map((c) => ({
      listing_id: legacyId,
      kind: c.kind,
      value: c.value,
      verified: false,
    }));
    const { error: legacyError } = await supabase
      .from("contacts")
      .upsert(legacy, { onConflict: "listing_id,kind,value", ignoreDuplicates: true });
    if (legacyError) console.warn("contacts:", legacyError.message);
  }
}

async function processItem(item, existingRawIds) {
  const sourceId = String(item.id || "").trim();
  const url = absoluteUrl(item.url || item.share_url || item.web_url);
  if (!sourceId || !url) return { skipped: true };

  const title = String(item.title || "");
  const description = String(item.description || "");
  const adLabel = String(item.ad_label || "");
  const rawText = stripEmoji(cleanText(`${title} ${description} ${adLabel} ${item.city || ""}`));
  const publishedAt = isoFromUnix(item.created_time) || isoFromUnix(item.updated_time);
  const lat = Number(item.lat);
  const lng = Number(item.lng);
  const geom = Number.isFinite(lat) && Number.isFinite(lng) ? `SRID=4326;POINT(${lng} ${lat})` : null;
  const contentHash = hash(rawText);
  const classified = classifyLead(`${title} ${description} ${adLabel}`);
  const categorySlug = categorySlugFor(rawText);
  const category = categoriesBySlug.get(categorySlug) || null;
  const cityName = String(item.city || "");
  const regionId = cityIdByName.get(cityKey(cityName)) ?? null;
  const hasPhone = extractPhones(rawText).length > 0 || extractPhones(item.mobile).length > 0;
  const hasLocation = Boolean(geom) || Boolean(cityName);
  const scored = scoreLead({
    intent: classified.intent,
    confidence: classified.confidence,
    hasPhone,
    hasLocation,
    hasCategory: Boolean(category) && categorySlug !== "prochee",
    publishedAt,
  });

  const duplicate = existingRawIds.has(sourceId);
  existingRawIds.add(sourceId);

  const { data: raw, error: rawError } = await supabase
    .from("raw_items")
    .upsert(
      {
        source: SOURCE,
        source_id: sourceId,
        url,
        fetched_at: nowIso(),
        payload: item,
        content_hash: contentHash,
      },
      { onConflict: "source,source_id" }
    )
    .select("id")
    .single();
  if (rawError) throw rawError;

  const fields = {
    sourceId,
    url,
    rawText,
    sourceCategoryId: item.category_id ? String(item.category_id) : null,
    sourceCategoryName:
      (typeof item.category_name === "string" && item.category_name) ||
      (item.category && typeof item.category.name === "string" ? item.category.name : null),
    city: cityName,
    district: String(item.district || ""),
    regionId,
    geom,
    geoConfidence: geom ? 1 : cityName ? 0.5 : 0,
    publishedAt,
    mobile: item.mobile,
    contentHash,
    categoryId: category?.id ?? null,
    categoryConfidence: category && categorySlug !== "prochee" ? 0.8 : 0.3,
    intent: classified.intent,
    confidence: classified.confidence,
    version: classified.version,
    score: scored.score,
    scoreBreakdown: scored.breakdown,
  };

  const legacyId = await upsertLegacyListing(item, fields);
  const leadId = await upsertLead(raw.id, legacyId, fields);
  await upsertContacts(leadId, legacyId, fields);
  return { skipped: false, duplicate, publishedAt };
}

const startedAt = Date.now();
const { data: state } = await supabase.from("source_state").select("*").eq("source", SOURCE).maybeSingle();
const { data: cursorRows } = await supabase.from("source_cursors").select("query, cursor").eq("source", SOURCE);
const cursorByQuery = new Map(
  (cursorRows || []).map((row) => [row.query || "", row.cursor ? new Date(row.cursor).getTime() : null])
);

const { data: rawRows } = await supabase.from("raw_items").select("source_id").eq("source", SOURCE);
const existingRawIds = new Set((rawRows || []).map((row) => String(row.source_id)));
const { data: categoryRows } = await supabase.from("categories").select("id, name, slug");
const categoriesBySlug = new Map((categoryRows || []).map((row) => [row.slug, row]));
const { data: cityRows } = await supabase.from("regions").select("id, name").eq("type", "city");
const cityIdByName = new Map((cityRows || []).map((row) => [cityKey(row.name), row.id]));
const { data: run } = await supabase
  .from("crawl_runs")
  .insert({ source: SOURCE, status: "running", meta: { pages: PAGES } })
  .select("id")
  .single();

let fetched = 0;
let inserted = 0;
let duplicates = 0;
let skipped = 0;
let errors = 0;
let deduped = 0;
let dedupedSimilar = 0;
let newest = state?.cursor ? new Date(state.cursor).toISOString() : null;
const queries = [
  ...(ALL_CATEGORIES ? [{ id: "all", query: "" }] : []),
  ...QUERIES,
];
if (queries.length === 0) queries.push({ id: "all", query: "" });

function cutoff(cursor, publishedAt) {
  if (!cursor || !publishedAt) return false;
  return Date.parse(publishedAt) < cursor;
}

try {
  for (const spec of queries) {
    const queryKey = spec.id || `${spec.cityId || 0}:${spec.categoryId || 0}:${spec.query || ""}`;
    const queryCursor = cursorByQuery.get(queryKey) ?? null;
    let queryNewest = queryCursor ? new Date(queryCursor).toISOString() : null;
    try {
      for (let page = 1; page <= PAGES; page++) {
        if (Date.now() - startedAt > MAX_RUNTIME_MS) throw new Error("max runtime exceeded");
        const { items } = await fetchPage(spec, page);
        if (items.length === 0) break;
        fetched += items.length;

        const fresh = [];
        for (const item of items) {
          const publishedAt = isoFromUnix(item.created_time) || isoFromUnix(item.updated_time);
          if (cutoff(queryCursor, publishedAt)) {
            skipped++;
            continue;
          }
          fresh.push(item);
          if (publishedAt && (!queryNewest || Date.parse(publishedAt) > Date.parse(queryNewest))) {
            queryNewest = publishedAt;
          }
          if (publishedAt && (!newest || Date.parse(publishedAt) > Date.parse(newest))) {
            newest = publishedAt;
          }
        }

        await mapLimit(fresh, CONCURRENCY, async (item) => {
          try {
            const result = await processItem(item, existingRawIds);
            if (result.skipped) skipped++;
            else {
              inserted++;
              if (result.duplicate) duplicates++;
            }
          } catch (e) {
            errors++;
            console.warn(`item ${item.id}: ${e.message}`);
          }
        });

        console.log(
          JSON.stringify({
            query: spec.query || "*",
            cityId: spec.cityId || null,
            categoryId: spec.categoryId || null,
            page,
            items: items.length,
            fresh: fresh.length,
            fetched,
            inserted,
            duplicates,
            skipped,
            errors,
          })
        );
        if (items.length < 50) break;
        if (queryCursor && fresh.length === 0) break;
        await sleep(DELAY_MS);
      }

      await supabase.from("source_cursors").upsert(
        {
          source: SOURCE,
          query: queryKey,
          cursor: queryNewest,
          last_run_at: nowIso(),
          last_error: null,
        },
        { onConflict: "source,query" }
      );
    } catch (e) {
      errors++;
      const message = e instanceof Error ? e.message : String(e);
      await supabase.from("source_cursors").upsert(
        {
          source: SOURCE,
          query: queryKey,
          cursor: queryNewest,
          last_run_at: nowIso(),
          last_error: message,
        },
        { onConflict: "source,query" }
      );
      if (message === "max runtime exceeded") throw e;
      console.error(`query="${spec.query || "*"}" city=${spec.cityId || "-"} category=${spec.categoryId || "-"}: ${message}`);
    }
  }

  try {
    const { data: dedupeCount, error: dedupeError } = await supabase.rpc("dedupe_leads", { p_days: 7 });
    if (dedupeError) throw dedupeError;
    deduped = Number(dedupeCount || 0);
    const { data: similarCount, error: similarError } = await supabase.rpc("dedupe_similar", {
      p_days: 7,
      p_threshold: 0.92,
    });
    if (similarError) console.warn(`dedupe_similar: ${similarError.message}`);
    else dedupedSimilar = Number(similarCount || 0);
  } catch (e) {
    errors++;
    console.warn(`dedupe: ${e instanceof Error ? e.message : String(e)}`);
  }

  await supabase.from("source_state").upsert(
    {
      source: SOURCE,
      last_run_at: nowIso(),
      cursor: newest,
      last_error: null,
      updated_at: nowIso(),
    },
    { onConflict: "source" }
  );
  if (run?.id) {
    await supabase
      .from("crawl_runs")
      .update({
        finished_at: nowIso(),
        status: errors > 0 ? "error" : "ok",
        fetched,
        inserted,
        duplicates,
        errors,
        meta: { queries: queries.length, pages: PAGES, cursor: newest, deduped, dedupedSimilar },
      })
      .eq("id", run.id);
  }
  console.log(JSON.stringify({ fetched, inserted, duplicates, skipped, errors, deduped, dedupedSimilar, cursor: newest }));
} catch (e) {
  const message = e instanceof Error ? e.message : String(e);
  const partial = message === "max runtime exceeded";
  if (!partial) errors++;
  await supabase
    .from("source_state")
    .upsert(
      {
        source: SOURCE,
        last_run_at: nowIso(),
        cursor: newest,
        last_error: partial ? null : message,
        updated_at: nowIso(),
      },
      { onConflict: "source" }
    );
  if (run?.id) {
    await supabase
      .from("crawl_runs")
      .update({
        finished_at: nowIso(),
        status: partial ? "ok" : "error",
        fetched,
        inserted,
        duplicates,
        errors,
        meta: partial ? { partial: true } : { error: message },
      })
      .eq("id", run.id);
  }
  console.error(partial ? "partial run: max runtime exceeded" : message);
  process.exitCode = partial ? 0 : 1;
}
