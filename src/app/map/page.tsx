"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { getDemands } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import type { Listing } from "@/lib/types";
import "leaflet/dist/leaflet.css";

const DEFAULT_CENTER: [number, number] = [42.8746, 74.5698];
const DEFAULT_ZOOM = 11;

interface LeafletMap {
  remove: () => void;
  removeLayer: (layer: any) => this;
  fitBounds: (bounds: any) => this;
}

type LeafletMarker = any;

export default function MapPage() {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<LeafletMap | null>(null);
  const markersRef = useRef<LeafletMarker[]>([]);
  const LRef = useRef<any>(null);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ sinceMinutes: 1440 });
  const [selectedDemand, setSelectedDemand] = useState<Listing | null>(null);

  const renderMarkers = useCallback((data: Listing[], map: LeafletMap, L: any) => {
    if (!L || !map) return;

    markersRef.current.forEach((m) => map.removeLayer(m));
    markersRef.current = [];

    data.forEach((d) => {
      if (!d.geom) return;
      const [lng, lat] = d.geom.coordinates;
      const marker = L.marker([lat, lng], {
        icon: L.divIcon({
          className: "demand-marker",
          html: `<div class="w-6 h-6 bg-green-500 rounded-full border-2 border-white shadow-lg flex items-center justify-center text-white text-xs font-bold">${d.category?.name?.[0] || "?"}</div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        }),
      })
        .addTo(map)
        .on("click", () => setSelectedDemand(d));
      markersRef.current.push(marker);
    });

    if (markersRef.current.length > 0) {
      const group = L.featureGroup(markersRef.current);
      map.fitBounds(group.getBounds().pad(0.1));
    }
  }, []);

  const loadDemands = useCallback(async (map: LeafletMap, L: any, sinceMinutes: number) => {
    setLoading(true);
    try {
      const data = await getDemands({
        limit: 200,
        sinceMinutes,
      });
      if (data) {
        renderMarkers(data, map, L);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [renderMarkers]);

  useEffect(() => {
    let cancelled = false;

    async function initMap() {
      const L = (await import("leaflet")).default;
      if (cancelled) return;
      LRef.current = L;
      delete (L.Icon.Default.prototype as any)._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
        iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
        shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
      });

      const map = L.map(mapRef.current!, {
        center: DEFAULT_CENTER,
        zoom: DEFAULT_ZOOM,
        zoomControl: false,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(map);

      L.control.zoom({ position: "bottomright" }).addTo(map);

      if (cancelled) {
        map.remove();
        return;
      }
      mapInstanceRef.current = map;

      await loadDemands(map, L, filters.sinceMinutes);
    }

    initMap();

    return () => {
      cancelled = true;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [loadDemands]);

  const handleFilterChange = useCallback(async (newFilters: typeof filters) => {
    setFilters(newFilters);
    if (mapInstanceRef.current && LRef.current) {
      await loadDemands(mapInstanceRef.current, LRef.current, newFilters.sinceMinutes);
    }
  }, [loadDemands]);

  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

  return (
    <div className="relative h-[calc(100dvh-9rem)] md:h-[calc(100dvh-4rem)]">
      <div ref={mapRef} className="w-full h-full" />

      <div className="absolute top-4 left-4 right-4 z-10 flex gap-2 px-4">
        <div className="flex-1 flex gap-2 overflow-x-auto pb-2">
          {[
            { label: "15 мин", value: 15 },
            { label: "1 ч", value: 60 },
            { label: "6 ч", value: 360 },
            { label: "24 ч", value: 1440 },
          ].map((opt) => (
            <Button
              key={opt.value}
              variant={filters.sinceMinutes === opt.value ? "primary" : "secondary"}
              size="sm"
              onClick={() => handleFilterChange({ sinceMinutes: filters.sinceMinutes === opt.value ? 1440 : opt.value })}
            >
              {opt.label}
            </Button>
          ))}
        </div>
      </div>

      {loading && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 bg-card p-4 rounded-xl shadow-lg">
          <div className="animate-spin rounded-full h-8 w-8 border-2 border-brand border-t-transparent" />
        </div>
      )}

      {selectedDemand && (
        <div className="absolute bottom-4 left-4 right-4 z-20 mx-auto max-w-sm animate-slide-up md:bottom-6 md:left-auto md:right-6">
          <Card>
            <CardContent className="p-3">
              <div className="flex items-start gap-2">
                <div className="w-8 h-8 bg-brand/15 rounded-full flex items-center justify-center text-brand text-sm">
                  {selectedDemand.category?.name?.[0] || "?"}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1 mb-1">
                    <Badge variant="primary" className="text-xs">{selectedDemand.category?.name || "Без категории"}</Badge>
                    <Badge variant="success" className="text-xs capitalize">{selectedDemand.type}</Badge>
                    {selectedDemand.is_nearby && <Badge variant="warning" className="text-xs">Рядом</Badge>}
                  </div>
                  <p className="text-sm line-clamp-2">{selectedDemand.raw_text}</p>
                  <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><Icon name="pin" size={12} /> {selectedDemand.city || ""} {selectedDemand.district || ""}</p>
                </div>
              </div>
              <div className="mt-2 flex gap-2">
                <Button variant="primary" size="sm" className="flex-1" onClick={() => setSelectedDemand(null)}>
                  Закрыть
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  className="flex-1"
                  onClick={() => window.open(`${basePath}/demand/?id=${selectedDemand.id}`, "_blank", "noopener,noreferrer")}
                >
                  Открыть
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}