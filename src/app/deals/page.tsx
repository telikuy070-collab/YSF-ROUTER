"use client";

import { useState, useEffect } from "react";
import { getMyDeals } from "@/lib/api";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Separator } from "@/components/ui/Separator";
import { formatDistanceToNow } from "date-fns";
import { ru } from "date-fns/locale";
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

export default function DealsPage() {
  const [deals, setDeals] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDeals();
  }, []);

  async function loadDeals() {
    setLoading(true);
    try {
      const data = await getMyDeals();
      setDeals(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex-1 px-4 pt-4 pb-20">
      <h1 className="text-xl font-semibold mb-4">Мои сделки</h1>

      {loading ? (
        <div className="flex items-center justify-center h-40">
          <div className="animate-spin rounded-full h-8 w-8 border-2 border-brand border-t-transparent" />
        </div>
      ) : deals.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-40 text-muted text-center px-4">
          <span className="text-4xl mb-2">🤝</span>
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
                      <Badge variant={statusVariants[deal.status] as any}>
                        {statusLabels[deal.status] || deal.status}
                      </Badge>
                      {deal.match_score !== null && (
                        <Badge variant="success" className="text-xs">
                          Совпадение: {Math.round(deal.match_score * 100)}%
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted">
                      Создана {formatDistanceToNow(new Date(deal.created_at), { addSuffix: true, locale: ru })}
                    </p>
                  </div>
                </div>

                <Separator className="my-3" />

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs text-muted mb-1">Спрос</p>
                    <p className="text-sm font-medium line-clamp-2">{deal.demand?.raw_text || "—"}</p>
                    <p className="text-xs text-muted mt-1">
                      📍 {deal.demand?.city || ""} {deal.demand?.district || ""}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted mb-1">Предложение</p>
                    <p className="text-sm font-medium line-clamp-2">{deal.supply?.raw_text || "—"}</p>
                    <p className="text-xs text-muted mt-1">
                      📍 {deal.supply?.city || ""} {deal.supply?.district || ""}
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex gap-2">
                  <Button variant="secondary" size="sm" className="flex-1" onClick={() => alert("Функция в разработке")}>
                    Связаться
                  </Button>
                  <Button variant="ghost" size="sm" className="flex-1" onClick={() => alert("Функция в разработке")}>
                    Завершить
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </main>
  );
}