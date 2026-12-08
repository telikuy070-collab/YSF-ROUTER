import { withCors, json, error } from "../_shared/http.ts";
import { getSupabaseClient } from "../_shared/supabase.ts";
import { sha256 } from "../_shared/utils.ts";

const HABR_BASE = "https://freelance.habr.com";
const HABR_TASKS = `${HABR_BASE}/tasks`;

interface HabrTask {
  id: number;
  title: string;
  description: string;
  url: string;
  price: number;
  currency: string;
  category: string;
  tags: string[];
  created_at: string;
  responses_count: number;
  views_count: number;
  is_remote: boolean;
  customer: { login: string; rating: number };
}

async function fetchHabrTasks(page = 1): Promise<{ items: HabrTask[]; hasMore: boolean }> {
  const url = `${HABR_TASKS}?page=${page}&remote=1`;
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
    throw new Error(`Habr Freelance HTTP ${res.status}`);
  }

  const html = await res.text();
  const items: HabrTask[] = [];

  // Habr uses task class for task cards
  const taskRegex = /<article[^>]*class="[^"]*task[^"]*"[^>]*data-id="(\d+)"[^>]*>([\s\S]*?)<\/article>/gi;
  let match;
  while ((match = taskRegex.exec(html)) !== null) {
    const id = parseInt(match[1]);
    const article = match[2];

    const titleMatch = article.match(/<h2[^>]*><a[^>]*>([^<]+)<\/a>/i);
    const title = titleMatch ? titleMatch[1].trim() : "";

    const urlMatch = article.match(/<h2[^>]*><a[^>]*href="([^"]+)"/i);
    const url = urlMatch ? `${HABR_BASE}${urlMatch[1]}` : "";

    const descMatch = article.match(/<div[^>]*class="[^"]*task__description[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
    const description = descMatch ? descMatch[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : "";

    const priceMatch = article.match(/<span[^>]*class="[^"]*task__price[^"]*"[^>]*>([\s\S]*?)<\/span>/i);
    const priceText = priceMatch ? priceMatch[1] : "";
    const price = parseInt(priceText.replace(/\D/g, "")) || 0;

    const dateMatch = article.match(/<time[^>]*datetime="([^"]+)"/i);
    const created_at = dateMatch ? dateMatch[1] : new Date().toISOString();

    const tagsMatches = article.matchAll(/<a[^>]*class="[^"]*tags__item[^"]*"[^>]*>([^<]+)<\/a>/gi);
    const tags = [...tagsMatches].map(m => m[1].trim());

    const categoryMatch = article.match(/<a[^>]*class="[^"]*task__category[^"]*"[^>]*>([^<]+)<\/a>/i);
    const category = categoryMatch ? categoryMatch[1].trim() : "";

    if (id && title) {
      items.push({
        id,
        title,
        description,
        url,
        price,
        currency: "RUB",
        category,
        tags,
        created_at,
        responses_count: 0,
        views_count: 0,
        is_remote: true,
        customer: { login: "", rating: 0 },
      });
    }
  }

  const hasMore = html.includes('class="pagination') && html.includes(`page=${page + 1}`);

  return { items, hasMore };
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
    const sourceKey = body.source_key || "habr_freelance";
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
          result = await fetchHabrTasks(page);
        } catch (e) {
          errors++;
          await supabase.from("fetch_log").insert({ source: sourceKey, level: "error", message: `Page ${page}: ${e instanceof Error ? e.message : String(e)}` });
          if ((e as Error).message.includes("429")) break;
          continue;
        }

        if (result.items.length === 0) break;
        fetched += result.items.length;

        for (const task of result.items) {
          const sourceId = String(task.id);
          const rawText = normalizeText(`${task.title} ${task.description}`);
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
              url: task.url,
              payload: task,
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