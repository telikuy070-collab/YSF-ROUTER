import { createClient } from "@/lib/supabase";
import type { Listing, Deal, Category, Region, Lead, CrawlRun, LabelCandidate, LabelStats, DigitalCategory, Source } from "@/lib/types";

type GeoPoint = { type: "Point"; coordinates: [number, number] };

// PostgREST returns PostGIS geography as EWKB hex by default. Normalize to GeoJSON.
export function parseGeom(value: unknown): GeoPoint | null {
  if (!value) return null;
  if (typeof value === "object") {
    const candidate = value as GeoPoint;
    if (candidate.type === "Point" && Array.isArray(candidate.coordinates)) return candidate;
    return null;
  }
  if (typeof value !== "string") return null;

  const wkt = value.match(/^POINT\(\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s*\)$/i);
  if (wkt) return { type: "Point", coordinates: [Number(wkt[1]), Number(wkt[2])] };

  const hex = value.trim();
  if (!/^[0-9a-f]+$/i.test(hex) || hex.length < 50) return null;
  const readDouble = (byteOffset: number) => {
    const bytes = new Uint8Array(8);
    for (let i = 0; i < 8; i++) {
      bytes[i] = parseInt(hex.slice((byteOffset + i) * 2, (byteOffset + i + 1) * 2), 16);
    }
    return new DataView(bytes.buffer).getFloat64(0, true);
  };
  return { type: "Point", coordinates: [readDouble(9), readDouble(17)] };
}

export async function getDemands(params: {
  page?: number;
  limit?: number;
  regionId?: number;
  categoryId?: number;
  categoryIds?: number[];
  nearby?: { lat: number; lng: number; radiusKm: number };
  sinceMinutes?: number;
} = {}) {
  const supabase = createClient();
  const { page = 0, limit = 20, regionId, categoryId, categoryIds: paramCategoryIds, nearby, sinceMinutes } = params;

  let query = supabase
    .from("listings")
    .select(
      "id, type, source, url, raw_text, category_id, city, district, geom, is_nearby, is_remote, published_at, created_at, region_id"
    )
    .eq("type", "demand")
    .eq("status", "active")
    .order("published_at", { ascending: false, nullsFirst: false })
    .range(page * limit, (page + 1) * limit - 1);

  // Handle region filter: match by region_id OR city name for region hierarchy
  if (regionId) {
    const { data: region } = await supabase.from("regions").select("id, name, type").eq("id", regionId).single();
    if (region) {
      if (region.type === "city") {
        query = query.eq("city", region.name);
      } else if (region.type === "region") {
        const { data: childCities } = await supabase
          .from("regions")
          .select("id, name")
          .eq("parent_id", regionId);
        const cityNames = childCities?.map((c) => c.name).filter(Boolean) || [];
        if (cityNames.length > 0) {
          query = query.or(`region_id.eq.${regionId},city.in.(${cityNames.join(",")})`);
        } else {
          query = query.eq("region_id", regionId);
        }
      } else {
        query = query.eq("region_id", regionId);
      }
    } else {
      query = query.eq("region_id", regionId);
    }
  }
  if (paramCategoryIds && paramCategoryIds.length > 0) {
    query = query.in("category_id", paramCategoryIds);
  } else if (categoryId) {
    query = query.eq("category_id", categoryId);
  }
  if (sinceMinutes) {
    const since = new Date(Date.now() - sinceMinutes * 60000).toISOString();
    query = query.gte("published_at", since);
  }
  if (nearby) {
    const { data, error } = await supabase.rpc("listings_nearby", {
      p_lng: nearby.lng,
      p_lat: nearby.lat,
      p_radius_km: nearby.radiusKm,
      p_type: "demand",
      p_limit: limit,
    });
    if (error) throw error;
    if (!data || data.length === 0) return [] as Listing[];

    const listingCategoryIds = [...new Set(data.map((l: any) => l.category_id).filter(Boolean) as number[])];
    const listingRegionIds = [...new Set(data.map((l: any) => l.region_id).filter(Boolean) as number[])];

    const [categoriesRes, regionsRes] = await Promise.all([
      listingCategoryIds.length
        ? supabase.from("categories").select("id, name, slug").in("id", listingCategoryIds)
        : { data: [] },
      listingRegionIds.length
        ? supabase.from("regions").select("id, name, type").in("id", listingRegionIds)
        : { data: [] },
    ]);

    const catMap = new Map((categoriesRes.data || []).map((c) => [c.id, c]));
    const regMap = new Map((regionsRes.data || []).map((r) => [r.id, r]));

    return data.map((l: any) => ({
      ...l,
      geom: parseGeom(l.geom),
      category: l.category_id ? catMap.get(l.category_id) || null : null,
      region: l.region_id ? regMap.get(l.region_id) || null : null,
    })) as Listing[];
  }

  const { data: listings, error } = await query;
  if (error) throw error;

  const listingCategoryIds = [...new Set((listings || []).map((l) => l.category_id).filter(Boolean) as number[])];
  const listingRegionIds = [...new Set((listings || []).map((l) => l.region_id).filter(Boolean) as number[])];

  const [categoriesRes, regionsRes] = await Promise.all([
    listingCategoryIds.length
      ? supabase.from("categories").select("id, name, slug").in("id", listingCategoryIds)
      : { data: [] },
    listingRegionIds.length
      ? supabase.from("regions").select("id, name, type").in("id", listingRegionIds)
      : { data: [] },
  ]);

  const catMap = new Map((categoriesRes.data || []).map((c) => [c.id, c]));
  const regMap = new Map((regionsRes.data || []).map((r) => [r.id, r]));

  return (listings || []).map((l) => ({
    ...l,
    geom: parseGeom(l.geom),
    category: l.category_id ? catMap.get(l.category_id) || null : null,
    region: l.region_id ? regMap.get(l.region_id) || null : null,
  })) as Listing[];
}

