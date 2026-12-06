import { withCors, json, error } from "../_shared/http.ts";
import { getSupabaseClient } from "../_shared/supabase.ts";

const MAX_CONCURRENT = 3;
const BATCH_SIZE = 20;

// Allowlist: source -> function name
const WORKER_MAP: Record<string, string> = {
  lalafo: "fetch_lalafo",
  olx: "fetch_olx",
};

Deno.serve(async (req) => {
  return withCors(req, async () => {
    const supabase = getSupabaseClient();
    const authHeader = req.headers.get("authorization");
    if (authHeader !== `Bearer ${Deno.env.get("CRON_SECRET")}`) {
      return error("Unauthorized", 401);
    }

    // 1. Refill token buckets for all sources
    await refillTokenBuckets(supabase);

    // 2. Atomically claim pending tasks using FOR UPDATE SKIP LOCKED
    const { data: tasks, error: fetchErr } = await supabase.rpc("claim_fetch_tasks", {
      p_batch_size: BATCH_SIZE,
      p_max_concurrent: MAX_CONCURRENT,
    });

    if (fetchErr) return error(fetchErr.message, 500);
    if (!tasks || tasks.length === 0) return json({ processed: 0 });

    let processed = 0;
    for (const task of tasks) {
      // Check rate limit
      const { data: state } = await supabase
        .from("source_state")
        .select("token_bucket, last_call")
        .eq("source", task.source)
        .single();

      if (state && state.token_bucket < 1) continue;

      // Acquire token
      await supabase
        .from("source_state")
        .upsert({
          source: task.source,
          token_bucket: (state?.token_bucket ?? 1) - 1,
          last_call: new Date().toISOString(),
        });

      // Dispatch to worker
      try {
        await dispatchWorker(supabase, task);
        // Mark done via RPC to avoid race conditions
        await supabase.rpc("complete_fetch_task", { p_task_id: task.id });
        processed++;
      } catch (e) {
        // Backoff based on attempts
        const nextRun = new Date(Date.now() + Math.pow(2, task.attempts + 1) * 60000);
        await supabase.rpc("fail_fetch_task", {
          p_task_id: task.id,
          p_next_run: nextRun.toISOString(),
          p_error: e.message,
        });
        await logError(supabase, task.source, task.url, e.message);
      }
    }

    return json({ processed });
  });
});

async function refillTokenBuckets(supabase: ReturnType<typeof getSupabaseClient>) {
  const { data } = await supabase.from("source_state").select("*");
  if (!data) return;
  const now = Date.now();
  for (const s of data) {
    const elapsed = now - new Date(s.last_call).getTime();
    const refill = elapsed / 60000; // 1 token per minute
    const newBucket = Math.min(10, (s.token_bucket ?? 0) + refill);
    await supabase
      .from("source_state")
      .update({ token_bucket: newBucket })
      .eq("source", s.source);
  }
}

async function dispatchWorker(
  supabase: ReturnType<typeof getSupabaseClient>,
  task: { id: string; source: string; url: string; attempts: number }
) {
  const fnName = WORKER_MAP[task.source];
  if (!fnName) {
    throw new Error(`No worker for source: ${task.source}`);
  }

  const { error } = await supabase.functions.invoke(fnName, {
    body: { url: task.url },
    headers: { Authorization: `Bearer ${Deno.env.get("CRON_SECRET")}` },
  });
  if (error) throw new Error(error.message);
}

async function logError(
  supabase: ReturnType<typeof getSupabaseClient>,
  source: string,
  url: string | undefined,
  message: string
) {
  await supabase.from("fetch_log").insert({ source, url, level: "error", message });
}