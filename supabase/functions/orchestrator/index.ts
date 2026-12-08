import { withCors, json, error } from "../_shared/http.ts";
import { getSupabaseClient } from "../_shared/supabase.ts";

const MAX_CONCURRENT = 3;
const BATCH_SIZE = 20;

Deno.serve(async (req) => {
  return withCors(req, async () => {
    const supabase = getSupabaseClient();
    const authHeader = req.headers.get("authorization");
    if (authHeader !== `Bearer ${Deno.env.get("CRON_SECRET")}`) {
      return error("Unauthorized", 401);
    }

    // 1. Refill token buckets for all enabled sources
    await refillTokenBuckets(supabase);

    // 2. Get enabled sources that need running
    const { data: sources, error: sourcesErr } = await supabase
      .from("sources")
      .select("key, name, kind, config, token_bucket, last_call")
      .eq("enabled", true)
      .in("status", ["active", "paused"]);

    if (sourcesErr) return error(sourcesErr.message, 500);
    if (!sources || sources.length === 0) return json({ processed: 0, reason: "no_enabled_sources" });

    let totalProcessed = 0;

    for (const source of sources) {
      if (source.kind === "telegram" || source.config?.local === true) continue;
      // Check rate limit
      const state = await getSourceState(supabase, source.key);
      if (state && (state.token_bucket ?? 0) < 1) continue;

      // Acquire token
      await updateSourceState(supabase, source.key, {
        token_bucket: (state?.token_bucket ?? 1) - 1,
        last_call: new Date().toISOString(),
      });

      // Dispatch to source-specific worker
      try {
        await dispatchWorker(supabase, source);
        totalProcessed++;
      } catch (e) {
        await logError(supabase, source.key, e.message);
        await updateSource(supabase, source.key, { status: "error", last_error: e.message });
      }
    }

    return json({ processed: totalProcessed });
  });
});

async function refillTokenBuckets(supabase: ReturnType<typeof getSupabaseClient>) {
  const { data } = await supabase.from("sources").select("key, token_bucket, last_call");
  if (!data) return;
  const now = Date.now();
  for (const s of data) {
    const elapsed = now - new Date(s.last_call).getTime();
    const refill = elapsed / 60000; // 1 token per minute
    const newBucket = Math.min(10, (s.token_bucket ?? 0) + refill);
    await supabase
      .from("sources")
      .update({ token_bucket: newBucket })
      .eq("key", s.key);
  }
}

async function getSourceState(supabase: ReturnType<typeof getSupabaseClient>, source: string) {
  const { data } = await supabase
    .from("sources")
    .select("token_bucket, last_call")
    .eq("key", source)
    .maybeSingle();
  return data;
}

async function updateSourceState(
  supabase: ReturnType<typeof getSupabaseClient>,
  source: string,
  updates: Record<string, unknown>
) {
  await supabase
    .from("sources")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("key", source);
}

async function updateSource(supabase: ReturnType<typeof getSupabaseClient>, key: string, updates: Record<string, unknown>) {
  await supabase
    .from("sources")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("key", key);
}

async function dispatchWorker(
  supabase: ReturnType<typeof getSupabaseClient>,
  source: { key: string; kind: string; config: Record<string, unknown> }
) {
  const fnName = `fetch_${source.key}`;
  const { error } = await supabase.functions.invoke(fnName, {
    body: { source_key: source.key, config: source.config },
    headers: { Authorization: `Bearer ${Deno.env.get("CRON_SECRET")}` },
  });
  if (error) throw new Error(error.message);

  await updateSource(supabase, source.key, {
    status: "active",
    last_run_at: new Date().toISOString(),
    last_error: null,
  });
}

async function logError(
  supabase: ReturnType<typeof getSupabaseClient>,
  source: string,
  message: string
) {
  await supabase.from("fetch_log").insert({ source, level: "error", message });
}