export async function getLeads(params: { 
  limit?: number; 
  sinceMinutes?: number; 
  source?: string;
  excludeSource?: string;
  digitalCategoryId?: number;
  country?: string;
  language?: string;
  hasBudget?: boolean;
  isRemote?: boolean;
  skills?: string[];
} = {}) {
  const supabase = createClient();
  const { 
    limit = 200, 
    sinceMinutes, 
    source,
    excludeSource,
    digitalCategoryId,
    country,
    language,
    hasBudget,
    isRemote,
    skills
  } = params;

  let query = supabase
    .from("leads")
    .select(
      "id, legacy_listing_id, source, url, raw_text, category_id, digital_category_id, city, district, geom, published_at, created_at, intent, score, status, country, language, currency, budget_min, budget_max, budget_text, is_remote, skills, source_kind, summary, ai_confidence, ai_reason, lead_contacts(kind, value, verified)"
    )
    .eq("intent", "demand")
    .neq("status", "archived")
    .neq("source", "lalafo")
    .order("score", { ascending: false })
    .order("published_at", { ascending: false, nullsFirst: false })
    .limit(limit);

  if (sinceMinutes) {
    query = query.gte("published_at", new Date(Date.now() - sinceMinutes * 60000).toISOString());
  }
  if (source) {
    query = query.eq("source", source);
  }
  if (excludeSource) {
    query = query.neq("source", excludeSource);
  }
  if (digitalCategoryId) {
    query = query.eq("digital_category_id", digitalCategoryId);
  }
  if (country) {
    query = query.eq("country", country);
  }
  if (language) {
    query = query.eq("language", language);
  }
  if (hasBudget) {
    query = query.not("budget_min", "is", null);
  }
  if (isRemote !== undefined) {
    query = query.eq("is_remote", isRemote);
  }
  if (skills && skills.length > 0) {
    query = query.overlaps("skills", skills);
  }

  const { data, error } = await query;
  if (error) throw error;

  const categoryIds = [...new Set((data || []).map((l) => l.category_id).filter(Boolean) as number[])];
  const digitalCategoryIds = [...new Set((data || []).map((l) => l.digital_category_id).filter(Boolean) as number[])];
  
  const [categoriesRes, digitalCategoriesRes] = await Promise.all([
    categoryIds.length
      ? supabase.from("categories").select("id, name, slug").in("id", categoryIds)
      : { data: [] as { id: number; name: string; slug: string }[] },
    digitalCategoryIds.length
      ? supabase.from("digital_categories").select("id, name, slug, path, description, icon").in("id", digitalCategoryIds)
      : { data: [] as DigitalCategory[] },
  ]);
  
  const catMap = new Map((categoriesRes.data || []).map((c) => [c.id, c]));
  const digitalCatMap = new Map((digitalCategoriesRes.data || []).map((c) => [c.id, c]));

  return (data || []).map((lead) => ({
    ...lead,
    geom: parseGeom(lead.geom),
    category: lead.category_id ? catMap.get(lead.category_id) || null : null,
    digital_category: lead.digital_category_id ? digitalCatMap.get(lead.digital_category_id) || null : null,
    contacts: lead.lead_contacts || [],
  })) as Lead[];
}

