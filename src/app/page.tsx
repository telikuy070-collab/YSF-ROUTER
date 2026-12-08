"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { ru } from "date-fns/locale";
import { useAuth } from "@/components/AuthProvider";
import { getLeads, getParserHealth, getDigitalCategories } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Icon } from "@/components/ui/Icon";
import { Badge } from "@/components/ui/Badge";
import type { CrawlRun, Lead, LeadContact, DigitalCategory } from "@/lib/types";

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

function sourceColor(source: string) {
  const colors: Record<string, string> = {
    telegram: "bg-sky-500/10 text-sky-600",
    kwork: "bg-amber-500/10 text-amber-600",
    flru: "bg-orange-500/10 text-orange-600",
    habr_freelance: "bg-violet-500/10 text-violet-600",
    weblancer: "bg-emerald-500/10 text-emerald-600",
    freelancehunt: "bg-blue-500/10 text-blue-600",
    hhru: "bg-indigo-500/10 text-indigo-600",
  };
  return colors[source] || "bg-brand/10 text-brand";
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
  const [digitalCategories, setDigitalCategories] = useState<DigitalCategory[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [source, setSource] = useState("");
  const [digitalCategoryId, setDigitalCategoryId] = useState("");
  const [country, setCountry] = useState("");
  const [language, setLanguage] = useState("");
  const [hasBudget, setHasBudget] = useState(false);
  const [isRemote, setIsRemote] = useState(true);
  const [sinceMinutes, setSinceMinutes] = useState<number | undefined>();
  const [copied, setCopied] = useState<string | null>(null);
  const [now, setNow] = useState(0);

  const loadLeads = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [data, healthData, catsData] = await Promise.all([
        getLeads({ limit: 200, source: source || undefined, excludeSource: "telegram", digitalCategoryId: digitalCategoryId ? Number(digitalCategoryId) : undefined, country: country || undefined, language: language || undefined, hasBudget, isRemote }),
        getParserHealth(),
        getDigitalCategories(),
      ]);
      setLeads(data);
      setHealth(healthData);
      setDigitalCategories(catsData);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось загрузить лиды");
    } finally {
      setLoading(false);
    }
  }, [user, source, digitalCategoryId, country, language, hasBudget, isRemote]);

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
    () => [...new Set(leads.map((l) => l.country || l.city).filter((v): v is string => Boolean(v)))].sort(),
    [leads]
  );

  const languagesInUse = useMemo(
    () => [...new Set(leads.map((l) => l.language).filter((v): v is string => Boolean(v)))].sort(),
    [leads]
  );

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const since = sinceMinutes && now ? now - sinceMinutes * 60000 : null;
    return leads.filter((lead) => {
      if (source && lead.source !== source) return false;
      if (digitalCategoryId && String(lead.digital_category_id) !== digitalCategoryId) return false;
      if (country && (lead.country || lead.city) !== country) return false;
      if (language && lead.language !== language) return false;
      if (hasBudget && !lead.budget_min && !lead.budget_max) return false;
      if (since) {
        const at = lead.published_at ? new Date(lead.published_at).getTime() : 0;
        if (at < since) return false;
      }
      if (!needle) return true;
      const contacts = (lead.contacts || []).map((c) => c.value).join(" ");
      return `${lead.raw_text} ${lead.city || ""} ${lead.district || ""} ${contacts}`.toLowerCase().includes(needle);
    });
  }, [leads, search, source, digitalCategoryId, country, language, hasBudget, sinceMinutes, now]);

  const stats = useMemo(() => {
    const withContacts = leads.filter((l) => (l.contacts || []).length > 0).length;
    const withPhone = leads.filter((l) => (l.contacts || []).some((c) => c.kind === "phone")).length;
    const withBudget = leads.filter((l) => l.budget_min || l.budget_max).length;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const fresh = leads.filter((l) => l.published_at && new Date(l.published_at) >= today).length;
    return [
      { label: "Всего лидов", value: leads.length, icon: "inbox" as const },
      { label: "С телефоном", value: withPhone, icon: "phone" as const },
      { label: "С контактами", value: withContacts, icon: "user" as const },
      { label: "С бюджетом", value: withBudget, icon: "briefcase" as const },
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
    const header = ["id", "source", "url", "intent", "score", "status", "country", "city", "digital_category", "budget_min", "budget_max", "currency", "is_remote", "skills", "phone", "telegram", "whatsapp", "email", "text"];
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
          lead.country || lead.city || "",
          lead.city || "",
          lead.digital_category?.name || "",
          lead.budget_min ?? "",
          lead.budget_max ?? "",
          lead.currency || "",
          lead.is_remote ? "true" : "false",
          lead.skills?.join("; ") || "",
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
            Свежий цифровой спрос: сайты, боты, ИИ, CRM, дизайн, маркетинг, SEO, контент, аналитика, no-code, DevOps, поддержка.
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

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-5">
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

      {health.length > 0 && (
        <Card className="mb-5">
          <CardContent className="flex flex-wrap items-center gap-x-5 gap-y-2 p-3 md:p-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted/10 text-muted-foreground">
                <Icon name="database" size={17} />
              </span>
              <div>
                <p className="text-sm font-medium">Здоровье источников</p>
                <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Icon name="clock" size={11} />
                  {health[0].finished_at
                    ? formatDistanceToNow(new Date(health[0].finished_at), { addSuffix: true, locale: ru })
                    : "проверка..."}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {health.slice(0, 5).map((h) => (
                <span key={h.source_key || h.source} className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium ${
                  h.status === "ok"
                    ? "bg-emerald-500/10 text-emerald-600"
                    : h.status === "running"
                    ? "bg-brand/10 text-brand"
                    : "bg-destructive/10 text-destructive"
                }`}>
                  <Icon name={h.status === "ok" ? "check" : h.status === "running" ? "refresh" : "x"} size={12} />
                  {sourceLabel(h.source_key || h.source)}: {h.status === "ok" ? "ОК" : h.status === "running" ? "..." : "Ошибка"}
                </span>
              ))}
            </div>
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
                placeholder="Поиск по тексту, телефону, навыкам..."
                className="pl-9"
              />
            </div>
            <select
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="h-10 min-w-[150px] rounded-xl border border-border bg-card px-3 text-sm"
            >
              <option value="">Все источники</option>
              <option value="telegram">Telegram</option>
              <option value="kwork">Kwork</option>
              <option value="flru">FL.ru</option>
              <option value="habr_freelance">Habr Freelance</option>
              <option value="weblancer">Weblancer</option>
              <option value="freelancehunt">Freelancehunt</option>
              <option value="hhru">hh.ru</option>
            </select>
            <select
              value={digitalCategoryId}
              onChange={(e) => setDigitalCategoryId(e.target.value)}
              className="h-10 min-w-[200px] rounded-xl border border-border bg-card px-3 text-sm"
            >
              <option value="">Все цифровые категории</option>
              {digitalCategories
                .filter((c) => !c.parent_id)
                .map((cat) => (
                  <optgroup key={cat.id} label={cat.name}>
                    {digitalCategories.filter((c) => c.parent_id === cat.id).map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        — {sub.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
            </select>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <select
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="h-10 min-w-[150px] rounded-xl border border-border bg-card px-3 text-sm"
            >
              <option value="">Все страны</option>
              {cities.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="h-10 min-w-[150px] rounded-xl border border-border bg-card px-3 text-sm"
            >
              <option value="">Все языки</option>
              {languagesInUse.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={hasBudget}
                onChange={(e) => setHasBudget(e.target.checked)}
                className="rounded border-border"
              />
              Есть бюджет
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={isRemote}
                onChange={(e) => setIsRemote(e.target.checked)}
                className="rounded border-border"
              />
              Удаленная
            </label>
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
              Измените фильтры или запустите парсеры на странице «Источники», чтобы добавить новые заявки.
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
                    <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-semibold ${sourceColor(lead.source)}`}>
                      <Icon name={lead.source === "telegram" ? "send" : "globe"} size={12} />
                      {sourceLabel(lead.source)}
                    </span>
                    {lead.digital_category?.name && (
                      <span className="rounded-md bg-muted/10 px-2 py-1 text-[11px] font-medium text-muted-foreground">
                        {lead.digital_category.name}
                      </span>
                    )}
                    {lead.category?.name && (
                      <span className="rounded-md bg-muted/10 px-2 py-1 text-[11px] text-muted-foreground">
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
                      {lead.country ? `${lead.country}` : ""}{lead.country && lead.city ? ", " : ""}{lead.city || "Страна/город не указаны"}
                    </span>
                    {lead.is_remote && (
                      <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                        <Icon name="check" size={13} />
                        Удаленная
                      </span>
                    )}
                    {(lead.budget_min || lead.budget_max) && (
                      <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                        <Icon name="briefcase" size={13} />
                        {lead.budget_min ? `${lead.budget_min}` : ""}{lead.budget_min && lead.budget_max ? "–" : ""}{lead.budget_max ? `${lead.budget_max}` : ""} {lead.currency || ""}
                      </span>
                    )}
                    {lead.skills && lead.skills.length > 0 && (
                      <span className="inline-flex items-center gap-1.5">
                        <Icon name="tags" size={13} />
                        {lead.skills.slice(0, 3).join(", ")}{lead.skills.length > 3 ? ` +${lead.skills.length - 3}` : ""}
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