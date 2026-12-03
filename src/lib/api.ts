import { createClient } from "@/lib/supabase";
import type { Listing, Deal } from "@/lib/types";

function view(table: string) {
  return `ysf_${table}`;
}

export async function getDemands(params: {
  page?: number;
  limit?: number;
  regionId?: number;
  categoryId?: number;
  nearby?: { lat: number; lng: number; radiusKm: number };
  sinceMinutes?: number;
} = {}) {
  const supabase = createClient();
  const { page = 0, limit = 20, regionId, categoryId, sinceMinutes } = params;

  let query = supabase
    .from(view("listings"))
    .select(
      "id, type, source, raw_text, category_id, city, district, geom, is_nearby, is_remote, published_at, created_at, region_id"
    )
    .eq("type", "demand")
    .eq("status", "active")
    .order("published_at", { ascending: false, nullsFirst: false })
    .range(page * limit, (page + 1) * limit - 1);

  if (regionId) query = query.eq("region_id", regionId);
  if (categoryId) query = query.eq("category_id", categoryId);
  if (sinceMinutes) {
    const since = new Date(Date.now() - sinceMinutes * 60000).toISOString();
    query = query.gte("published_at", since);
  }

  const { data: listings, error } = await query;
  if (error) throw error;

  const categoryIds = [...new Set(listings.map((l) => l.category_id).filter(Boolean))];
  const regionIds = [...new Set(listings.map((l) => l.region_id).filter(Boolean))];

  const [categoriesRes, regionsRes] = await Promise.all([
    categoryIds.length
      ? supabase.from(view("categories")).select("id, name, slug").in("id", categoryIds)
      : { data: [] },
    regionIds.length
      ? supabase.from(view("regions")).select("id, name, type").in("id", regionIds)
      : { data: [] },
  ]);

  const catMap = new Map((categoriesRes.data || []).map((c) => [c.id, c]));
  const regMap = new Map((regionsRes.data || []).map((r) => [r.id, r]));

  return (listings || []).map((l) => ({
    ...l,
    category: l.category_id ? catMap.get(l.category_id) || null : null,
    region: l.region_id ? regMap.get(l.region_id) || null : null,
  })) as Listing[];
}

export async function getDemandById(id: string) {
  const supabase = createClient();
  const { data: listing, error } = await supabase
    .from(view("listings"))
    .select("id, type, source, raw_text, category_id, city, district, geom, is_nearby, is_remote, published_at, created_at, raw, region_id")
    .eq("id", id)
    .single();
  if (error) throw error;

  const [catRes, regRes, contactsRes] = await Promise.all([
    listing.category_id ? supabase.from(view("categories")).select("id, name, slug").eq("id", listing.category_id).single() : { data: null },
    listing.region_id ? supabase.from(view("regions")).select("id, name, type").eq("id", listing.region_id).single() : { data: null },
    supabase.from(view("contacts")).select("kind, value, verified").eq("listing_id", id),
  ]);

  return {
    ...listing,
    category: catRes.data,
    region: regRes.data,
    contacts: contactsRes.data || [],
  } as Listing & { contacts: { kind: string; value: string; verified: boolean }[] };
}

export async function getCategories() {
  const supabase = createClient();
  const { data, error } = await supabase.from(view("categories")).select("id, name, slug, path").order("name");
  if (error) throw error;
  return data;
}

export async function getRegions() {
  const supabase = createClient();
  const { data, error } = await supabase.from(view("regions")).select("id, name, type, path").order("type", { ascending: false }).order("name");
  if (error) throw error;
  return data;
}

export async function revealContacts(listingId: string) {
  const supabase = createClient();
  const { data, error } = await supabase.functions.invoke("reveal_contacts", { body: { listing_id: listingId } });
  if (error) throw error;
  return data.contacts;
}

export async function createDeal(demandId: string, supplyId?: string) {
  const supabase = createClient();
  const { data, error } = await supabase.from(view("deals")).insert({ demand_id: demandId, supply_id: supplyId }).select().single();
  if (error) throw error;
  return data as Deal;
}

export async function getMyDeals() {
  const supabase = createClient();
  const { data: deals, error } = await supabase.from(view("deals")).select("id, demand_id, supply_id, match_score, status, owner_id, created_at").order("created_at", { ascending: false });
  if (error) throw error;

  const demandIds = [...new Set(deals.map((d) => d.demand_id))];
  const supplyIds = [...new Set(deals.map((d) => d.supply_id).filter(Boolean))];

  const [demandsRes, suppliesRes] = await Promise.all([
    demandIds.length ? supabase.from(view("listings")).select("id, raw_text, city, district, geom, is_nearby, is_remote").in("id", demandIds) : { data: [] },
    supplyIds.length ? supabase.from(view("listings")).select("id, raw_text, city, district, geom, is_nearby, is_remote").in("id", supplyIds) : { data: [] },
  ]);

  const demandMap = new Map((demandsRes.data || []).map((d) => [d.id, d]));
  const supplyMap = new Map((suppliesRes.data || []).map((s) => [s.id, s]));

  return deals.map((d) => ({
    ...d,
    demand: demandMap.get(d.demand_id) || null,
    supply: d.supply_id ? supplyMap.get(d.supply_id) || null : null,
  }));
}