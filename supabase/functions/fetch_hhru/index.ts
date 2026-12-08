import { withCors, json, error } from "../_shared/http.ts";
import { getSupabaseClient } from "../_shared/supabase.ts";
import { sha256 } from "../_shared/utils.ts";

const HH_API_BASE = "https://api.hh.ru";
const HH_VACANCIES = `${HH_API_BASE}/vacancies`;

interface HhVacancy {
  id: string;
  name: string;
  description: string;
  alternate_url: string;
  salary: { from: number | null; to: number | null; currency: string } | null;
  area: { name: string; id: string };
  professional_roles: Array<{ name: string; id: string }>;
  skills: Array<{ name: string }>;
  published_at: string;
  type: { id: string; name: string };
  experience: { id: string; name: string };
  employment: { id: string; name: string };
  schedule: { id: string; name: string };
  employer: { name: string; id: string; alternate_url: string };
}

async function fetchHhVacancies(page = 0, perPage = 50): Promise<{ items: HhVacancy[]; hasMore: boolean }> {
  // Filter for IT/remote/digital roles
  const params = new URLSearchParams({
    page: String(page),
    per_page: String(perPage),
    professional_role: "96", // IT, Internet, Telecom
    schedule: "remote",
    only_with_salary: "true",
    order_by: "publication_time",
    search_field: "name",
    text: "разработка OR бот OR AI OR CRM OR дизайн OR маркетинг OR SEO OR контент OR аналитика OR DevOps OR поддержка",
  });

  const url = `${HH_VACANCIES}?${params.toString()}`;
  const res = await fetch(url, {
    headers: {
      "User-Agent": "YSF-Router/1.0 (https://github.com/telikuy070-collab/YSF-ROUTER)",
      "Accept": "application/json",
    },
    signal: AbortSignal.timeout(30000),
  });

  if (!res.ok) {
    if (res.status === 429) throw new Error("Rate limited (429)");
    throw new Error(`hh.ru API HTTP ${res.status}`);
  }

  const data = await res.json();
  const items: HhVacancy[] = (data.items || []).map((item: any) => ({
    id: item.id,
    name: item.name,
    description: item.description || "",
    alternate_url: item.alternate_url,
    salary: item.salary,
    area: item.area,
    professional_roles: item.professional_roles || [],
    skills: item.key_skills || [],
    published_at: item.published_at,
    type: item.type,
    experience: item.experience,
    employment: item.employment,
    schedule: item.schedule,
    employer: item.employer,
  }));

  const hasMore = (page + 1) < (data.pages || 0);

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
    const sourceKey = body.source_key || "hhru";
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
      for (let page = 0; page < maxPages; page++) {
        let result;
        try {
          result = await fetchHhVacancies(page);
        } catch (e) {
          errors++;
          await supabase.from("fetch_log").insert({ source: sourceKey, level: "error", message: `Page ${page}: ${e instanceof Error ? e.message : String(e)}` });
          if ((e as Error).message.includes("429")) break;
          continue;
        }

        if (result.items.length === 0) break;
        fetched += result.items.length;

        for (const vacancy of result.items) {
          const sourceId = vacancy.id;
          const rawText = normalizeText(`${vacancy.name} ${vacancy.description}`);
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
              url: vacancy.alternate_url,
              payload: vacancy,
              content_hash: contentHash,
              fetched_at: new Date().toISOString(),
            })
            .select("id")
            .single();

          inserted++;
        }

        if (!result.hasMore) break;
        await new Promise(r => setTimeout(r, 500)); // hh.ru has generous rate limits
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