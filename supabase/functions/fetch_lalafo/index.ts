import { withCors, json, error } from "../_shared/http.ts";
import { getSupabaseClient } from "../_shared/supabase.ts";
import { sha256, normalizeText, extractKyrgyzPhone, extractTelegram, extractEmail, extractWhatsApp } from "../_shared/utils.ts";

const LALAFO_FEED = "https://lalafo.kg/api/search/v3/feed?expand=url&per-page=50&page=1";
const ALLOWED_DOMAINS = ["lalafo.kg"];
const MAX_RESPONSE_SIZE = 10 * 1024 * 1024; // 10 MB
const FETCH_TIMEOUT = 30000; // 30 seconds

Deno.serve(async (req) => {
  return withCors(req, async () => {
    const authHeader = req.headers.get("authorization");
    if (authHeader !== `Bearer ${Deno.env.get("CRON_SECRET")}`) {
      return error("Unauthorized", 401);
    }

    const supabase = getSupabaseClient();
    const { url } = await req.json().catch(() => ({ url: LALAFO_FEED }));
    let fetchUrl = url || LALAFO_FEED;

    // Validate URL against allowlist and force the required feed params.
    try {
      const parsedUrl = new URL(fetchUrl);
      const allowed = ALLOWED_DOMAINS.some((d) => parsedUrl.hostname === d || parsedUrl.hostname.endsWith("." + d));
      if (!allowed) {
        return error("URL not in allowlist", 400);
      }
      if (!parsedUrl.searchParams.has("expand")) parsedUrl.searchParams.set("expand", "url");
      if (!parsedUrl.searchParams.has("per-page")) parsedUrl.searchParams.set("per-page", "50");
      if (!parsedUrl.searchParams.has("page")) parsedUrl.searchParams.set("page", "1");
      fetchUrl = parsedUrl.toString();
    } catch {
      return error("Invalid URL", 400);
    }

    await supabase.from("fetch_log").insert({
      source: "lalafo",
      url: fetchUrl,
      level: "info",
      message: "Starting fetch",
    });

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT);

      const res = await fetch(fetchUrl, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36",
          "Accept": "application/json, text/plain, */*",
          "Accept-Language": "ru-RU,ru;q=0.9",
          "Referer": "https://lalafo.kg/",
          // Lalafo rejects requests without these three headers (403/417).
          "country-id": "12",
          "device": "web_android",
          "language": "ru_RU",
        },
        signal: controller.signal,
        redirect: "error",
      });

      clearTimeout(timeoutId);

      await supabase.from("fetch_log").insert({
        source: "lalafo",
        url: fetchUrl,
        level: "info",
        message: `HTTP ${res.status}`,
      });

      if (!res.ok) {
        if (res.status === 429) {
          await supabase.from("fetch_log").insert({
            source: "lalafo",
            url: fetchUrl,
            level: "warn",
            message: "Rate limited (429)",
          });
        }
        throw new Error(`HTTP ${res.status}`);
      }

      // Limit response size
      const contentLength = res.headers.get("content-length");
      if (contentLength && parseInt(contentLength) > MAX_RESPONSE_SIZE) {
        throw new Error("Response too large");
      }

      const data = await res.json();
      const items = data.items || data.data || [];

      await supabase.from("fetch_log").insert({
        source: "lalafo",
        url: fetchUrl,
        level: "info",
        message: `Items: ${items.length}`,
      });

      // Batch process items
      const batchSize = 50;
      for (let i = 0; i < items.length; i += batchSize) {
        const batch = items.slice(i, i + batchSize);
        await Promise.all(batch.map((item) => upsertListing(supabase, item)));
      }

      if (data.next_page_url) {
        const nextUrl = new URL(String(data.next_page_url), "https://lalafo.kg").toString();
        await supabase.from("fetch_queue").upsert(
          { source: "lalafo", url: nextUrl, status: "pending", priority: 5 },
          { onConflict: "source,url", ignoreDuplicates: true }
        );
      }

      return json({ processed: items.length });
    } catch (e) {
      await supabase.from("fetch_log").insert({
        source: "lalafo",
        url: fetchUrl,
        level: "error",
        message: e.message,
      });
      return error(e.message, 500);
    }
  });
});

