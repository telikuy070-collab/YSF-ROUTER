import { escapeHtml, formatLead } from "./telegram.ts";

type Sb = ReturnType<typeof import("./supabase.ts").getSupabaseClient>;
type SourceFilter = "all" | "web" | "telegram";

function applySourceFilter(query: any, source: SourceFilter) {
  const base = query.neq("status", "archived");
  if (source === "telegram") return base.eq("source", "telegram");
  if (source === "web") return base.neq("source", "telegram").neq("source", "lalafo");
  return base.neq("source", "lalafo");
}

export async function getLeadStats(supabase: Sb, source: SourceFilter = "all") {
  const [total, demand, qualified, withPhone, lastRunWeb, lastRunTelegram, lastRunAll] = await Promise.all([
    applySourceFilter(supabase.from("leads").select("*", { count: "exact", head: true }), source),
    applySourceFilter(
      supabase.from("leads").select("*", { count: "exact", head: true }).eq("intent", "demand"),
      source
    ),
    applySourceFilter(
      supabase
        .from("leads")
        .select("*", { count: "exact", head: true })
        .eq("intent", "demand")
        .eq("status", "qualified"),
      source
    ),
    supabase.from("lead_contacts").select("lead_id", { count: "exact", head: true }).eq("kind", "phone"),
    supabase
      .from("crawl_runs")
      .select("status, fetched, inserted, duplicates, errors, finished_at, source")
      .neq("source", "telegram")
      .neq("source", "lalafo")
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("crawl_runs")
      .select("status, fetched, inserted, duplicates, errors, finished_at, source")
      .eq("source", "telegram")
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("crawl_runs")
      .select("status, fetched, inserted, duplicates, errors, finished_at, source")
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const lastRun = source === "all" ? lastRunAll.data : source === "web" ? lastRunWeb.data : lastRunTelegram.data;

  return {
    total: total.count || 0,
    demand: demand.count || 0,
    qualified: qualified.count || 0,
    phones: withPhone.count || 0,
    lastRun,
    lastRunWeb: lastRunWeb.data,
    lastRunTelegram: lastRunTelegram.data,
  };
}

export async function getTopLeads(supabase: Sb, limit = 5, source: SourceFilter = "all") {
  let query = supabase
    .from("leads")
    .select(
      "id, raw_text, city, district, score, published_at, source, digital_category_id, summary, digital_category:digital_categories(name), lead_contacts(kind, value)"
    )
    .eq("intent", "demand")
    .neq("status", "archived")
    .order("score", { ascending: false })
    .order("published_at", { ascending: false, nullsFirst: false })
    .limit(limit);

  query = applySourceFilter(query, source);
  const { data } = await query;
  return data || [];
}

export async function getLeadById(supabase: Sb, id: string) {
  const { data } = await supabase
    .from("leads")
    .select(
      "id, raw_text, city, district, score, published_at, source, summary, digital_category:digital_categories(name), lead_contacts(kind, value)"
    )
    .eq("id", id)
    .maybeSingle();
  return data;
}

export async function getCountries(supabase: Sb, source: SourceFilter = "all", limit = 15) {
  let query = supabase.from("leads").select("country").eq("intent", "demand").limit(5000);
  query = applySourceFilter(query, source);
  const { data } = await query;
  const counts = new Map<string, number>();
  for (const row of data || []) {
    const country = row.country || "Не указано";
    counts.set(country, (counts.get(country) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([country, count]) => `${escapeHtml(country)}: <b>${count}</b>`);
}

export async function getCategories(supabase: Sb, source: SourceFilter = "all") {
  const [{ data: leads }, { data: categories }] = await Promise.all([
    (async () => {
      let query = supabase.from("leads").select("digital_category_id").eq("intent", "demand").limit(5000);
      query = applySourceFilter(query, source);
      return query;
    })(),
    supabase.from("digital_categories").select("id, name"),
  ]);
  const names = new Map((categories || []).map((c) => [c.id, c.name]));
  const counts = new Map<string, number>();
  for (const row of leads || []) {
    const name = (row.digital_category_id && names.get(row.digital_category_id)) || "Без категории";
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => `${escapeHtml(name)}: <b>${count}</b>`);
}

function parserLine(run: {
  status: string;
  fetched: number;
  inserted: number;
  duplicates: number;
  errors: number;
  finished_at: string | null;
}): string {
  const statusText = run.status === "running" ? "идёт сейчас" : run.status === "ok" ? "успешно" : "ошибка";
  return `<b>${statusText}</b> · найдено ${run.fetched} · новых ${run.inserted} · дублей ${run.duplicates} · ошибок ${run.errors}`;
}

export function statsText(stats: Awaited<ReturnType<typeof getLeadStats>>, source: SourceFilter = "all"): string {
  const lines = [
    "<b>YSF Router</b>",
    `Всего лидов: <b>${stats.total}</b>`,
    `Спрос: <b>${stats.demand}</b>`,
    `Готовы к работе: <b>${stats.qualified}</b>`,
    `Телефонов: <b>${stats.phones}</b>`,
  ];

  if (source === "all") {
    if (stats.lastRunWeb) lines.push(`Веб-источники: ${parserLine(stats.lastRunWeb)}`);
    if (stats.lastRunTelegram) lines.push(`Telegram: ${parserLine(stats.lastRunTelegram)}`);
    if (!stats.lastRunWeb && !stats.lastRunTelegram) lines.push("Источники: нет запусков");
  } else if (stats.lastRun) {
    lines.push(`Источник: ${parserLine(stats.lastRun)}`);
  } else {
    lines.push("Источник: нет запусков");
  }

  return lines.join("\n");
}

export function digestText(
  stats: Awaited<ReturnType<typeof getLeadStats>>,
  leads: Awaited<ReturnType<typeof getTopLeads>>,
  source: SourceFilter = "all"
): string {
  const lines = [statsText(stats, source), ""];
  if (!leads.length) {
    lines.push("Свежих лидов нет.");
  } else {
    lines.push("<b>Топ спроса</b>");
    leads.forEach((lead, index) => {
      const location = [lead.city, lead.district].filter(Boolean).join(", ");
      const label = lead.source === "telegram" ? "Telegram" : String(lead.source || "web").toUpperCase();
      lines.push(
        `${index + 1}. ${escapeHtml(lead.raw_text.slice(0, 120))}${location ? ` — ${escapeHtml(location)}` : ""} [${escapeHtml(label)}]`
      );
    });
  }
  return lines.join("\n");
}

export function leadText(lead: NonNullable<Awaited<ReturnType<typeof getLeadById>>>): string {
  const contacts = ((lead.lead_contacts || []) as Array<{ kind: string; value: string }>)
    .filter((c) => ["phone", "telegram", "whatsapp", "email"].includes(c.kind))
    .map((c) => `${c.kind}: ${escapeHtml(c.value)}`);
  return [formatLead(lead), contacts.length ? "\n<b>Контакты</b>\n" + contacts.join("\n") : ""].join("");
}

export function contactsText(lead: NonNullable<Awaited<ReturnType<typeof getLeadById>>>): string {
  const contacts = ((lead.lead_contacts || []) as Array<{ kind: string; value: string }>).map(
    (c) => `${c.kind}: <code>${escapeHtml(c.value)}</code>`
  );
  return contacts.length ? "<b>Контакты</b>\n" + contacts.join("\n") : "Контакты не найдены.";
}

export async function getLatestLeads(supabase: Sb, limit = 5, source: SourceFilter = "all") {
  let query = supabase
    .from("leads")
    .select(
      "id, raw_text, city, district, score, published_at, source, summary, digital_category:digital_categories(name), lead_contacts(kind, value)"
    )
    .eq("intent", "demand")
    .neq("status", "archived")
    .order("published_at", { ascending: false, nullsFirst: false })
    .limit(limit);
  query = applySourceFilter(query, source);
  const { data } = await query;
  return data || [];
}

export async function searchLeads(supabase: Sb, query: string, limit = 5, source: SourceFilter = "all") {
  const safe = query.replace(/[%,()*]/g, " ").trim();
  if (!safe) return [];
  const pattern = `%${safe}%`;
  let request = supabase
    .from("leads")
    .select(
      "id, raw_text, city, district, score, published_at, source, summary, digital_category:digital_categories(name), lead_contacts(kind, value)"
    )
    .eq("intent", "demand")
    .neq("status", "archived")
    .ilike("raw_text", pattern)
    .order("published_at", { ascending: false, nullsFirst: false })
    .limit(limit);
  request = applySourceFilter(request, source);
  const { data } = await request;
  return data || [];
}

export async function getCategoryRows(supabase: Sb, source: SourceFilter = "all", limit = 6) {
  let query = supabase
    .from("leads")
    .select("digital_category_id")
    .eq("intent", "demand")
    .not("digital_category_id", "is", null)
    .limit(5000);
  query = applySourceFilter(query, source);
  const [{ data: leads }, { data: categories }] = await Promise.all([
    query,
    supabase.from("digital_categories").select("id, name"),
  ]);
  const names = new Map((categories || []).map((c) => [c.id, c.name]));
  const counts = new Map<number, number>();
  for (const row of leads || []) {
    const id = Number(row.digital_category_id);
    if (!id) continue;
    counts.set(id, (counts.get(id) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([id, count]) => ({ id, count, name: names.get(id) || `Категория ${id}` }));
}

export async function getLeadsByCategory(supabase: Sb, categoryId: number, limit = 5) {
  const { data } = await supabase
    .from("leads")
    .select(
      "id, raw_text, city, district, score, published_at, source, summary, digital_category:digital_categories(name), lead_contacts(kind, value)"
    )
    .eq("intent", "demand")
    .eq("digital_category_id", categoryId)
    .neq("status", "archived")
    .order("score", { ascending: false })
    .order("published_at", { ascending: false, nullsFirst: false })
    .limit(limit);
  return data || [];
}

export async function getSourceHealth(supabase: Sb) {
  const [{ data: sources }, { data: settings }] = await Promise.all([
    supabase
      .from("sources")
      .select("key, name, kind, enabled, status, last_run_at, last_error")
      .order("name"),
    supabase.from("parser_settings").select("paused").eq("id", 1).maybeSingle(),
  ]);
  return { sources: sources || [], paused: settings?.paused === true };
}

export async function getQueueStats(supabase: Sb) {
  const [{ data: pending }, { data: lastTelegram }, { data: chats }] = await Promise.all([
    supabase.from("raw_items").select("source").is("processed_at", null).limit(5000),
    supabase
      .from("raw_items")
      .select("fetched_at")
      .eq("source", "telegram")
      .order("fetched_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("telegram_chats").select("status").eq("enabled", true),
  ]);

  const bySource = new Map<string, number>();
  for (const row of pending || []) {
    bySource.set(row.source, (bySource.get(row.source) || 0) + 1);
  }
  return {
    pendingTotal: (pending || []).length,
    pendingBySource: [...bySource.entries()].sort((a, b) => b[1] - a[1]),
    lastTelegramAt: lastTelegram?.fetched_at || null,
    activeChats: (chats || []).filter((c) => c.status === "active").length,
    errorChats: (chats || []).filter((c) => c.status === "error").length,
    totalChats: (chats || []).length,
  };
}

export async function getTelegramChatRows(supabase: Sb, limit = 8) {
  const { data } = await supabase
    .from("telegram_chats")
    .select("id, chat_ref, title, enabled, status, last_error, chat_id, username")
    .order("created_at", { ascending: false })
    .limit(limit);
  return data || [];
}
