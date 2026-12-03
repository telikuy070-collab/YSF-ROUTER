"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Separator } from "@/components/ui/Separator";
import { Avatar } from "@/components/ui/Avatar";
import { revealContacts, createDeal } from "@/lib/api";
import { formatDistanceToNow } from "date-fns";
import { ru } from "date-fns/locale";
import type { Listing } from "@/lib/types";

interface DemandDetailClientProps {
  initialDemand: Listing & { contacts: { kind: string; value: string; verified: boolean }[] };
}

export function DemandDetailClient({ initialDemand }: DemandDetailClientProps) {
  const [demand, setDemand] = useState(initialDemand);
  const [contacts, setContacts] = useState<{ kind: string; value: string; verified: boolean }[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [creatingDeal, setCreatingDeal] = useState(false);

  const timeAgo = demand.published_at
    ? formatDistanceToNow(new Date(demand.published_at), { addSuffix: true, locale: ru })
    : "время не указано";

  const locationParts = [demand.city, demand.district, demand.region?.name].filter(Boolean);

  async function handleRevealContacts() {
    setLoadingContacts(true);
    try {
      const data = await revealContacts(demand.id);
      setContacts(data);
    } catch (e) {
      console.error(e);
      alert("Не удалось получить контакты");
    } finally {
      setLoadingContacts(false);
    }
  }

  async function handleCreateDeal() {
    setCreatingDeal(true);
    try {
      await createDeal(demand.id);
      alert("Сделка создана! Перейдите в раздел «Сделки»");
    } catch (e) {
      console.error(e);
      alert("Ошибка при создании сделки");
    } finally {
      setCreatingDeal(false);
    }
  }

  return (
    <main className="flex-1 px-4 pt-4 pb-20 space-y-4">
      <Card>
        <CardContent className="p-4">
          <div className="flex items-start gap-3">
            <Avatar className="h-12 w-12 bg-brand/15">
              {demand.category?.name?.[0] || "📋"}
            </Avatar>
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap mb-2">
                <Badge variant="primary">{demand.category?.name || "Без категории"}</Badge>
                <Badge variant="success" className="capitalize">{demand.type}</Badge>
                {demand.is_nearby && <Badge variant="warning">Рядом</Badge>}
                {demand.is_remote && <Badge variant="default">На выезд</Badge>}
              </div>
              <p className="text-foreground whitespace-pre-wrap">{demand.raw_text}</p>
              <div className="mt-3 flex items-center gap-3 text-sm text-muted flex-wrap">
                <span className="flex items-center gap-1">📍 {locationParts.join(" / ") || "Город не указан"}</span>
                <span className="flex items-center gap-1">🕐 {timeAgo}</span>
                <span className="flex items-center gap-1">🔗 {demand.source}</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {demand.geom && (
        <Card>
          <CardHeader className="pb-2">
            <h3 className="font-medium">На карте</h3>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="aspect-video rounded-xl bg-muted/30 flex items-center justify-center text-muted">
              Карта (координаты: {demand.geom.coordinates[1].toFixed(4)}, {demand.geom.coordinates[0].toFixed(4)})
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-2">
          <h3 className="font-medium">Контакты</h3>
        </CardHeader>
        <CardContent className="pt-0 space-y-2">
          {contacts.length === 0 && !loadingContacts ? (
            <Button variant="secondary" className="w-full" onClick={handleRevealContacts} disabled={loadingContacts}>
              {loadingContacts ? "Загрузка..." : "Показать контакты"}
            </Button>
          ) : (
            <>
              {contacts.map((c, i) => (
                <div key={i} className="flex items-center justify-between p-3 rounded-xl bg-muted/30">
                  <div className="flex items-center gap-3">
                    <span className="text-xl">
                      {c.kind === "phone" && "📞"}
                      {c.kind === "telegram" && "💬"}
                      {c.kind === "whatsapp" && "🟢"}
                      {c.kind === "email" && "✉️"}
                    </span>
                    <div>
                      <p className="font-mono text-sm">{c.value}</p>
                      <p className="text-xs text-muted">{c.kind} {c.verified ? "✓" : ""}</p>
                    </div>
                  </div>
                </div>
              ))}
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-4">
          <div className="flex gap-2">
            <Button variant="primary" className="flex-1" onClick={handleCreateDeal} disabled={creatingDeal}>
              {creatingDeal ? "Создание..." : "Создать сделку"}
            </Button>
            <Button variant="secondary" className="flex-1" onClick={() => window.open(demand.url, "_blank")}>
              Открыть источник
            </Button>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}