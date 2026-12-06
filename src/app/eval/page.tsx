"use client";

import { useCallback, useEffect, useState } from "react";
import { getCategories, getLabelQueue, getLabelStats, saveLeadLabel } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import type { Category, LabelCandidate, LabelStats } from "@/lib/types";

const LABELS: { value: LabelCandidate["intent"]; label: string; variant: "primary" | "secondary" | "danger" }[] = [
  { value: "demand", label: "Спрос", variant: "primary" },
  { value: "supply", label: "Предложение", variant: "secondary" },
  { value: "spam", label: "Спам", variant: "danger" },
  { value: "ambiguous", label: "Непонятно", variant: "secondary" },
];

const HOTKEYS: Record<string, LabelCandidate["intent"]> = {
  "1": "demand",
  "2": "supply",
  "3": "spam",
  "4": "ambiguous",
};

export default function LabelPage() {
  const [queue, setQueue] = useState<LabelCandidate[]>([]);
  const [stats, setStats] = useState<LabelStats>({ total: 0, owner_labeled: 0, bootstrap_labeled: 0 });
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryGold, setCategoryGold] = useState("");
  const [lowConfidence, setLowConfidence] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [nextQueue, nextStats] = await Promise.all([getLabelQueue(300, lowConfidence), getLabelStats()]);
      setQueue(nextQueue);
      setStats(nextStats);
      setCategoryGold("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось загрузить очередь");
    } finally {
      setLoading(false);
    }
  }, [lowConfidence]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    getCategories()
      .then(setCategories)
      .catch(() => setCategories([]));
  }, []);

  async function label(intent: LabelCandidate["intent"]) {
    const current = queue[0];
    if (!current || saving) return;
    setSaving(true);
    setError(null);
    try {
      await saveLeadLabel(current.id, intent, categoryGold ? Number(categoryGold) : null);
      setQueue((items) => items.slice(1));
      setCategoryGold("");
      const nextStats = await getLabelStats();
      setStats(nextStats);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось сохранить разметку");
    } finally {
      setSaving(false);
    }
  }

  function skip() {
    setCategoryGold("");
    setQueue((items) => (items.length > 1 ? [...items.slice(1), items[0]] : items));
  }

  const current = queue[0];
  const progress = stats.total > 0 ? Math.min(100, Math.round((stats.owner_labeled / stats.total) * 100)) : 0;

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      const intent = HOTKEYS[event.key];
      if (intent) {
        event.preventDefault();
        label(intent);
      } else if (event.key === "s" || event.key === "S") {
        event.preventDefault();
        skip();
      } else if (event.key === "r" || event.key === "R") {
        event.preventDefault();
        load();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [queue, saving, categoryGold, load]);

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-5 md:px-6 md:py-8">
      <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            <Icon name="tags" size={14} />
            Golden set
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight md:text-3xl">Разметка лидов</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Быстрая ручная проверка. Разметка сохраняется только для владельца.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={load} disabled={loading}>
          <Icon name="refresh" size={16} className={loading ? "animate-spin" : undefined} />
          Обновить
        </Button>
      </div>

      <Card className="mb-5">
        <CardContent className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <span className="font-medium">
              {stats.owner_labeled} / {stats.total} размечено
            </span>
            <span className="text-xs text-muted-foreground">
              bootstrap: {stats.bootstrap_labeled} · в очереди: {queue.length}
            </span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted/20">
            <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${progress}%` }} />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              variant={lowConfidence ? "primary" : "secondary"}
              size="sm"
              onClick={() => setLowConfidence((value) => !value)}
            >
              <Icon name="filter" size={14} />
              Только низкая уверенность
            </Button>
            <span className="text-[11px] text-muted-foreground">
              Горячие клавиши: 1 спрос · 2 предложение · 3 спам · 4 непонятно · S пропустить · R обновить
            </span>
          </div>
        </CardContent>
      </Card>

      {error && (
        <div className="mb-5 rounded-xl border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive">
          {error}
        </div>
      )}

      {loading ? (
        <Card>
          <CardContent className="p-6">
            <div className="h-4 w-40 animate-pulse rounded bg-muted/20" />
            <div className="mt-4 h-3 w-full animate-pulse rounded bg-muted/20" />
            <div className="mt-2 h-3 w-4/5 animate-pulse rounded bg-muted/20" />
          </CardContent>
        </Card>
      ) : !current ? (
        <Card>
          <CardContent className="flex flex-col items-center px-6 py-16 text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600">
              <Icon name="check" size={24} />
            </div>
            <p className="font-medium">Очередь разметки пуста</p>
            <p className="mt-1 text-sm text-muted-foreground">Запустите парсер или обновите очередь.</p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-5 md:p-6">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-brand/10 px-2 py-1 text-[11px] font-semibold text-brand">
                {current.source}
              </span>
              <span className="rounded-md bg-muted/10 px-2 py-1 text-[11px] text-muted-foreground">
                сейчас: {current.intent} · {Math.round(current.intent_confidence * 100)}%
              </span>
              {current.category_name && (
                <span className="rounded-md bg-muted/10 px-2 py-1 text-[11px] text-muted-foreground">
                  {current.category_name}
                </span>
              )}
              {current.city && (
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <Icon name="pin" size={12} />
                  {current.city}
                </span>
              )}
              {current.has_phone && (
                <span className="inline-flex items-center gap-1 text-xs text-emerald-600">
                  <Icon name="phone" size={12} />
                  телефон
                </span>
              )}
              {current.has_location && (
                <span className="inline-flex items-center gap-1 text-xs text-emerald-600">
                  <Icon name="check" size={12} />
                  гео
                </span>
              )}
            </div>

            <p className="whitespace-pre-wrap text-[15px] leading-7">{current.raw_text}</p>

            <div className="mt-5">
              <label className="mb-1.5 block text-[11px] uppercase tracking-wide text-muted-foreground">
                Категория golden (опционально)
              </label>
              <select
                value={categoryGold}
                onChange={(e) => setCategoryGold(e.target.value)}
                className="h-10 w-full max-w-xs rounded-xl border border-border bg-card px-3 text-sm"
              >
                <option value="">Не проставлять</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-6 flex flex-wrap gap-2 border-t border-border pt-4">
              {LABELS.map((item, index) => (
                <Button
                  key={item.value}
                  variant={item.variant}
                  size="sm"
                  onClick={() => label(item.value)}
                  disabled={saving}
                >
                  {index + 1}. {item.label}
                </Button>
              ))}
              <Button variant="ghost" size="sm" onClick={skip} disabled={saving}>
                <Icon name="refresh" size={15} />
                Пропустить
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </main>
  );
}
