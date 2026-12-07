"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { ru } from "date-fns/locale";
import { getLeads } from "@/lib/api";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Icon } from "@/components/ui/Icon";
import type { Lead } from "@/lib/types";

export default function TelegramPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setLeads(await getLeads({ limit: 300, source: "telegram" }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось загрузить Telegram-лиды");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return leads;
    return leads.filter((lead) =>
      `${lead.raw_text} ${lead.city || ""} ${lead.district || ""}`.toLowerCase().includes(needle)
    );
  }, [leads, search]);

  const withPhone = leads.filter((lead) => (lead.contacts || []).some((c) => c.kind === "phone")).length;

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 md:px-6 md:py-8">
      <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            <Icon name="send" size={14} />
            Userbot source
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight md:text-3xl">Telegram-лиды</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Отдельный поток из групп и каналов. Не смешивается с Lalafo.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={load} disabled={loading}>
            <Icon name="refresh" size={16} className={loading ? "animate-spin" : undefined} />
            Обновить
          </Button>
          <Link
            href="/settings"
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-card px-3 text-sm font-medium hover:bg-muted/50"
          >
            <Icon name="settings" size={16} />
            Настройки источника
          </Link>
        </div>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3">
        {[
          ["Лидов", leads.length],
          ["С телефоном", withPhone],
          ["Городов", new Set(leads.map((l) => l.city).filter(Boolean)).size],
        ].map(([label, value]) => (
          <Card key={String(label)}>
            <CardContent className="p-4">
              <p className="text-xl font-semibold">{value}</p>
              <p className="mt-1 text-xs text-muted-foreground">{label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="mb-5">
        <CardContent className="p-3 md:p-4">
          <div className="relative">
            <Icon
              name="search"
              size={17}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск по тексту, городу, району..."
              className="pl-9"
            />
          </div>
        </CardContent>
      </Card>

      {error && (
        <div className="mb-5 rounded-xl border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <Card key={i}>
              <CardContent className="p-5">
                <div className="h-4 w-28 animate-pulse rounded bg-muted/20" />
                <div className="mt-4 h-3 w-full animate-pulse rounded bg-muted/20" />
                <div className="mt-2 h-3 w-4/5 animate-pulse rounded bg-muted/20" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center px-6 py-16 text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-muted/10 text-muted-foreground">
              <Icon name="send" size={24} />
            </div>
            <p className="font-medium">Telegram-лидов пока нет</p>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              Запустите userbot из настроек или добавьте его как обычного участника в нужные группы. Админ-права не нужны.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {filtered.map((lead) => {
            const contacts = lead.contacts || [];
            const published = lead.published_at || lead.created_at;
            return (
              <Card key={lead.id}>
                <CardContent className="flex h-full flex-col p-5">
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-sky-500/10 px-2 py-1 text-[11px] font-semibold text-sky-600">
                      Telegram
                    </span>
                    {lead.category?.name && (
                      <span className="rounded-md bg-muted/10 px-2 py-1 text-[11px] text-muted-foreground">
                        {lead.category.name}
                      </span>
                    )}
                    <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                      <Icon name="clock" size={12} />
                      {published
                        ? formatDistanceToNow(new Date(published), { addSuffix: true, locale: ru })
                        : "время неизвестно"}
                    </span>
                  </div>
                  <Link href={`/demand?id=${lead.legacy_listing_id || lead.id}`} className="line-clamp-4 text-[15px] leading-6 hover:text-brand">
                    {lead.raw_text}
                  </Link>
                  <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Icon name="pin" size={13} />
                    {[lead.city, lead.district].filter(Boolean).join(", ") || "Место не указано"}
                  </p>
                  <div className="mt-4 space-y-2">
                    {contacts.length === 0 ? (
                      <p className="text-xs text-muted-foreground">Контактов в сообщении нет</p>
                    ) : (
                      contacts.slice(0, 3).map((contact) => (
                        <div key={`${contact.kind}:${contact.value}`} className="flex items-center gap-2 text-xs">
                          <Icon
                            name={
                              contact.kind === "phone"
                                ? "phone"
                                : contact.kind === "telegram"
                                  ? "send"
                                  : contact.kind === "whatsapp"
                                    ? "message"
                                    : "mail"
                            }
                            size={14}
                            className="text-muted-foreground"
                          />
                          <span className="truncate font-mono">{contact.value}</span>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="mt-auto flex gap-2 border-t border-border pt-4">
                    <Link
                      href={`/demand?id=${lead.legacy_listing_id || lead.id}`}
                      className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-border bg-card px-3 text-sm font-medium hover:bg-muted/50"
                    >
                      Карточка
                    </Link>
                    {lead.url && (
                      <a
                        href={lead.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium hover:bg-muted/50"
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
