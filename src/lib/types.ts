export type ListingType = "demand" | "supply";
export type ListingStatus = "active" | "closed" | "expired";
export type DealStatus = "proposed" | "confirmed" | "closed";

export interface Region {
  id: number;
  parent_id?: number | null;
  name: string;
  type: "region" | "city" | "district";
  geom?: { type: "Point"; coordinates: [number, number] } | null;
  path: string;
}

export interface Category {
  id: number;
  parent_id?: number | null;
  name: string;
  slug: string;
  path: string;
}

export interface Contact {
  id: number;
  listing_id: string;
  kind: "phone" | "telegram" | "whatsapp" | "email";
  value: string;
  verified: boolean;
}

export interface Listing {
  id: string;
  type: ListingType;
  source: string;
  url: string;
  content_hash: string;
  raw_text: string;
  category_id: number | null;
  category?: Category | null;
  category_vec: number[] | null;
  region_id: number | null;
  region?: Region | null;
  city: string | null;
  district: string | null;
  geom: { type: "Point"; coordinates: [number, number] } | null;
  is_nearby: boolean;
  is_remote: boolean;
  published_at: string | null;
  time_source: "parsed" | "imported";
  status: ListingStatus;
  version: number;
  raw: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  contacts?: Contact[];
}

export interface Deal {
  id: string;
  demand_id: string;
  supply_id: string | null;
  match_score: number | null;
  status: DealStatus;
  owner_id: string;
  created_at: string;
  demand?: Partial<Listing> | null;
  supply?: Partial<Listing> | null;
}

export interface PushSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  user_id: string | null;
  device_id: string | null;
}