function absoluteLalafoUrl(raw: unknown): string {
  const value = String(raw || "");
  if (!value) return "";
  return value.startsWith("http") ? value : `https://lalafo.kg${value.startsWith("/") ? "" : "/"}${value}`;
}

function unixSeconds(value: unknown): string | null {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return new Date(n * 1000).toISOString();
}

async function upsertListing(supabase: ReturnType<typeof getSupabaseClient>, item: Record<string, unknown>) {
  const url = absoluteLalafoUrl(item.url || item.share_url || item.web_url);
  if (!url) return;

  const title = String(item.title || "");
  const description = String(item.description || "");
  const adLabel = String(item.ad_label || "");
  const rawText = normalizeText(`${title} ${description} ${adLabel} ${item.city || ""}`);

  // Lalafo is mostly supply; detect explicit demand wording and require a service context.
  const text = `${title} ${description} ${adLabel}`;
  const demandVerb = /(^|\s)(ищу|ищем|нужен|нужна|нужно|требуется|требуются|найму|сниму|закажу)(\s|$)/i.test(text);
  const serviceContext =
    /(мастер|электрик|сантехник|грузчик|разнорабоч|ремонт|услуг|работник|строител|водител|сварщик|уборк|нян|сиделк|курс|урок|перевозк|доставк|мебел|техник|кондиционер|окн|двер|плитк|обои|штукатур|маляр|кровл|фундамент|кран|экскаватор|погрузк|разгрузк|плотник|столяр|автоэлектрик|автослесар|шиномонтаж|клининг|отоплен|бурен|скважин|забор|натяжн|потолок|гипсокартон|кафел|монтаж|демонтаж)/i.test(
      text
    );
  const workSeeking = /(ищу|ищем)\s+(работу|подработку|клиентов|покупател|заказы)/i.test(text);
  const supplyWords = /(продаю|продам|продается|продаётся|сдам|сдается|сдаётся|оказываю|предлагаю|выкуп|покупаем|на заказ)/i.test(text);
  const type =
    ((demandVerb && serviceContext) || /(требуются|требуется|нужен|нужна)\b/i.test(text)) &&
    !workSeeking &&
    !supplyWords
      ? "demand"
      : "supply";
  const contentHash = await sha256(rawText + type);

  const phones = extractKyrgyzPhone(rawText);
  const directPhone = typeof item.mobile === "string" ? extractKyrgyzPhone(item.mobile) : [];
  const telegrams = extractTelegram(rawText);
  const emails = extractEmail(rawText);
  const whatsapps = extractWhatsApp(rawText);

  const cityName = String(item.city || "");
  const districtName = String(item.district || "");
  const lat = Number(item.lat);
  const lng = Number(item.lng);
  const geom = Number.isFinite(lat) && Number.isFinite(lng) ? `SRID=4326;POINT(${lng} ${lat})` : null;
  const publishedAt = unixSeconds(item.created_time) || unixSeconds(item.updated_time);

  const { data: listing, error } = await supabase
    .from("listings")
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
        geom,
        is_nearby: false,
        is_remote: false,
        published_at: publishedAt,
        time_source: publishedAt ? "parsed" : "imported",
        raw: item,
      },
      { onConflict: "url" }
    )
    .select("id")
    .single();

  if (error) throw error;

  if (listing?.id) {
    const contacts = [
      ...new Set([...phones, ...directPhone]),
    ].map((v) => ({ listing_id: listing.id, kind: "phone", value: v }));
    const telegramContacts = telegrams.map((v) => ({ listing_id: listing.id, kind: "telegram", value: v }));
    const emailContacts = emails.map((v) => ({ listing_id: listing.id, kind: "email", value: v }));
    const whatsappContacts = whatsapps.map((v) => ({ listing_id: listing.id, kind: "whatsapp", value: v }));
    const allContacts = [...contacts, ...telegramContacts, ...emailContacts, ...whatsappContacts];
    if (allContacts.length) {
      await supabase.from("contacts").upsert(allContacts, {
        onConflict: "listing_id,kind,value",
        ignoreDuplicates: true,
      });
    }
  }
}