"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSupabase } from "@/components/SupabaseProvider";
import { useToast } from "@/components/Toast";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { ru } from "date-fns/locale";
import { getLeads } from "@/lib/api";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Icon } from "@/components/ui/Icon";
import type { Lead } from "@/lib/types";

function sourceLabel(source: string) {
  if (!source) return "Источник";
  return source.charAt(0).toUpperCase() + source.slice(1);
}

export default function TelegramPage() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const supabase = useSupabase();
  const { addToast } = useToast();
  const [chats, setChats] = useState<Array<{ id: number; chat_ref: string; title: string | null; enabled: boolean; status: string; last_error: string | null; last_message_at: string | null }>>([]);
  const [chatRef, setChatRef] = useState("");
  const [chatSaving, setChatSaving] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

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

  const loadChats = useCallback(async () => {
    const { data, error } = await supabase
      .from("telegram_chats")
      .select("id, chat_ref, title, enabled, status, last_error, last_message_at")
      .order("created_at", { ascending: false });
    if (error) {
      addToast(error.message, "error");
      return;
    }
    setChats(data || []);
  }, [supabase, addToast]);

  useEffect(() => {
    load();
    loadChats();
  }, [load, loadChats]);

  async function addChat(event: React.FormEvent) {
    event.preventDefault();
    const raw = chatRef.trim();
    if (!raw) return;
    const cleaned = raw.replace(/^https?:\/\/t\.me\//i, "").replace(/^@/, "").replace(/\/$/, "");
    const ref = /^-?\d+$/.test(cleaned) ? cleaned : `@${cleaned}`;
    setChatSaving(true);
    try {
      const { error } = await supabase.from("telegram_chats").upsert(
        { chat_ref: ref, status: "pending", enabled: true, updated_at: new Date().toISOString() },
        { onConflict: "chat_ref" }
      );
      if (error) throw error;
      setChatRef("");
      addToast("Чат добавлен. Userbot подключит его при следующей синхронизации", "success");
      await loadChats();
    } catch (e) {
      addToast(e instanceof Error ? e.message : "Не удалось добавить чат", "error");
    } finally {
      setChatSaving(false);
    }
  }

  async function toggleChat(chat: (typeof chats)[number]) {
    const enabled = !chat.enabled;
    const { error } = await supabase
      .from("telegram_chats")
      .update({ enabled, status: enabled ? "pending" : "disabled", updated_at: new Date().toISOString() })
      .eq("id", chat.id);
    if (error) return addToast(error.message, "error");
    await loadChats();
  }

  async function removeChat(chat: (typeof chats)[number]) {
    if (!window.confirm(`Удалить чат ${chat.chat_ref}?`)) return;
    const { error } = await supabase.from("telegram_chats").delete().eq("id", chat.id);
    if (error) return addToast(error.message, "error");
    addToast("Чат удалён", "success");
    await loadChats();
  }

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
    for (const lead of leads) {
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
    link.download = `ysf-telegram-leads-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return leads;
    return leads.filter((lead) =>
      `${lead.raw_text} ${lead.city || ""} ${lead.district || ""}`.toLowerCase().includes(needle)
    );
  }, [leads, search]);

  const withPhone = leads.filter((lead) => (lead.contacts || []).some((c) => c.kind === "phone")).length;
  const citiesCount = new Set(leads.map((l) => l.city).filter(Boolean)).size;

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
          <Button variant="secondary" size="sm" onClick={exportCsv}>
            <Icon name="download" size={16} />
            CSV
          </Button>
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

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ["Лидов (Telegram)", leads.length],
          ["С телефоном", withPhone],
          ["Городов", citiesCount],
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
        <CardContent className="space-y-4 p-4">
          <div>
            <h2 className="font-medium">Чаты userbot</h2>
            <p className="text-xs text-muted-foreground">
              Добавь @username, ссылку t.me или числовой id. Аккаунт userbot должен быть участником чата.
            </p>
          </div>
          <form onSubmit={addChat} className="flex flex-col gap-2 sm:flex-row">
            <Input
              value={chatRef}
              onChange={(e) => setChatRef(e.target.value)}
              placeholder="@group, https://t.me/channel или -100..."
              className="flex-1"
            />
            <Button type="submit" disabled={!chatRef.trim() || chatSaving}>
              <Icon name="send" size={15} />
              {chatSaving ? "Добавление..." : "Добавить чат"}
            </Button>
          </form>

          {chats.length === 0 ? (
            <p className="text-xs text-muted-foreground">Чатов пока нет.</p>
          ) : (
            <div className="space-y-2">
              {chats.map((chat) => (
                <div key={chat.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-muted/10 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{chat.title || chat.chat_ref}</p>
                    <p className="truncate text-[11px] text-muted-foreground">{chat.chat_ref}</p>
                    {chat.last_error && <p className="truncate text-[11px] text-destructive">{chat.last_error}</p>}
                  </div>
                  <span
                    className={
                      chat.status === "active"
                        ? "rounded-md bg-emerald-500/10 px-2 py-1 text-[10px] text-emerald-600"
                        : chat.status === "error"
                        ? "rounded-md bg-destructive/10 px-2 py-1 text-[10px] text-destructive"
                        : "rounded-md bg-muted/10 px-2 py-1 text-[10px] text-muted-foreground"
                    }
                  >
                    {chat.status}
                  </span>
                  <Button variant="ghost" size="sm" onClick={() => toggleChat(chat)}>
                    {chat.enabled ? "Пауза" : "Включить"}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => removeChat(chat)}>
                    Удалить
                  </Button>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-lg border border-border bg-muted/10 p-3 text-xs leading-6 text-muted-foreground">
            <p className="font-medium text-foreground">Подключение userbot</p>
            <p>1. `npm run telegram:login` — API ID/hash, телефон, код, 2FA.</p>
            <p>2. `npm run telegram:watch` — слушает добавленные чаты.</p>
            <p>3. Админ-права не нужны; аккаунт должен быть участником.</p>
          </div>
        </CardContent>
      </Card>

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
                          <button
                            type="button"
                            onClick={() => copyContact(contact.value)}
                            className="rounded-md p-1 text-muted-foreground hover:bg-card hover:text-foreground"
                            aria-label={`Скопировать ${contact.value}`}
                          >
                            <Icon name={copied === contact.value ? "check" : "copy"} size={12} />
                          </button>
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