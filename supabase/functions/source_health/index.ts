import { withCors, json, error } from "../_shared/http.ts";
import { getSupabaseClient } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  return withCors(req, async () => {
    const supabase = getSupabaseClient();
    const authHeader = req.headers.get("authorization");
    if (authHeader !== `Bearer ${Deno.env.get("CRON_SECRET")}`) {
      return error("Unauthorized", 401);
    }

    const { data: sources, error: sourcesError } = await supabase
      .from("sources")
      .select("key, name, kind, enabled, status, last_run_at, last_error, config")
      .order("key");
    if (sourcesError) return error(sourcesError.message, 500);

    // Get recent crawl runs for each source (last 5)
    const { data: runs } = await supabase
      .from("crawl_runs")
      .select("source_key, id, status, fetched, inserted, duplicates, errors, finished_at, meta")
      .order("started_at", { ascending: false })
      .limit(50);

    const runsBySource = new Map<string, typeof runs>();
    for (const run of runs || []) {
      const key = run.source_key;
      if (!runsBySource.has(key)) runsBySource.set(key, []);
      runsBySource.get(key)!.push(run);
    }

    const health = (sources || []).map((s) => ({
      key: s.key,
      name: s.name,
      kind: s.kind,
      enabled: s.enabled,
      status: s.status,
      last_run_at: s.last_run_at,
      last_error: s.last_error,
      recent_runs: runsBySource.get(s.key) || [],
    }));

    return json({ sources: health, checked_at: new Date().toISOString() });
  });
});