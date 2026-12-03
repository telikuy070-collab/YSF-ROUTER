import { withCors, json, error } from "../_shared/http.ts";
import { getSupabaseClient } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  return withCors(req, async () => {
    const supabase = getSupabaseClient();

    // Only authenticated user (the mediator) can call this
    const authHeader = req.headers.get("authorization");
    if (!authHeader) return error("Unauthorized", 401);

    const { data: { user } } = await supabase.auth.getUser(authHeader.replace("Bearer ", ""));
    if (!user) return error("Invalid token", 401);

    const { listing_id } = await req.json();
    if (!listing_id) return error("listing_id required", 400);

    // Rate limit: max 10 reveals per minute per user
    const minuteAgo = new Date(Date.now() - 60000).toISOString();
    const { count } = await supabase
      .from("ysf.fetch_log")
      .select("*", { count: "exact", head: true })
      .eq("source", "reveal_contact")
      .gte("created_at", minuteAgo)
      .eq("url", user.id);

    if (count && count >= 10) {
      return error("Rate limit: max 10 reveals/minute", 429);
    }

    const { data: contacts, error: cErr } = await supabase
      .from("ysf.contacts")
      .select("kind, value, verified")
      .eq("listing_id", listing_id);

    if (cErr) return error(cErr.message, 500);

    await supabase.from("ysf.fetch_log").insert({
      source: "reveal_contact",
      url: user.id,
      level: "info",
      message: `Revealed ${contacts?.length || 0} contacts for ${listing_id}`,
    });

    return json({ contacts: contacts || [] });
  });
});