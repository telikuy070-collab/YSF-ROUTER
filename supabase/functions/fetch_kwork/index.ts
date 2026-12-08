import { withCors, json, error } from "../_shared/http.ts";
import { getSupabaseClient } from "../_shared/supabase.ts";
import { sha256 } from "../_shared/utils.ts";

const KWORK_BASE = "https://kwork.ru";
const KWORK_PROJECTS = `${KWORK_BASE}/projects`;

interface KworkProject {
  id: number;
  title: string;
  description: string;
  url: string;
  price: number;
  currency: string;
  category: string;
  subcategory: string;
  created_at: string;
  user: { login: string; rating: number };
  tags: string[];
  is_remote: boolean;
  deadline_days: number;
}

async function fetchKworkProjects(page = 1): Promise<{ items: KworkProject[]; hasMore: boolean }> {
  const url = `${KWORK_PROJECTS}?page=${page}&limit=50`;
  const res = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; YSF-Router/1.0; +https://github.com/telikuy070-collab/YSF-ROUTER)",
      "Accept": "application/json, text/html",
      "Accept-Language": "ru-RU,ru;q=0.9",
    },
    signal: AbortSignal.timeout(30000),
  });

  if (!res.ok) {
    if (res.status === 429) throw new Error("Rate limited (429)");
    throw new Error(`Kwork HTTP ${res.status}`);
  }

  const html = await res.text();
  
  // Kwork returns HTML, need to parse. Look for JSON data in script tags or parse HTML
  // For now, try to find the data in window.__INITIAL_STATE__ or similar
  const jsonMatch = html.match(/window\.__INITIAL_STATE__\s*=\s*({.*?});/s);
  if (jsonMatch) {
    try {
      const data = JSON.parse(jsonMatch[1]);
      const projects = data.projects?.items || data.projects || [];
      return { items: projects, hasMore: projects.length >= 50 };
    } catch {
      // Fall through to HTML parsing
    }
  }

  // Basic HTML parsing fallback
  const items: KworkProject[] = [];
  const projectRegex = /<article[^>]*class="[^"]*project[^"]*"[^>]*data-id="(\d+)"[^>]*>([\s\S]*?)<\/article>/gi;
  let match;
  while ((match = projectRegex.exec(html)) !== null) {
    const id = parseInt(match[1]);
    const article = match[2];
    
    const titleMatch = article.match(/<h3[^>]*><a[^>]*>([^<]+)<\/a>/i);
    const title = titleMatch ? titleMatch[1].trim() : "";
    
    const urlMatch = article.match(/<h3[^>]*><a[^>]*href="([^"]+)"/i);
    const url = urlMatch ? `${KWORK_BASE}${urlMatch[1]}` : "";
    
    const descMatch = article.match(/<div[^>]*class="[^"]*description[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
    const description = descMatch ? descMatch[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "";
    
    const priceMatch = article.match(/<span[^>]*class="[^"]*price[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
    const priceText = priceMatch ? priceMatch[1] : "";
    const priceNum = parseInt(priceText.replace(/\D/g, "")) || 0;
    
    const dateMatch = article.match(/<time[^>]*datetime="([^"]+)"/i);
    const created_at = dateMatch ? dateMatch[1] : new Date().toISOString();

    if (id && title) {
      items.push({
        id,
        title,
        description,
        url,
        price: priceNum,
        currency: "RUB",
        category: "",
        subcategory: "",
        created_at,
        user: { login: "", rating: 0 },
        tags: [],
        is_remote: true,
        deadline_days: 0,
      });
    }
  }

  return { items, hasMore: items.length >= 50 };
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
    const sourceKey = body.source_key || "kwork";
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
          result = await fetchKworkProjects(page);
        } catch (e) {
          errors++;
          await supabase.from("fetch_log").insert({ source: sourceKey, level: "error", message: `Page ${page}: ${e instanceof Error ? e.message : String(e)}` });
          if ((e as Error).message.includes("429")) break;
          continue;
        }

        if (result.items.length === 0) break;
        fetched += result.items.length;

        for (const project of result.items) {
          const sourceId = String(project.id);
          const rawText = normalizeText(`${project.title} ${project.description}`);
          const contentHash = await sha256(rawText + sourceKey);

          // Check duplicate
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
        await new Promise(r => setTimeout(r, 1000)); // Rate limit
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