export async function getDigitalCategories() {
  const supabase = createClient();
  const { data, error } = await supabase.from("digital_categories").select("id, parent_id, name, slug, path, description, icon, sort_order").order("sort_order").order("name");
  if (error) throw error;
  return data as DigitalCategory[];
}

export async function getSources() {
  const supabase = createClient();
  const { data, error } = await supabase.from("sources").select("*").order("key");
  if (error) throw error;
  return data as Source[];
}

export async function updateSource(key: string, updates: Partial<Source>) {
  const supabase = createClient();
  const { data, error } = await supabase.from("sources").update({ ...updates, updated_at: new Date().toISOString() }).eq("key", key).select().single();
  if (error) throw error;
  return data as Source;
}

export async function getParserHealth() {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("crawl_runs")
    .select("id, source, source_key, started_at, finished_at, status, fetched, inserted, duplicates, errors, meta")
    .neq("source", "lalafo")
    .order("started_at", { ascending: false })
    .limit(20);
  if (error) throw error;
  return (data || []) as CrawlRun[];
}

export async function getLabelQueue(limit = 300, lowConfidence = false) {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("label_queue", {
    p_limit: limit,
    p_low_confidence: lowConfidence,
  });
  if (error) throw error;
  return (data || []) as LabelCandidate[];
}

export async function saveLeadLabel(
  leadId: string,
  intent: LabelCandidate["intent"],
  categoryId?: number | null
) {
  const supabase = createClient();
  const { error } = await supabase.rpc("save_lead_label", {
    p_lead_id: leadId,
    p_intent: intent,
    p_category_id: categoryId ?? null,
  });
  if (error) throw error;
}

export async function getLabelStats() {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("label_stats");
  if (error) throw error;
  return data as LabelStats;
}

export async function getDemandById(id: string) {
  const supabase = createClient();
  const { data: listing, error } = await supabase
    .from("listings")
    .select("id, type, source, url, raw_text, category_id, city, district, geom, is_nearby, is_remote, published_at, created_at, raw, region_id, content_hash, category_vec, time_source, status, version, updated_at")
    .eq("id", id)
    .single();
  if (error) throw error;

  const [catRes, regRes] = await Promise.all([
    listing.category_id ? supabase.from("categories").select("id, name, slug").eq("id", listing.category_id).single() : { data: null },
    listing.region_id ? supabase.from("regions").select("id, name, type").eq("id", listing.region_id).single() : { data: null },
  ]);

  return {
    ...listing,
    geom: parseGeom(listing.geom),
    category: catRes.data,
    region: regRes.data,
    contacts: [] as { kind: string; value: string; verified: boolean }[],
  } as Listing & { contacts: { kind: string; value: string; verified: boolean }[] };
}

