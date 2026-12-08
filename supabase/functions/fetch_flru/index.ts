import { withCors, json, error } from "../_shared/http.ts";
import { getSupabaseClient } from "../_shared/supabase.ts";
import { sha256 } from "../_shared/utils.ts";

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
  const items: FlruProject[] = [];

  // FL.ru uses b-project class for project cards
  const projectRegex = /<div[^>]*class="[^"]*b-post__grid[^"]*"[^>]*>([\s\S]*?)(?=<div[^>]*class="[^"]*b-post__grid|<\/main>|$)/gi;
  let match;
  while ((match = projectRegex.exec(html)) !== null) {
    const article = match[1];
    const idMatch = article.match(/id="prj_name_(\d+)"/i) || article.match(/\/projects\/(\d+)\//i);
    const id = idMatch ? idMatch[1] : "";

    const titleMatch = article.match(/<h2[^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i);
    const title = titleMatch ? titleMatch[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "";

    const urlMatch = article.match(/href="(\/projects\/[^"]+)"/i);
    const url = urlMatch ? `${FLRU_BASE}${urlMatch[1]}` : "";

    const descMatch = article.match(/<div[^>]*class="[^"]*b-post__txt[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
    const description = descMatch ? descMatch[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "";

    const priceMatch = article.match(/<span[^>]*class="[^"]*b-post__price[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
    const price = priceMatch ? priceMatch[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "";

    const dateMatch = article.match(/<span[^>]*class="[^"]*b-post__date[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
    const publishedText = dateMatch ? dateMatch[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "";
    const published_at = parseFlruDate(publishedText);

    const skillsMatches = article.matchAll(/<a[^>]*class="[^"]*b-post__tag[^"]*"[^>]*>([^<]+)<\/a>/gi);
    const skills = [...skillsMatches].map(m => m[1].trim());

    if (id && title) {
      items.push({
        id,
        title,
        description,
        url,
        price,
        category: "",
        skills,
        published_at,
        is_remote: true,
        responses_count: 0,
        views_count: 0,
      });
    }
  }

  // Check for next page
  const hasMore = html.includes('class="pagination') && html.includes(`page=${page + 1}`);

  return { items, hasMore };
}

function parseFlruDate(text: string): string {
  const now = new Date();
  const lower = text.toLowerCase();
  if (lower.includes("сегодня")) return now.toISOString();
  if (lower.includes("вчера")) return new Date(now.getTime() - 86400000).toISOString();
  if (lower.includes("мин")) return now.toISOString();
  if (lower.includes("час")) return now.toISOString();
  // Try to parse dd.mm.yyyy
  const dm = text.match(/(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?/);
  if (dm) {
    const day = parseInt(dm[1]);
    const month = parseInt(dm[2]) - 1;
    const year = dm[3] ? parseInt(dm[3]) : now.getFullYear();
    return new Date(year, month, day).toISOString();
  }
  return now.toISOString();
}

function normalizeText(text: string): string {
  return text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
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