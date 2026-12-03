import { withCors, json, error } from "../_shared/http.ts";
import { getSupabaseClient } from "../_shared/supabase.ts";
import { sha256, normalizeText, extractKyrgyzPhone, extractTelegram, extractEmail, extractWhatsApp } from "../_shared/utils.ts";

const LALAFO_FEED = "https://lalafo.kg/api/search/v3/feed";

Deno.serve(async (req) => {
  return withCors(req, async () => {
    const supabase = getSupabaseClient();
    const { url } = await req.json().catch(() => ({ url: LALAFO_FEED }));
    const fetchUrl = url || LALAFO_FEED;

    await supabase.from("ysf.fetch_log").insert({
      source: "lalafo",
      url: fetchUrl,
      level: "info",
      message: "Starting fetch",
    });

    try {
      const res = await fetch(fetchUrl, {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; YSFBot/1.0)",
          "Accept": "application/json",
        },
      });

      await supabase.from("ysf.fetch_log").insert({
        source: "lalafo",
        url: fetchUrl,
        level: "info",
        message: `HTTP ${res.status}`,
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const data = await res.json();
      const items = data.items || data.data || [];

      await supabase.from("ysf.fetch_log").insert({
        source: "lalafo",
        url: fetchUrl,
        level: "info",
        message: `Items: ${items.length}`,
      });

      for (const item of items) {
        await upsertListing(supabase, item);
      }

      if (data.next_page_url) {
        await supabase.from("ysf.fetch_queue").upsert(
          { source: "lalafo", url: data.next_page_url, status: "pending", priority: 5 },
          { onConflict: "source,url", ignoreDuplicates: true }
        );
      }

      return json({ processed: items.length });
    } catch (e) {
      await supabase.from("ysf.fetch_log").insert({
        source: "lalafo",
        url: fetchUrl,
        level: "error",
        message: e.message,
      });
      return error(e.message, 500);
    }
  });
});

async function upsertListing(supabase: ReturnType<typeof getSupabaseClient>, item: Record<string, unknown>) {
  const url = String(item.url || item.share_url || item.web_url || "");
  if (!url) return;

  const rawText = normalizeText(
    `${item.title || ""} ${item.description || ""} ${item.category_name || ""} ${item.city || ""} ${item.region || ""}`
  );
  const contentHash = await sha256(rawText + (item.type || "demand"));
  const type = item.type === "offer" || item.is_offer === true ? "supply" : "demand";

  const phones = extractKyrgyzPhone(rawText);
  const telegrams = extractTelegram(rawText);
  const emails = extractEmail(rawText);
  const whatsapps = extractWhatsApp(rawText);

  const regionName = String(item.region || item.city || "");
  const cityName = String(item.city || "");
  const districtName = String(item.district || "");

  const { data: listing, error } = await supabase
    .from("ysf.listings")
    .upsert(
      {
        type,
        source: "lalafo",
        url,
        content_hash: contentHash,
        raw_text: rawText,
        region_id: null,
        city: cityName,
        district: districtName,
        is_nearby: !!item.is_nearby,
        is_remote: !!item.is_remote,
        published_at: item.created_at ? new Date(item.created_at).toISOString() : null,
        time_source: item.created_at ? "parsed" : "imported",
        raw: item,
      },
      { onConflict: "url" }
    )
    .select("id")
    .single();

  if (error) throw error;

  if (listing?.id) {
    const contacts = [
      ...phones.map((v) => ({ listing_id: listing.id, kind: "phone", value: v })),
      ...telegrams.map((v) => ({ listing_id: listing.id, kind: "telegram", value: v })),
      ...emails.map((v) => ({ listing_id: listing.id, kind: "email", value: v })),
      ...whatsapps.map((v) => ({ listing_id: listing.id, kind: "whatsapp", value: v })),
    ];
    if (contacts.length) {
      await supabase.from("ysf.contacts").upsert(contacts, {
        onConflict: "listing_id, kind, value",
        ignoreDuplicates: true,
      });
    }
  }
}