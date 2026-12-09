"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { ru } from "date-fns/locale";
import { getLeadDetail, updateLeadStatus } from "@/lib/api";
import type { Lead, LeadContact } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";

const sourceNames: Record<string, string> = {
  telegram: "Telegram",
  flru: "FL.ru",
};

function sourceLabel(source: string): string {
  return sourceNames[source] || source.toUpperCase();
}

function statusBadge(status: Lead["status"]): { label: string; variant: "success" | "warning" | "danger" | "primary" | "default" } {
  if (status === "qualified") return { label: "Готов к работе", variant: "success" };
  if (status === "needs_review") return { label: "На проверке", variant: "warning" };
  if (status === "archived") return { label: "Скрыт", variant: "default" };
  return { label: "Новый", variant: "primary" };
}

function contactIcon(kind: LeadContact["kind"]): IconName {
  if (kind === "phone") return "phone";
  if (kind === "telegram") return "send";
  if (kind === "whatsapp") return "message";
  return "mail";
}

function contactHref(contact: LeadContact): string | null {
  const value = contact.value.trim();
  if (contact.kind === "phone") return `tel:${value.replace(/[^\d+]/g, "")}`;
  if (contact.kind === "email") return `mailto:${value}`;
  if (contact.kind === "telegram") return /^https?:\/\//i.test(value) ? value : `https://t.me/${value.replace(/^@/, "")}`;
  if (contact.kind === "whatsapp") return `https://wa.me/${value.replace(/[^\d]/g, "")}`;
  return null;
}

export default function LeadPage() {
  const [lead, setLead] = useState<Lead | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const load = useCallback(async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await getLeadDetail(id);
      if (!data) {
        setError("Лид не найден или был удалён.");
        setLead(null);
      } else {
        setLead(data);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось загрузить лид");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("id");
    if (!id) {
      setLoading(false);
      setError("Не указан id лида.");
      return;
    }
    void load(id);
  }, [load]);

  const changeStatus = async (status: Lead["status"]) => {
    if (!lead || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      await updateLeadStatus(lead.id, status);
      setLead({ ...lead, status });
      setNotice(status === "archived" ? "Лид скрыт из ленты." : "Лид возвращён в ленту.");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Не удалось обновить статус");
    } finally {
      setBusy(false);
    }
  };

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
      window.setTimeout(() => setCopied(null), 1500);
    } catch {
      setNotice("Не удалось скопировать");
    }
  };

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-6 md:px-6">
        <div className="h-5 w-28 animate-pulse rounded bg-muted/20" />
        <div className="mt-4 h-40 animate-pulse rounded-xl bg-muted/10" />
      </main>
    );
  }

  if (error || !lead) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-6 md:px-6">
        <Link href="/" className="text-sm text-muted-foreground hover:text-foreground">
          ← Лента спроса
        </Link>
        <Card className="mt-4">
          <CardContent className="px-6 py-12 text-center">
            <p className="font-medium">Лид недоступен</p>
            <p className="mt-1 text-sm text-muted-foreground">{error || "Попробуйте открыть другой лид."}</p>
          </CardContent>
        </Card>
      </main>
    );
  }

  const status = statusBadge(lead.status);
  const published = lead.published_at || lead.created_at;
  const budget = lead.budget_text || [lead.budget_min, lead.budget_max].filter(Boolean).join(" – ") || null;

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6 md:px-6">
      <div className="flex items-center justify-between gap-3">
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          ← Лента спроса
        </Link>
        <div className="flex items-center gap-2">
          <Badge variant="outline">{sourceLabel(lead.source)}</Badge>
          <Badge variant={status.variant}>{status.label}</Badge>
        </div>
      </div>

      <Card className="mt-4">
        <CardContent className="p-5 md:p-6">
          <div className="flex flex-wrap items-center gap-2">
            {lead.digital_category?.name && <Badge variant="primary">{lead.digital_category.name}</Badge>}
            <Badge variant="success">Score {Math.round(lead.score)}</Badge>
            {lead.is_remote && <Badge variant="outline">Удалённо</Badge>}
            {published && (
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <Icon name="clock" size={12} />
                {formatDistanceToNow(new Date(published), { addSuffix: true, locale: ru })}
              </span>
            )}
          </div>

          <p className="mt-4 whitespace-pre-line text-[15px] leading-7">{lead.raw_text}</p>

          <div className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
            <div className="flex items-center gap-2 text-muted-foreground">
              <Icon name="globe" size={15} />
              {[lead.country, lead.city].filter(Boolean).join(", ") || "География не указана"}
            </div>
            <div className="flex items-center gap-2 text-muted-foreground">
              <Icon name="briefcase" size={15} />
              {budget ? `${budget} ${lead.currency || ""}`.trim() : "Бюджет не указан"}
            </div>
            <div className="flex items-center gap-2 text-muted-foreground">
              <Icon name="database" size={15} />
              {lead.source_kind || lead.source}
            </div>
            {lead.ai_confidence != null && (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Icon name="check" size={15} />
                Уверенность {Math.round(Number(lead.ai_confidence) * 100)}%
              </div>
            )}
          </div>

          {lead.skills && lead.skills.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Icon name="tags" size={14} className="text-muted-foreground" />
              {lead.skills.map((skill) => (
                <span key={skill} className="rounded-md bg-muted/10 px-2 py-1 text-xs text-muted-foreground">
                  {skill}
                </span>
              ))}
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-2">
            {lead.status === "archived" ? (
              <Button variant="secondary" onClick={() => changeStatus("qualified")} disabled={busy}>
                Вернуть в ленту
              </Button>
            ) : (
              <Button variant="secondary" onClick={() => changeStatus("archived")} disabled={busy}>
                Скрыть из ленты
              </Button>
            )}
            {lead.url && (
              <a
                href={lead.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-12 min-h-[44px] items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-medium hover:bg-muted/50"
              >
                <Icon name="external" size={16} />
                Открыть источник
              </a>
            )}
          </div>
          {notice && <p className="mt-3 text-sm text-muted-foreground">{notice}</p>}
        </CardContent>
      </Card>

      <Card className="mt-4">
        <CardContent className="p-5 md:p-6">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Контакты</h2>
          {lead.contacts.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">Контактов в объявлении нет.</p>
          ) : (
            <div className="mt-3 space-y-2">
              {lead.contacts.map((contact) => {
                const href = contactHref(contact);
                return (
                  <div
                    key={`${contact.kind}:${contact.value}`}
                    className="flex items-center gap-3 rounded-lg border border-border px-3 py-2"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted/10 text-muted-foreground">
                      <Icon name={contactIcon(contact.kind)} size={16} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{contact.kind}</p>
                      <p className="truncate font-mono text-sm">{contact.value}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copy(contact.value)}
                      className="rounded-lg px-2 py-1.5 text-xs text-muted-foreground hover:bg-muted/20"
                    >
                      {copied === contact.value ? "Скопировано" : "Копировать"}
                    </button>
                    {href && (
                      <a
                        href={href}
                        target={contact.kind === "phone" || contact.kind === "email" ? undefined : "_blank"}
                        rel="noreferrer"
                        className="rounded-lg bg-brand/10 px-3 py-1.5 text-xs font-medium text-brand hover:bg-brand/15"
                      >
                        Связаться
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {lead.ai_reason && <p className="mt-4 text-xs text-muted-foreground">{lead.ai_reason}</p>}
        </CardContent>
      </Card>
    </main>
  );
}
