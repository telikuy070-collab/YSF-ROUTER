"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { ru } from "date-fns/locale";
import { useAuth } from "@/components/AuthProvider";
import { getLeads, getParserHealth } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Icon } from "@/components/ui/Icon";
import type { CrawlRun, Lead, LeadContact } from "@/lib/types";

const TIME_FILTERS = [
  { label: "Все", value: undefined },
  { label: "1 ч", value: 60 },
  { label: "6 ч", value: 360 },
  { label: "24 ч", value: 1440 },
  { label: "7 дн", value: 10080 },
];

function sourceLabel(source: string) {
  if (!source) return "Источник";
  return source.charAt(0).toUpperCase() + source.slice(1);
}

function contactHref(contact: LeadContact) {
  switch (contact.kind) {
    case "phone":
      return `tel:${contact.value.replace(/\s/g, "")}`;
    case "telegram": {
      const username = contact.value.replace(/^@/, "");
      return username.startsWith("http") ? username : `https://t.me/${username}`;
    }
    case "whatsapp":
      return `https://wa.me/${contact.value.replace(/\D/g, "")}`;
    case "email":
      return `mailto:${contact.value}`;
    default:
      return undefined;
  }
}

function contactIcon(kind: LeadContact["kind"]) {
  if (kind === "phone") return "phone" as const;
  if (kind === "telegram") return "send" as const;
  if (kind === "whatsapp") return "message" as const;
  return "mail" as const;
}

function contactLabel(kind: LeadContact["kind"]) {
  if (kind === "phone") return "Телефон";
  if (kind === "telegram") return "Telegram";
  if (kind === "whatsapp") return "WhatsApp";
  return "Email";
}

