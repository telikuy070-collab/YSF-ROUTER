import { withCors, json, error } from "../_shared/http.ts";
import { getSupabaseClient } from "../_shared/supabase.ts";
import { normalizeText, sha256 } from "../_shared/utils.ts";
import { parseFlruList } from "./parser.ts";

const FLRU_BASE = "https://www.fl.ru";
const FLRU_PROJECTS = `${FLRU_BASE}/projects`;

interface FlruProject {
  id: string;
  title: string;
  description: string;
  url: string;
  price: string;
  category: string;
  skills: string[];
  published_at: string;
  is_remote: boolean;
  responses_count: number;
  views_count: number;
}

async function fetchFlruProjects(page = 1): Promise<{ items: FlruProject[]; hasMore: boolean }> {
  const url = `${FLRU_PROJECTS}/?page=${page}&kind=5`; // kind=5 for remote projects
  const res = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; YSF-Router/1.0; +https://github.com/telikuy070-collab/YSF-ROUTER)",
      "Accept": "text/html,application/xhtml+xml",
      "Accept-Language": "ru-RU,ru;q=0.9",
    },
    signal: AbortSignal.timeout(30000),
  });

  if (!res.ok) {
    if (res.status === 429) throw new Error("Rate limited (429)");
    throw new Error(`FL.ru HTTP ${res.status}`);
  }

  const html = await res.text();
  const items: FlruProject[] = parseFlruList(html).map((project) => ({
    ...project,
    category: "",
    is_remote: true,
    responses_count: 0,
    views_count: 0,
  }));

  // Check for next page
  const hasMore = html.includes('class="pagination') && html.includes(`page=${page + 1}`);

  return { items, hasMore };
}

Deno.serve(async (req) => {
  return withCors(req, async () => {
    const supabase = getSupabaseClient();
    const authHeader = req.headers.get("authorization");
    if (authHeader !== `Bearer ${Deno.env.get("CRON_SECRET")}`) {
      return error("Unauthorized", 401);
    }

    const body = await req.json().catch(() => ({}));
    const sourceKey = body.source_key || "flru";
    const config = body.config || {};
    const maxPages = config.max_pages || 3;

    const { data: run } = await supabase
      .from("crawl_runs")
      .insert({ source: sourceKey, source_key: sourceKey, status: "running", meta: { pages: maxPages } })
      .select("id")
      .single();

    let fetched = 0;
    let inserted = 0;
    let duplicates = 0;
    let errors = 0;

    try {
      for (let page = 1; page <= maxPages; page++) {
        let result;
        try {
          result = await fetchFlruProjects(page);
        } catch (e) {
          errors++;
          await supabase.from("fetch_log").insert({ source: sourceKey, level: "error", message: `Page ${page}: ${e instanceof Error ? e.message : String(e)}` });
          if ((e as Error).message.includes("429")) break;
          continue;
        }

        if (result.items.length === 0) break;
        fetched += result.items.length;

        for (const project of result.items) {
          const sourceId = project.id;
          const rawText = normalizeText(`${project.title} ${project.description}`);
          const contentHash = await sha256(rawText + sourceKey);

          const { data: existing } = await supabase
            .from("raw_items")
            .select("id")
            .eq("source", sourceKey)
            .eq("source_id", sourceId)
            .maybeSingle();

          if (existing) {
            duplicates++;
            continue;
          }

          await supabase
            .from("raw_items")
            .insert({
              source: sourceKey,
              source_id: sourceId,
              url: project.url,
              payload: project,
              content_hash: contentHash,
              fetched_at: new Date().toISOString(),
            })
            .select("id")
            .single();

          inserted++;
        }

        if (!result.hasMore) break;
        await new Promise(r => setTimeout(r, 1500));
      }

      await supabase
        .from("crawl_runs")
        .update({
          finished_at: new Date().toISOString(),
          status: errors > 0 ? "error" : "ok",
          fetched,
          inserted,
          duplicates,
          errors,
          meta: { pages: maxPages },
        })
        .eq("id", run?.id);

      return json({ fetched, inserted, duplicates, errors });
    } catch (e) {
      await supabase
        .from("crawl_runs")
        .update({
          finished_at: new Date().toISOString(),
          status: "error",
          fetched,
          inserted,
          duplicates,
          errors: errors + 1,
          meta: { error: e instanceof Error ? e.message : String(e) },
        })
        .eq("id", run?.id);
      return error(e instanceof Error ? e.message : String(e), 500);
    }
  });
});