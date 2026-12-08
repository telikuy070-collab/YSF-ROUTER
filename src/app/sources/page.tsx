"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSupabase } from "@/components/SupabaseProvider";
import { useToast } from "@/components/Toast";
import { formatDistanceToNow } from "date-fns";
import { ru } from "date-fns/locale";
import { getSources, getParserHealth, updateSource } from "@/lib/api";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { Switch } from "@/components/ui/Switch";
import { Icon } from "@/components/ui/Icon";
import { Badge } from "@/components/ui/Badge";
import { Separator } from "@/components/ui/Separator";
import type { Source, CrawlRun } from "@/lib/types";

function kindLabel(kind: Source["kind"]) {
  if (kind === "telegram") return "Userbot";
  if (kind === "api") return "API";
  return "Web";
}

function statusBadge(status: Source["status"]) {
  const variants: Record<Source["status"], "default" | "primary" | "success" | "warning" | "danger"> = {
    active: "success",
    paused: "warning",
    error: "danger",
    disabled: "default",
  };
  const labels: Record<Source["status"], string> = {
    active: "Активен",
    paused: "Пауза",
    error: "Ошибка",
    disabled: "Отключен",
  };
  return (
    <Badge variant={variants[status]} className="text-xs">
      {labels[status]}
    </Badge>
  );
}

export default function SourcesPage() {
  const supabase = useSupabase();
  const { addToast } = useToast();
  const [sources, setSources] = useState<Source[]>([]);
  const [runs, setRuns] = useState<CrawlRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [runDetails, setRunDetails] = useState<Record<string, CrawlRun[]>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sourcesData, runsData] = await Promise.all([getSources(), getParserHealth()]);
      setSources(sourcesData);
      setRuns(runsData);

      // Group runs by source_key
      const grouped: Record<string, CrawlRun[]> = {};
      for (const run of runsData) {
        const key = run.source_key || run.source;
        if (!grouped[key]) grouped[key] = [];
        grouped[key].push(run);
      }
      setRunDetails(grouped);
    } catch (e) {
      addToast(e instanceof Error ? e.message : "Не удалось загрузить источники", "error");
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleEnabled = async (source: Source) => {
    setSaving(source.key);
    try {
      await updateSource(source.key, { enabled: !source.enabled, status: !source.enabled ? "active" : "disabled" });
      setSources((prev) => prev.map((s) => (s.key === source.key ? { ...s, enabled: !s.enabled, status: !s.enabled ? "active" : "disabled" } : s)));
      addToast(source.enabled ? "Источник отключен" : "Источник включен", "success");
    } catch (e) {
      addToast(e instanceof Error ? e.message : "Ошибка переключения", "error");
    } finally {
      setSaving(null);
    }
  };

  const requestRun = async (sourceKey: string) => {
    try {
      await supabase.from("parser_settings").update({ run_requested: true, run_requested_at: new Date().toISOString() }).eq("id", 1);
      addToast("Запуск запрошен: воркер подхватит его в ближайшем цикле", "success");
    } catch (e) {
      addToast(e instanceof Error ? e.message : "Ошибка запроса запуска", "error");
    }
  };

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 md:px-6 md:py-8">
        <div className="flex items-center justify-center h-40">
          <div className="animate-spin rounded-full h-8 w-8 border-2 border-brand border-t-transparent" />
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 md:px-6 md:py-8">
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Источники</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Управление адаптерами сбора спроса. Включайте источники, следите за здоровьем, запрашивайте запуски.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={load} disabled={loading}>
          <Icon name="refresh" size={16} className={loading ? "animate-spin" : undefined} />
          Обновить
        </Button>
      </div>

      {sources.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center px-6 py-16 text-center">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-muted/10 text-muted-foreground">
              <Icon name="database" size={24} />
            </div>
            <p className="font-medium">Источников не настроено</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {sources.map((source) => (
            <Card key={source.key}>
              <CardContent className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand">
                      <Icon name={source.kind === "telegram" ? "send" : source.kind === "api" ? "database" : "globe"} size={18} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-medium truncate">{source.name}</h3>
                        <Badge variant="outline" className="text-xs">{source.key}</Badge>
                        <Badge variant="outline" className="text-xs">{kindLabel(source.kind)}</Badge>
                        {source.config.archived ? (
                          <Badge variant="default" className="text-xs">Архив</Badge>
                        ) : null}
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground truncate">
                        {[
                          source.config.base_url,
                          source.config.chats_table,
                          "Без описания",
                        ].find((v) => v != null) as string | undefined}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
<Switch
  checked={source.enabled}
  onChange={() => toggleEnabled(source)}
  disabled={saving === source.key}
  aria-label={source.enabled ? "Отключить источник" : "Включить источник"}
/>
                    {saving === source.key && <div className="animate-spin rounded-full h-5 w-5 border-2 border-brand border-t-transparent" />}
                  </div>
                </div>

                <Separator />

                <div className="grid gap-4 md:grid-cols-4 text-sm">
                  <div>
                    <p className="text-xs text-muted-foreground">Статус</p>
                    <p className="font-medium">{source.status}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Последний запуск</p>
                    <p className="font-medium">
                      {source.last_run_at
                        ? formatDistanceToNow(new Date(source.last_run_at), { addSuffix: true, locale: ru })
                        : "Никогда"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Ошибка</p>
                    <p className="font-medium text-destructive truncate max-w-xs">{source.last_error || "—"}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Действия</p>
                    <div className="flex gap-2">
                      <Button variant="secondary" size="sm" onClick={() => requestRun(source.key)} disabled={!source.enabled || source.config.archived as boolean}>
                        <Icon name="refresh" size={14} />
                        Запуск
                      </Button>
                    </div>
                  </div>
                </div>

                {runDetails[source.key] && runDetails[source.key].length > 0 && (
                  <div className="mt-4 border-t border-border pt-4">
                    <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Последние запуски</p>
                    <div className="space-y-1 text-xs">
                      {runDetails[source.key].slice(0, 5).map((run) => (
                        <div key={run.id} className="flex flex-wrap items-center justify-between gap-2">
                          <span className={run.status === "ok" ? "text-emerald-600" : run.status === "running" ? "text-brand" : "text-destructive"}>
                            {run.status === "running" ? "Выполняется" : run.status === "ok" ? "Успешно" : "Ошибка"}
                          </span>
                          <span className="text-muted-foreground">
                            найдено {run.fetched} · новых {run.inserted} · дублей {run.duplicates} · ошибок {run.errors}
                          </span>
                          <span className="text-muted-foreground">
                            {run.finished_at
                              ? formatDistanceToNow(new Date(run.finished_at), { addSuffix: true, locale: ru })
                              : "в процессе"}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </main>
  );
}