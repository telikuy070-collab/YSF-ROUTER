import { withCors, json, error } from "../_shared/http.ts";
import { getSupabaseClient } from "../_shared/supabase.ts";
import { sha256, normalizeText, extractKyrgyzPhone, extractTelegram, extractEmail, extractWhatsApp } from "../_shared/utils.ts";

Deno.serve(async (req) => {
  return withCors(req, async () => {
    const supabase = getSupabaseClient();
    const { url } = await req.json();

    if (!url) return error("url required", 400);

    // OLX requires internal JSON API or headless.
    // Placeholder: log and schedule retry with backoff.
    await supabase.from("ysf.fetch_log").insert({
      source: "olx",
      url,
      level: "warn",
      message: "OLX worker not implemented; needs internal API or headless worker",
    });

    return json({ status: "not_implemented", url });
  });
});