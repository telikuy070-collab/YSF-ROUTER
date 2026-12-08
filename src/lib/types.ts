export type ListingType = "demand" | "supply";
export type ListingStatus = "active" | "closed" | "expired";
export type DealStatus = "proposed" | "confirmed" | "closed";

export interface Region {
  id: number;
  parent_id: number | null;
  name: string;
  type: "region" | "city" | "district";
  geom: { type: "Point"; coordinates: [number, number] } | null;
  path: string;
}

export interface Category {
  id: number;
  parent_id: number | null;
  name: string;
  slug: string;
  path: string;
}

export interface DigitalCategory {
  id: number;
  parent_id: number | null;
  name: string;
  slug: string;
  path: string;
  description: string | null;
  icon: string | null;
  sort_order: number;
}

export interface Source {
  key: string;
  name: string;
  kind: "telegram" | "web" | "api";
  enabled: boolean;
  status: "active" | "paused" | "error" | "disabled";
  last_run_at: string | null;
  last_error: string | null;
  config: Record<string, unknown>;
  created_at: string;
  updated_at: string;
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
  category: Category | null;
  category_vec: number[] | null;
  region_id: number | null;
  region: Region | null;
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

export interface LeadContact {
  kind: Contact["kind"];
  value: string;
  verified: boolean;
}

export interface Lead {
  id: string;
  legacy_listing_id: string | null;
  source: string;
  url: string | null;
  raw_text: string;
  category_id: number | null;
  category: Category | null;
  digital_category_id: number | null;
  digital_category: DigitalCategory | null;
  city: string | null;
  district: string | null;
  geom: { type: "Point"; coordinates: [number, number] } | null;
  published_at: string | null;
  created_at: string;
  intent: "demand" | "supply" | "spam" | "ambiguous" | "unknown";
  score: number;
  status: "new" | "needs_review" | "qualified" | "archived";
  contacts: LeadContact[];
  // Digital demand fields
  country: string | null;
  language: string | null;
  currency: string | null;
  budget_min: number | null;
  budget_max: number | null;
  budget_text: string | null;
  is_remote: boolean;
  skills: string[] | null;
  source_kind: string | null;
  summary: string | null;
  ai_confidence: number | null;
  ai_reason: string | null;
}

export interface LabelCandidate {
  id: string;
  raw_text: string;
  intent: "demand" | "supply" | "spam" | "ambiguous" | "unknown";
  intent_confidence: number;
  category_id: number | null;
  category_name: string | null;
  source_category_id: string | null;
  city: string | null;
  source: string;
  has_phone: boolean;
  has_location: boolean;
}

export interface LabelStats {
  total: number;
  owner_labeled: number;
  bootstrap_labeled: number;
}

export interface CrawlRun {
  id: number;
  source: string;
  source_key: string | null;
  started_at: string;
  finished_at: string | null;
  status: "running" | "ok" | "error";
  fetched: number;
  inserted: number;
  duplicates: number;
  errors: number;
  meta: Record<string, unknown>;
}

export interface Deal {
  id: string;
  demand_id: string;
  supply_id: string | null;
  match_score: number | null;
  status: DealStatus;
  owner_id: string;
  created_at: string;
  demand: Partial<Listing> | null;
  supply: Partial<Listing> | null;
}

export interface PushSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  user_id: string;
  created_at: string;
}