import { withCors, json, error } from "../_shared/http.ts";
import { getSupabaseClient } from "../_shared/supabase.ts";
import { sha256 } from "../_shared/utils.ts";

const FLH_BASE = "https://freelancehunt.com";
const FLH_PROJECTS = `${FLH_BASE}/project`;

interface FreelancehuntProject {
  id: string;
  title: string;
  description: string;
  url: string;
  price: string;
  currency: string;
  category: string;
  skills: string[];
  published_at: string;
  is_remote: boolean;
  responses_count: number;
}

async function fetchFreelancehuntProjects(page = 1): Promise<{ items: FreelancehuntProject[]; hasMore: boolean }> {
  const url = `${FLH_PROJECTS}/?page=${page}&remote=1`;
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
    throw new Error(`Freelancehunt HTTP ${res.status}`);
  }

  const html = await res.text();
  const items: FreelancehuntProject[] = [];

  // Freelancehunt uses project-item class
  const projectRegex = /<div[^>]*class="[^"]*project-item[^"]*"[^>]*data-id="([^"]+)"[^>]*>([\s\S]*?)<\/div>\s*(?=<div[^>]*class="[^"]*project-item|$)/gi;
  let match;
  while ((match = projectRegex.exec(html)) !== null) {
    const id = match[1];
    const article = match[2];

    const titleMatch = article.match(/<h3[^>]*><a[^>]*>([^<]+)<\/a>/i);
    const title = titleMatch ? titleMatch[1].trim() : "";

    const urlMatch = article.match(/<h3[^>]*><a[^>]*href="([^"]+)"/i);
    const url = urlMatch ? `${FLH_BASE}${urlMatch[1]}` : "";

    const descMatch = article.match(/<div[^>]*class="[^"]*description[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
    const description = descMatch ? descMatch[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "";

    const priceMatch = article.match(/<div[^>]*class="[^"]*price[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
    const price = priceMatch ? priceMatch[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "";

    const dateMatch = article.match(/<span[^>]*class="[^"]*date[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
    const publishedText = dateMatch ? dateMatch[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "";
    const published_at = parseFreelancehuntDate(publishedText);

    const skillsMatches = article.matchAll(/<a[^>]*class="[^"]*skill[^"]*"[^>]*>([^<]+)<\/a>/gi);
    const skills = [...skillsMatches].map(m => m[1].trim());

    const categoryMatch = article.match(/<a[^>]*class="[^"]*category[^"]*"[^>]*>([^<]+)<\/a>/i);
    const category = categoryMatch ? categoryMatch[1].trim() : "";

    if (id && title) {
      items.push({
        id,
        title,
        description,
        url,
        price,
        currency: "USD",
        category,
        skills,
        published_at,
        is_remote: true,
        responses_count: 0,
      });
    }
  }

  const hasMore = html.includes('class="pagination') && html.includes(`page=${page + 1}`);

  return { items, hasMore };
}

function parseFreelancehuntDate(text: string): string {
  const now = new Date();
  const lower = text.toLowerCase();
  if (lower.includes("today") || lower.includes("сегодня")) return now.toISOString();
  if (lower.includes("yesterday") || lower.includes("вчера")) return new Date(now.getTime() - 86400000).toISOString();
  if (lower.includes("min") || lower.includes("мин")) return now.toISOString();
  if (lower.includes("hour") || lower.includes("час")) return now.toISOString();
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
    const sourceKey = body.source_key || "freelancehunt";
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
          result = await fetchFreelancehuntProjects(page);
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