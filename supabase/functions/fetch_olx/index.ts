import { withCors, error } from "../_shared/http.ts";
import { getSupabaseClient } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  return withCors(req, async () => {
    const authHeader = req.headers.get("authorization");
    if (authHeader !== `Bearer ${Deno.env.get("CRON_SECRET")}`) {
      return error("Unauthorized", 401);
    }

    const supabase = getSupabaseClient();
    const { url } = await req.json();

    if (!url) return error("url required", 400);

    // Validate URL against allowlist
    try {
      const parsedUrl = new URL(url);
      const host = parsedUrl.hostname.toLowerCase();
      if (!["olx.kg", "www.olx.kg"].some((d) => host === d || host.endsWith(`.${d}`))) {
        return error("URL not in allowlist", 400);
      }
    } catch {
      return error("Invalid URL", 400);
    }

    await supabase.from("fetch_log").insert({
      source: "olx",
      url,
      level: "warn",
      message: "OLX worker not implemented; needs internal API or headless worker",
    });

    // Return 501 - do NOT mark task as done, let orchestrator handle retry/backoff
    return error("OLX fetch not implemented", 501);
  });
});