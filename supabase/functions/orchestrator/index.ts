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
      .select("key, name, kind, config, token_bucket, last_call, last_run_at")
      .eq("enabled", true)
      .in("status", ["active", "paused"]);

    if (sourcesErr) return error(sourcesErr.message, 500);
    if (!sources || sources.length === 0) return json({ processed: 0, reason: "no_enabled_sources" });

    let totalProcessed = 0;

    for (const source of sources) {
      if (source.kind === "telegram" || source.config?.local === true) continue;
      // Skip sources that ran within their configured minimum interval.
      const minIntervalMinutes = Number(source.config?.min_interval_minutes);
      if (Number.isFinite(minIntervalMinutes) && minIntervalMinutes > 0 && source.last_run_at) {
        const elapsedMs = Date.now() - new Date(source.last_run_at).getTime();
        if (Number.isFinite(elapsedMs) && elapsedMs < minIntervalMinutes * 60000) continue;
      }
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
        const result = await dispatchWorker(supabase, source);
        if (!result.skipped) totalProcessed++;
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
): Promise<{ skipped: string | null }> {
  const fnName = `fetch_${source.key}`;
  const { data, error } = await supabase.functions.invoke(fnName, {
    body: { source_key: source.key, config: source.config },
    headers: { Authorization: `Bearer ${Deno.env.get("CRON_SECRET")}` },
  });
  if (error) throw new Error(error.message);

  const skippedRaw = data && typeof data === "object"
    ? (data as { skipped?: unknown }).skipped
    : undefined;
  if (skippedRaw) {
    const reasonFromData = data && typeof data === "object"
      ? (data as { reason?: unknown }).reason
      : undefined;
    const reason = typeof skippedRaw === "string" && skippedRaw.trim()
      ? skippedRaw
      : typeof reasonFromData === "string" && reasonFromData.trim()
        ? reasonFromData
        : "skipped";
    await updateSource(supabase, source.key, {
      status: "paused",
      last_error: reason,
    });
    return { skipped: reason };
  }

  await updateSource(supabase, source.key, {
    status: "active",
    last_run_at: new Date().toISOString(),
    last_error: null,
  });
  return { skipped: null };
}

async function logError(
  supabase: ReturnType<typeof getSupabaseClient>,
  source: string,
  message: string
) {
  await supabase.from("fetch_log").insert({ source, level: "error", message });
}