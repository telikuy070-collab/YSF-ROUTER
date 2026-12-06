"use client";

import { useRef, useEffect, useState } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Avatar } from "@/components/ui/Avatar";
import { Icon } from "@/components/ui/Icon";
import { revealContacts, createDeal } from "@/lib/api";
import { formatDistanceToNow } from "date-fns";
import { ru } from "date-fns/locale";
import { useToast } from "@/components/Toast";
import type { Listing } from "@/lib/types";
import type { Marker as LeafletMarker } from "leaflet";

interface DemandDetailClientProps {
  initialDemand: Listing & { contacts: { kind: string; value: string; verified: boolean }[] };
}

export function DemandDetailClient({ initialDemand }: DemandDetailClientProps) {
  const [demand] = useState(initialDemand);
  const [contacts, setContacts] = useState<{ kind: string; value: string; verified: boolean }[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [creatingDeal, setCreatingDeal] = useState(false);
  const { addToast } = useToast();

  const timeAgo = demand.published_at
    ? formatDistanceToNow(new Date(demand.published_at), { addSuffix: true, locale: ru })
    : "время не указано";

  const locationParts = [...new Set([demand.city, demand.district, demand.region?.name].filter(Boolean))];

  async function handleRevealContacts() {
    setLoadingContacts(true);
    try {
      const data = await revealContacts(demand.id);
      setContacts(data);
      addToast("Контакты получены", "success");
    } catch (e) {
      console.error(e);
      addToast("Не удалось получить контакты", "error");
    } finally {
      setLoadingContacts(false);
    }
  }

  async function handleCreateDeal() {
    setCreatingDeal(true);
    try {
      await createDeal(demand.id);
      addToast("Сделка создана! Перейдите в раздел «Сделки»", "success");
    } catch (e) {
      console.error(e);
      addToast("Ошибка при создании сделки", "error");
    } finally {
      setCreatingDeal(false);
    }
  }

  return (
    <main className="flex-1 px-4 pt-4 pb-20 max-w-3xl mx-auto space-y-4">
      <Card>
        <CardContent className="p-4">
          <div className="flex items-start gap-3">
            <Avatar className="h-12 w-12 bg-brand/15">
              {demand.category?.name?.[0] || "?"}
            </Avatar>
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap mb-2">
                <Badge variant="primary">{demand.category?.name || "Без категории"}</Badge>
                <Badge variant="success" className="capitalize">{demand.type}</Badge>
                {demand.is_nearby && <Badge variant="warning">Рядом</Badge>}
                {demand.is_remote && <Badge variant="default">На выезд</Badge>}
              </div>
              <p className="text-foreground whitespace-pre-wrap">{demand.raw_text}</p>
              <div className="mt-3 flex items-center gap-3 text-sm text-muted-foreground flex-wrap">
                <span className="flex items-center gap-1">
                  <Icon name="pin" size={14} />
                  {locationParts.join(" / ") || "Город не указан"}
                </span>
                <span className="flex items-center gap-1">
                  <Icon name="clock" size={14} />
                  {timeAgo}
                </span>
                <span className="flex items-center gap-1">
                  <Icon name="globe" size={14} />
                  {demand.source}
                </span>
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
            <DemandMap geom={demand.geom} />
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
                      <p className="text-xs text-muted-foreground">{c.kind}{c.verified ? " · проверен" : ""}</p>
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
            <Button
              variant="secondary"
              className="flex-1"
              onClick={() => window.open(demand.url, "_blank", "noopener,noreferrer")}
            >
              Открыть источник
            </Button>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}

interface LeafletMap {
  remove: () => void;
  removeLayer: (layer: LeafletMarker) => this;
  fitBounds: (bounds: any) => this;
}

function DemandMap({ geom }: { geom: { type: "Point"; coordinates: [number, number] } }) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<LeafletMap | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function initMap() {
      const L = (await import("leaflet")).default;
      if (cancelled || !mapRef.current) return;
      delete (L.Icon.Default.prototype as any)._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
        iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
        shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
      });

      const map = L.map(mapRef.current!, {
        center: [geom.coordinates[1], geom.coordinates[0]],
        zoom: 14,
        zoomControl: false,
        dragging: false,
        scrollWheelZoom: false,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(map);

      L.marker([geom.coordinates[1], geom.coordinates[0]], {
        icon: L.divIcon({
          className: "demand-marker",
          html: `<div class="w-6 h-6 bg-green-500 rounded-full border-2 border-white shadow-lg"></div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        }),
      }).addTo(map);

      if (cancelled) {
        map.remove();
        return;
      }
      mapInstanceRef.current = map;
    }
    initMap();

    return () => {
      cancelled = true;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [geom]);

  return (
    <div ref={mapRef} className="aspect-video rounded-xl" />
  );
}