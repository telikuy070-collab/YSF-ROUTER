import { withCors, json, error } from "../_shared/http.ts";
import { getSupabaseClient } from "../_shared/supabase.ts";

const ALLOWED_EMAILS = (Deno.env.get("ALLOWED_EMAILS") || "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);

Deno.serve(async (req) => {
  return withCors(req, async () => {
    const supabase = getSupabaseClient();

    const authHeader = req.headers.get("authorization");
    if (!authHeader) return error("Unauthorized", 401);

    const { data: { user } } = await supabase.auth.getUser(authHeader.replace("Bearer ", ""));
    if (!user) return error("Invalid token", 401);

    // Allowlist check
    if (ALLOWED_EMAILS.length > 0 && !ALLOWED_EMAILS.includes(user.email?.toLowerCase() || "")) {
      return error("Access denied: email not in allowlist", 403);
    }

    const { listing_id } = await req.json();
    if (!listing_id) return error("listing_id required", 400);

    const { data: listing } = await supabase
      .from("listings")
      .select("id")
      .eq("id", listing_id)
      .eq("status", "active")
      .maybeSingle();
    if (!listing) return error("Listing not found", 404);

    // Rate limit using RPC
    const { data: allowed, error: rlErr } = await supabase.rpc("check_reveal_rate_limit", {
      p_user_id: user.id,
    });
    if (rlErr) return error(rlErr.message, 500);
    if (!allowed) {
      return error("Rate limit: max 10 reveals/minute", 429);
    }

    const { data: contacts, error: cErr } = await supabase
      .from("contacts")
      .select("kind, value, verified")
      .eq("listing_id", listing_id);

    if (cErr) return error(cErr.message, 500);

    // Log reveal using RPC
    await supabase.rpc("log_reveal_contact", {
      p_user_id: user.id,
      p_listing_id: listing_id,
      p_count: contacts?.length || 0,
    });

    return json({ contacts: contacts || [] });
  });
});