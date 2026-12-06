"use client";

import { useState, useEffect, useCallback } from "react";
import { getMyDeals, updateDealStatus, revealContacts } from "@/lib/api";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Separator } from "@/components/ui/Separator";
import { Icon } from "@/components/ui/Icon";
import { formatDistanceToNow } from "date-fns";
import { ru } from "date-fns/locale";
import { useToast } from "@/components/Toast";
import type { Deal } from "@/lib/types";

const statusLabels: Record<string, string> = {
  proposed: "Предложено",
  confirmed: "Подтверждено",
  closed: "Закрыто",
};

const statusVariants: Record<string, "default" | "primary" | "success" | "warning" | "danger"> = {
  proposed: "warning",
  confirmed: "primary",
  closed: "default",
};

const nextStatus: Record<string, string> = {
  proposed: "confirmed",
  confirmed: "closed",
};

interface Contact {
  kind: string;
  value: string;
  verified: boolean;
}

export default function DealsPage() {
  const [deals, setDeals] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(true);
  const [showContactsFor, setShowContactsFor] = useState<string | null>(null);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const { addToast } = useToast();

  const loadDeals = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getMyDeals();
      setDeals(data);
    } catch (e) {
      console.error(e);
      addToast("Ошибка загрузки сделок", "error");
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadDeals();
  }, [loadDeals]);

  const handleStatusUpdate = async (dealId: string, newStatus: Deal["status"]) => {
    try {
      await updateDealStatus(dealId, newStatus);
      setDeals((prev) => prev.map((d) => (d.id === dealId ? { ...d, status: newStatus } : d)));
      addToast(`Статус обновлён: ${statusLabels[newStatus]}`, "success");
    } catch (e) {
      console.error(e);
      addToast("Ошибка обновления статуса", "error");
    }
  };

  const handleRevealContacts = async (demandId: string) => {
    if (showContactsFor === demandId) {
      setShowContactsFor(null);
      setContacts([]);
      return;
    }
    setLoadingContacts(true);
    try {
      const data = await revealContacts(demandId);
      setContacts(data);
      setShowContactsFor(demandId);
      if (data.length === 0) {
        addToast("Контакты не найдены", "error");
      } else {
        addToast("Контакты получены", "success");
      }
    } catch (e) {
      console.error(e);
      addToast("Не удалось получить контакты", "error");
    } finally {
      setLoadingContacts(false);
    }
  };

  return (
    <main className="flex-1 px-4 pt-4 pb-20 max-w-5xl mx-auto">
      <h1 className="text-xl font-semibold mb-4">Мои сделки</h1>

      {loading ? (
        <div className="flex items-center justify-center h-40">
          <div className="animate-spin rounded-full h-8 w-8 border-2 border-brand border-t-transparent" />
        </div>
      ) : deals.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-40 text-muted-foreground text-center px-4">
          <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-muted/10 text-muted-foreground">
            <Icon name="briefcase" size={24} />
          </span>
          <p>Пока нет сделок. Найдите спрос и создайте сделку.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {deals.map((deal) => (
            <Card key={deal.id} className="overflow-hidden">
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <Badge variant={statusVariants[deal.status] as "default" | "primary" | "success" | "warning" | "danger"}>
                        {statusLabels[deal.status] || deal.status}
                      </Badge>
                      {deal.match_score != null && (
                        <Badge variant="success" className="text-xs">
                          Совпадение: {Math.round(Number(deal.match_score) * 100)}%
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      Создана {formatDistanceToNow(new Date(deal.created_at), { addSuffix: true, locale: ru })}
                    </p>
                  </div>
                </div>

                <Separator className="my-3" />

                <div className="grid grid-cols-2 gap-4 mb-3">
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Спрос</p>
                    <p className="text-sm font-medium line-clamp-2">{deal.demand?.raw_text || "—"}</p>
                    <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                      <Icon name="pin" size={12} />
                      {deal.demand?.city || ""} {deal.demand?.district || ""}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Предложение</p>
                    <p className="text-sm font-medium line-clamp-2">{deal.supply?.raw_text || "—"}</p>
                    <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                      <Icon name="pin" size={12} />
                      {deal.supply?.city || ""} {deal.supply?.district || ""}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 mb-3">
                  {deal.status !== "closed" && nextStatus[deal.status] && (
                    <Button
                      variant="primary"
                      size="sm"
                      className="flex-1 min-w-[120px]"
                      onClick={() => handleStatusUpdate(deal.id, nextStatus[deal.status] as Deal["status"])}
                    >
                      {statusLabels[nextStatus[deal.status]]}
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    size="sm"
                    className="flex-1 min-w-[120px]"
                    onClick={() => handleRevealContacts(deal.demand_id)}
                  >
                    {showContactsFor === deal.demand_id ? "Скрыть контакты" : "Связаться"}
                  </Button>
                  {deal.status !== "closed" && (
                    <Button
                      variant="destructive"
                      size="sm"
                      className="flex-1 min-w-[120px]"
                      onClick={() => handleStatusUpdate(deal.id, "closed")}
                    >
                      Завершить
                    </Button>
                  )}
                </div>

                {showContactsFor === deal.demand_id && (
                  <div className="mt-3 space-y-2">
                    {loadingContacts ? (
                      <div className="flex items-center justify-center py-4">
                        <div className="animate-spin rounded-full h-6 w-6 border-2 border-brand border-t-transparent" />
                      </div>
                    ) : contacts.length === 0 ? (
                      <p className="text-sm text-muted-foreground text-center">Контакты не найдены</p>
                    ) : (
                      <div className="space-y-2">
                        {contacts.map((c, i) => (
                          <div key={i} className="flex items-center justify-between p-3 rounded-xl bg-muted/30">
                            <div className="flex items-center gap-3">
                              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-card text-muted-foreground">
                                <Icon
                                  name={
                                    c.kind === "phone"
                                      ? "phone"
                                      : c.kind === "telegram"
                                        ? "send"
                                        : c.kind === "whatsapp"
                                          ? "message"
                                          : "mail"
                                  }
                                  size={15}
                                />
                              </span>
                              <div>
                                <p className="font-mono text-sm">{c.value}</p>
                                <p className="text-xs text-muted-foreground">
                                  {c.kind}
                                  {c.verified ? " · проверен" : ""}
                                </p>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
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