export async function getLeadDetail(id: string) {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("leads")
    .select(
      "id, legacy_listing_id, source, url, raw_text, category_id, digital_category_id, city, district, geom, published_at, created_at, intent, score, status, country, language, currency, budget_min, budget_max, budget_text, is_remote, skills, source_kind, summary, ai_confidence, ai_reason, digital_category:digital_categories(id, name, slug), lead_contacts(kind, value, verified)"
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const category = Array.isArray(data.digital_category) ? data.digital_category[0] : data.digital_category;
  return {
    ...data,
    geom: parseGeom(data.geom),
    digital_category: category ?? null,
    category: null,
    contacts: data.lead_contacts || [],
  } as unknown as Lead;
}

export async function updateLeadStatus(id: string, status: Lead["status"]) {
  const supabase = createClient();
  const { error } = await supabase
    .from("leads")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

export async function getCategories() {
  const supabase = createClient();
  const { data, error } = await supabase.from("categories").select("id, name, slug, path").order("name");
  if (error) throw error;
  return data as Category[];
}

export async function getRegions() {
  const supabase = createClient();
  const { data, error } = await supabase.from("regions").select("id, name, type, path").order("type", { ascending: false }).order("name");
  if (error) throw error;
  return data as Region[];
}

export async function revealContacts(listingId: string) {
  const supabase = createClient();
  const { data, error } = await supabase.functions.invoke("reveal_contacts", { body: { listing_id: listingId } });
  if (error) throw error;
  return data.contacts;
}

export async function createDeal(demandId: string, supplyId?: string) {
  const supabase = createClient();
  const { data, error } = await supabase.from("deals").insert({ demand_id: demandId, supply_id: supplyId }).select().single();
  if (error) throw error;
  return data as Deal;
}

export async function getMyDeals() {
  const supabase = createClient();
  const { data: deals, error } = await supabase.from("deals").select("id, demand_id, supply_id, match_score, status, owner_id, created_at").order("created_at", { ascending: false });
  if (error) throw error;

  const demandIds = [...new Set(deals.map((d) => d.demand_id))];
  const supplyIds = [...new Set(deals.map((d) => d.supply_id).filter(Boolean))];

  const [demandsRes, suppliesRes] = await Promise.all([
    demandIds.length ? supabase.from("listings").select("id, raw_text, city, district, geom, is_nearby, is_remote").in("id", demandIds) : { data: [] },
    supplyIds.length ? supabase.from("listings").select("id, raw_text, city, district, geom, is_nearby, is_remote").in("id", supplyIds) : { data: [] },
  ]);

  const demandMap = new Map((demandsRes.data || []).map((d) => [d.id, d]));
  const supplyMap = new Map((suppliesRes.data || []).map((s) => [s.id, s]));

  return deals.map((d) => ({
    ...d,
    demand: demandMap.get(d.demand_id) || null,
    supply: d.supply_id ? supplyMap.get(d.supply_id) || null : null,
  }));
}

export async function updateDealStatus(dealId: string, status: Deal["status"]) {
  const supabase = createClient();
  const { data, error } = await supabase.from("deals").update({ status }).eq("id", dealId).select().single();
  if (error) throw error;
  return data as Deal;
}

export async function saveTelegramConfig(botToken: string, chatId: string) {
  const supabase = createClient();
  const { error } = await supabase.functions.invoke("telegram_config", {
    body: { bot_token: botToken, chat_id: chatId },
  });
  if (error) throw error;
}

export async function testTelegramConfig() {
  const supabase = createClient();
  const { data, error } = await supabase.functions.invoke("telegram_test", { body: {} });
  if (error) throw error;
  return data;
}

export async function disconnectTelegram() {
  const supabase = createClient();
  const { error } = await supabase.functions.invoke("telegram_config", {
    body: { bot_token: null, chat_id: null },
  });
  if (error) throw error;
}