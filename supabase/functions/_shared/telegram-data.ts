import { escapeHtml, formatLead } from "./telegram.ts";

type Sb = ReturnType<typeof import("./supabase.ts").getSupabaseClient>;

export async function getLeadStats(supabase: Sb) {
  const [total, demand, qualified, withPhone, lastRun] = await Promise.all([
    supabase.from("leads").select("*", { count: "exact", head: true }),
    supabase.from("leads").select("*", { count: "exact", head: true }).eq("intent", "demand"),
    supabase
      .from("leads")
      .select("*", { count: "exact", head: true })
      .eq("intent", "demand")
      .eq("status", "qualified"),
    supabase
      .from("lead_contacts")
      .select("*", { count: "exact", head: true })
      .eq("kind", "phone"),
    supabase
      .from("crawl_runs")
      .select("status, fetched, inserted, duplicates, errors, finished_at")
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  return {
    total: total.count || 0,
    demand: demand.count || 0,
    qualified: qualified.count || 0,
    phones: withPhone.count || 0,
    lastRun: lastRun.data,
  };
}

export async function getTopLeads(supabase: Sb, limit = 5) {
  const { data } = await supabase
    .from("leads")
    .select("id, raw_text, city, district, score, published_at, lead_contacts(kind, value)")
    .eq("intent", "demand")
    .neq("status", "archived")
    .order("score", { ascending: false })
    .order("published_at", { ascending: false, nullsFirst: false })
    .limit(limit);
  return data || [];
}

export async function getLeadById(supabase: Sb, id: string) {
  const { data } = await supabase
    .from("leads")
    .select("id, raw_text, city, district, score, published_at, lead_contacts(kind, value)")
    .eq("id", id)
    .maybeSingle();
  return data;
}

export function statsText(stats: Awaited<ReturnType<typeof getLeadStats>>): string {
  const last = stats.lastRun;
  return [
    "<b>YSF Router</b>",
    `Всего лидов: <b>${stats.total}</b>`,
    `Спрос: <b>${stats.demand}</b>`,
    `Готовы к работе: <b>${stats.qualified}</b>`,
    `Телефонов: <b>${stats.phones}</b>`,
    last
      ? `Парсер: <b>${escapeHtml(last.status)}</b> · найдено ${last.fetched} · новых ${last.inserted} · ошибок ${last.errors}`
      : "Парсер: нет запусков",
  ].join("\n");
}

export function digestText(stats: Awaited<ReturnType<typeof getLeadStats>>, leads: Awaited<ReturnType<typeof getTopLeads>>): string {
  const lines = [statsText(stats), ""];
  if (!leads.length) {
    lines.push("Свежих лидов нет.");
  } else {
    lines.push("<b>Топ спроса</b>");
    leads.forEach((lead, index) => {
      const location = [lead.city, lead.district].filter(Boolean).join(", ");
      lines.push(
        `${index + 1}. ${escapeHtml(lead.raw_text.slice(0, 120))}${location ? ` — ${escapeHtml(location)}` : ""}`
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