export default function LeadsPage() {
  const { user, signOut } = useAuth();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [health, setHealth] = useState<CrawlRun[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [city, setCity] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [sinceMinutes, setSinceMinutes] = useState<number | undefined>();
  const [copied, setCopied] = useState<string | null>(null);
  const [now, setNow] = useState(0);

  const loadLeads = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [data, healthData] = await Promise.all([getLeads({ limit: 200, source: "lalafo" }), getParserHealth()]);
      setLeads(data);
      setHealth(healthData);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось загрузить лиды");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    setNow(Date.now());
  }, [leads, sinceMinutes]);

  useEffect(() => {
    if (!user) {
      setLeads([]);
      return;
    }
    loadLeads();
  }, [user, loadLeads]);

  const cities = useMemo(
    () => [...new Set(leads.map((l) => l.city).filter((v): v is string => Boolean(v)))].sort(),
    [leads]
  );

  const categoriesInUse = useMemo(() => {
    const map = new Map<string, string>();
    for (const lead of leads) {
      if (lead.category) map.set(String(lead.category.id), lead.category.name);
    }
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [leads]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const since = sinceMinutes && now ? now - sinceMinutes * 60000 : null;
    return leads.filter((lead) => {
      if (city && lead.city !== city) return false;
      if (categoryId && String(lead.category_id) !== categoryId) return false;
      if (since) {
        const at = lead.published_at ? new Date(lead.published_at).getTime() : 0;
        if (at < since) return false;
      }
      if (!needle) return true;
      const contacts = (lead.contacts || []).map((c) => c.value).join(" ");
      return `${lead.raw_text} ${lead.city || ""} ${lead.district || ""} ${contacts}`.toLowerCase().includes(needle);
    });
  }, [leads, search, city, categoryId, sinceMinutes, now]);

  const stats = useMemo(() => {
    const withContacts = leads.filter((l) => (l.contacts || []).length > 0).length;
    const withPhone = leads.filter((l) => (l.contacts || []).some((c) => c.kind === "phone")).length;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const fresh = leads.filter((l) => l.published_at && new Date(l.published_at) >= today).length;
    return [
      { label: "Всего лидов", value: leads.length, icon: "inbox" as const },
      { label: "С телефоном", value: withPhone, icon: "phone" as const },
      { label: "С контактами", value: withContacts, icon: "user" as const },
      { label: "За сегодня", value: fresh, icon: "clock" as const },
    ];
  }, [leads]);

  async function copyContact(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      setCopied(null);
    }
  }

  function exportCsv() {
    const escape = (value: unknown) => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const header = ["id", "source", "url", "intent", "score", "status", "city", "district", "phone", "telegram", "whatsapp", "email", "text"];
    const lines = [header.join(",")];
    for (const lead of filtered) {
      const contacts = lead.contacts || [];
      const byKind = (kind: string) => contacts.filter((c) => c.kind === kind).map((c) => c.value).join("; ");
      lines.push(
        [
          lead.id,
          lead.source,
          lead.url,
          lead.intent,
          lead.score,
          lead.status,
          lead.city,
          lead.district,
          byKind("phone"),
          byKind("telegram"),
          byKind("whatsapp"),
          byKind("email"),
          lead.raw_text,
        ]
          .map(escape)
          .join(",")
      );
    }
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `ysf-leads-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  if (!user) return null;

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 md:px-6 md:py-8">
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Лиды</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Свежий спрос с контактами и геолокацией.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="hidden items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs text-muted-foreground sm:flex">
            <Icon name="user" size={14} />
            <span className="max-w-[220px] truncate">{user.email}</span>
          </div>
          <Button variant="secondary" size="sm" onClick={exportCsv}>
            <Icon name="download" size={16} />
            CSV
          </Button>
          <Link
            href="/eval"
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-card px-3 text-sm font-medium transition-colors hover:bg-muted/50"
          >
            <Icon name="tags" size={16} />
            Разметка
          </Link>
          <Button variant="secondary" size="sm" onClick={loadLeads} disabled={loading}>
            <Icon name="refresh" size={16} className={loading ? "animate-spin" : undefined} />
            Обновить
          </Button>
          <Button variant="ghost" size="sm" onClick={() => signOut()}>
            <Icon name="logout" size={16} />
            Выйти
          </Button>
        </div>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map((item) => (
          <Card key={item.label}>
            <CardContent className="flex min-w-0 items-center gap-2.5 p-3 sm:gap-3 sm:p-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted/10 text-muted-foreground sm:h-10 sm:w-10">
                <Icon name={item.icon} size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-xl font-semibold leading-none">{item.value}</p>
                <p className="mt-1 truncate text-[11px] text-muted-foreground sm:text-xs">{item.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {health[0] && (
        <Card className="mb-5">
          <CardContent className="flex flex-wrap items-center gap-x-5 gap-y-2 p-3 md:p-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted/10 text-muted-foreground">
                <Icon name="database" size={17} />
              </span>
              <div>
                <p className="text-sm font-medium">Парсер Lalafo</p>
                <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Icon name="clock" size={11} />
                  {health[0].finished_at
                    ? formatDistanceToNow(new Date(health[0].finished_at), { addSuffix: true, locale: ru })
                    : "запускается"}
                </p>
              </div>
            </div>
            <span
              className={
                health[0].status === "ok"
                  ? "inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400"
                  : "inline-flex items-center gap-1 rounded-md bg-destructive/10 px-2 py-1 text-[11px] font-medium text-destructive"
              }
            >
              <Icon name={health[0].status === "ok" ? "check" : "x"} size={12} />
              {health[0].status === "ok" ? "Успешно" : health[0].status === "running" ? "Работает" : "Ошибка"}
            </span>
            {[
              ["Найдено", health[0].fetched],
              ["Новых", health[0].inserted],
              ["Дублей", health[0].duplicates],
              ["Ошибок", health[0].errors],
            ].map(([label, value]) => (
              <span key={String(label)} className="text-[11px] text-muted-foreground">
                {label}: <span className="font-medium text-foreground">{value}</span>
              </span>
            ))}
          </CardContent>
        </Card>
      )}

      <Card className="mb-5">
        <CardContent className="p-3 md:p-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <div className="relative min-w-0 flex-1">
              <Icon
                name="search"
                size={17}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Поиск по тексту, телефону, району..."
                className="pl-9"
              />
            </div>
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="h-10 min-w-[170px] rounded-xl border border-border bg-card px-3 text-sm"
            >
              <option value="">Все города</option>
              {cities.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="h-10 min-w-[170px] rounded-xl border border-border bg-card px-3 text-sm"
            >
              <option value="">Все категории</option>
              {categoriesInUse.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="mr-1 hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex">
              <Icon name="clock" size={14} />
              Период
            </span>
            {TIME_FILTERS.map((item) => (
              <Button
                key={item.label}
                variant={sinceMinutes === item.value ? "primary" : "secondary"}
                size="sm"
                onClick={() => setSinceMinutes(item.value)}
              >
                {item.label}
              </Button>
            ))}
            <span className="ml-auto hidden text-xs text-muted-foreground sm:block">
              Показано: <span className="font-medium text-foreground">{filtered.length}</span>
            </span>
          </div>
        </CardContent>
      </Card>

      {error && (
        <div className="mb-5 rounded-xl border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive">
          {error}
        </div>
      )}

      {loading && leads.length === 0 ? (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {[0, 1, 2, 3].map((i) => (
            <Card key={i}>
              <CardContent className="p-5">
                <div className="h-4 w-28 animate-pulse rounded bg-muted/20" />
                <div className="mt-4 h-3 w-full animate-pulse rounded bg-muted/20" />
                <div className="mt-2 h-3 w-4/5 animate-pulse rounded bg-muted/20" />
                <div className="mt-6 h-10 w-40 animate-pulse rounded bg-muted/20" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-muted/10 text-muted-foreground">
              <Icon name="inbox" size={24} />
            </div>
            <p className="font-medium">Лидов не найдено</p>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">
              Измените фильтры или запустите парсер, чтобы добавить новые заявки.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {filtered.map((lead) => {
            const contacts = lead.contacts || [];
            const published = lead.published_at || lead.created_at;
            return (
              <Card key={lead.id} className="flex flex-col">
                <CardContent className="flex flex-1 flex-col p-5">
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-brand/10 px-2 py-1 text-[11px] font-semibold text-brand">
                      <Icon name="globe" size={12} />
                      {sourceLabel(lead.source)}
                    </span>
                    {lead.category?.name && (
                      <span className="rounded-md bg-muted/10 px-2 py-1 text-[11px] font-medium text-muted-foreground">
                        {lead.category.name}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                      <Icon name="check" size={12} />
                      {Math.round(lead.score)}
                    </span>
                    <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                      <Icon name="clock" size={12} />
                      {published
                        ? formatDistanceToNow(new Date(published), { addSuffix: true, locale: ru })
                        : "время неизвестно"}
                    </span>
                  </div>

                  <Link
                    href={`/demand?id=${lead.legacy_listing_id || lead.id}`}
                    className="line-clamp-3 text-[15px] leading-6 hover:text-brand"
                  >
                    {lead.raw_text}
                  </Link>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <Icon name="pin" size={13} />
                      {[lead.city, lead.district].filter(Boolean).join(", ") || "Место не указано"}
                    </span>
                    {lead.geom && (
                      <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                        <Icon name="check" size={13} />
                        Координаты
                      </span>
                    )}
                  </div>

                  <div className="mt-4 space-y-2">
                    {contacts.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
                        Контакт не найден в объявлении
                      </div>
                    ) : (
                      contacts.map((contact) => {
                        const href = contactHref(contact);
                        return (
                          <div
                            key={`${contact.kind}:${contact.value}`}
                            className="flex items-center gap-2 rounded-lg bg-muted/10 px-3 py-2"
                          >
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-card text-muted-foreground">
                              <Icon name={contactIcon(contact.kind)} size={14} />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                                {contactLabel(contact.kind)}
                              </p>
                              <p className="truncate font-mono text-xs">{contact.value}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => copyContact(contact.value)}
                              className="rounded-md p-1.5 text-muted-foreground hover:bg-card hover:text-foreground"
                              aria-label={`Скопировать ${contact.value}`}
                            >
                              <Icon name={copied === contact.value ? "check" : "copy"} size={14} />
                            </button>
                            {href && (
                              <a
                                href={href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rounded-md p-1.5 text-muted-foreground hover:bg-card hover:text-foreground"
                                aria-label={`Открыть ${contactLabel(contact.kind)}`}
                              >
                                <Icon name="external" size={14} />
                              </a>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div className="mt-4 flex gap-2 border-t border-border pt-4">
                    <Link
                      href={`/demand?id=${lead.legacy_listing_id || lead.id}`}
                      className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-border bg-card px-3 text-sm font-medium transition-colors hover:bg-muted/50"
                    >
                      <Icon name="briefcase" size={15} />
                      Карточка
                    </Link>
                    {lead.url && (
                      <a
                        href={lead.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium transition-colors hover:bg-muted/50"
                      >
                        <Icon name="external" size={15} />
                        Источник
                      </a>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </main>
  );
}
