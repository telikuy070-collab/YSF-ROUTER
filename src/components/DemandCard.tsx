"use client";

import { Card, CardContent } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Separator } from "@/components/ui/Separator";
import { Avatar } from "@/components/ui/Avatar";
import { formatDistanceToNow } from "date-fns";
import { ru } from "date-fns/locale";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import type { Listing } from "@/lib/types";

interface DemandCardProps {
  demand: Listing;
}

export function DemandCard({ demand }: DemandCardProps) {
  const timeAgo = demand.published_at
    ? formatDistanceToNow(new Date(demand.published_at), { addSuffix: true, locale: ru })
    : "время не указано";

  const locationParts = [...new Set([demand.city, demand.district, demand.region?.name].filter(Boolean))];

  return (
    <Link href={`/demand?id=${demand.id}`} className="block">
      <Card className="overflow-hidden transition-shadow hover:shadow-md">
        <CardContent className="p-4">
          <div className="flex items-start gap-3">
            <Avatar className="h-12 w-12 bg-brand/15">
              {demand.category?.name?.[0] || demand.source?.[0]?.toUpperCase() || "?"}
            </Avatar>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap mb-2">
                <Badge variant="primary">{demand.category?.name || "Без категории"}</Badge>
                <Badge variant="success" className="capitalize">{demand.type}</Badge>
                {demand.is_nearby && <Badge variant="warning">Рядом</Badge>}
                {demand.is_remote && <Badge variant="default">На выезд</Badge>}
                <Badge variant="outline" className="ml-auto text-xs">{timeAgo}</Badge>
              </div>
              <p className="text-sm text-foreground line-clamp-3 mb-2">{demand.raw_text}</p>
              <div className="flex items-center gap-2 text-xs text-muted-foreground flex-wrap">
                <span className="flex items-center gap-1">
                  <Icon name="pin" size={13} />
                  {locationParts.join(" / ") || "Город не указан"}
                </span>
                <span className="flex items-center gap-1">
                  <Icon name="globe" size={13} />
                  {demand.source}
                </span>
              </div>
            </div>
          </div>
          <Separator className="my-3" />
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">Нажмите для деталей и контактов</span>
            <span className="inline-flex h-8 items-center rounded-xl px-3 text-sm font-medium text-brand">
              Открыть
            </span>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}