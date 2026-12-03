import { withCors, json, error } from "../_shared/http.ts";
import { getSupabaseClient } from "../_shared/supabase.ts";
import { sha256, normalizeText } from "../_shared/utils.ts";

const MAX_CONCURRENT = 3;
const BATCH_SIZE = 20;

Deno.serve(async (req) => {
  return withCors(req, async () => {
    const supabase = getSupabaseClient();
    const authHeader = req.headers.get("authorization");
    if (authHeader !== `Bearer ${Deno.env.get("CRON_SECRET")}`) {
      return error("Unauthorized", 401);
    }

    // 1. Refill token buckets for all sources
    await refillTokenBuckets(supabase);

    // 2. Pick pending tasks
    const { data: tasks, error: fetchErr } = await supabase
      .from("ysf.fetch_queue")
      .select("*")
      .eq("status", "pending")
      .lte("next_run_at", new Date().toISOString())
      .order("priority", { ascending: false })
      .order("next_run_at", { ascending: true })
      .limit(BATCH_SIZE);

    if (fetchErr) return error(fetchErr.message, 500);
    if (!tasks || tasks.length === 0) return json({ processed: 0 });

    let processed = 0;
    for (const task of tasks) {
      if (processed >= MAX_CONCURRENT) break;

      // Check rate limit
      const { data: state } = await supabase
        .from("ysf.source_state")
        .select("token_bucket, last_call")
        .eq("source", task.source)
        .single();

      if (state && state.token_bucket < 1) continue;

      // Acquire token
      await supabase
        .from("ysf.source_state")
        .upsert({
          source: task.source,
          token_bucket: (state?.token_bucket ?? 1) - 1,
          last_call: new Date().toISOString(),
        });

      // Mark running
      await supabase
        .from("ysf.fetch_queue")
        .update({ status: "running", attempts: task.attempts + 1 })
        .eq("id", task.id);

      // Dispatch to worker
      try {
        await dispatchWorker(supabase, task);
        await supabase
          .from("ysf.fetch_queue")
          .update({ status: "done", next_run_at: new Date().toISOString() })
          .eq("id", task.id);
        processed++;
      } catch (e) {
        const nextRun = new Date(Date.now() + Math.pow(2, task.attempts + 1) * 60000);
        await supabase
          .from("ysf.fetch_queue")
          .update({
            status: task.attempts >= 4 ? "dead" : "pending",
            next_run_at: nextRun.toISOString(),
          })
          .eq("id", task.id);
        await logError(supabase, task.source, task.url, e.message);
      }
    }

    return json({ processed });
  });
});

async function refillTokenBuckets(supabase: ReturnType<typeof getSupabaseClient>) {
  const { data } = await supabase.from("ysf.source_state").select("*");
  if (!data) return;
  const now = Date.now();
  for (const s of data) {
    const elapsed = now - new Date(s.last_call).getTime();
    const refill = elapsed / 60000; // 1 token per minute
    const newBucket = Math.min(10, (s.token_bucket ?? 0) + refill);
    await supabase
      .from("ysf.source_state")
      .update({ token_bucket: newBucket })
      .eq("source", s.source);
  }
}

async function dispatchWorker(
  supabase: ReturnType<typeof getSupabaseClient>,
  task: { source: string; url: string }
) {
  const fn = `fetch_${task.source}`;
  const { error } = await supabase.functions.invoke(fn, {
    body: { url: task.url },
  });
  if (error) throw new Error(error.message);
}

async function logError(
  supabase: ReturnType<typeof getSupabaseClient>,
  source: string,
  url: string | undefined,
  message: string
) {
  await supabase.from("ysf.fetch_log").insert({ source, url, level: "error", message });
}