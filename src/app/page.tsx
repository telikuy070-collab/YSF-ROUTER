"use client";

import { useState, useEffect } from "react";
import { DemandCard } from "@/components/DemandCard";
import { Button } from "@/components/ui/Button";
import { Separator } from "@/components/ui/Separator";
import { getDemands, getRegions, getCategories } from "@/lib/api";
import type { Listing, Region, Category } from "@/lib/types";

export default function FeedPage() {
  const [demands, setDemands] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [regions, setRegions] = useState<Region[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [filters, setFilters] = useState<{
    regionId?: number;
    categoryId?: number;
    sinceMinutes?: number;
  }>({});

  useEffect(() => {
    loadInitial();
  }, []);

  async function loadInitial() {
    setLoading(true);
    try {
      const [regionsData, categoriesData, demandsData] = await Promise.all([
        getRegions(),
        getCategories(),
        getDemands({ page: 0, limit: 20 }),
      ]);
      setRegions(regionsData);
      setCategories(categoriesData);
      setDemands(demandsData);
      setPage(0);
      setHasMore(demandsData.length === 20);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  async function loadMore() {
    if (loading || !hasMore) return;
    setLoading(true);
    try {
      const nextPage = page + 1;
      const data = await getDemands({
        page: nextPage,
        limit: 20,
        ...filters,
      });
      setDemands((prev) => [...prev, ...data]);
      setPage(nextPage);
      setHasMore(data.length === 20);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  async function applyFilters(newFilters: typeof filters) {
    setFilters(newFilters);
    setLoading(true);
    try {
      const data = await getDemands({ page: 0, limit: 20, ...newFilters });
      setDemands(data);
      setPage(0);
      setHasMore(data.length === 20);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex-1 px-4 pt-4 pb-20">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-semibold">Спрос</h1>
        <Button variant="ghost" size="sm" onClick={() => applyFilters({})}>
          Сбросить
        </Button>
      </div>

      <div className="mb-4 flex gap-2 overflow-x-auto pb-2">
        <select
          className="flex-1 min-w-[140px] h-10 px-3 rounded-xl bg-card border border-border text-sm"
          value={filters.regionId || ""}
          onChange={(e) => applyFilters({ ...filters, regionId: e.target.value ? Number(e.target.value) : undefined })}
        >
          <option value="">Все области/города</option>
          {regions
            .filter((r) => r.type === "region" || r.type === "city")
            .map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
        </select>
        <select
          className="flex-1 min-w-[140px] h-10 px-3 rounded-xl bg-card border border-border text-sm"
          value={filters.categoryId || ""}
          onChange={(e) => applyFilters({ ...filters, categoryId: e.target.value ? Number(e.target.value) : undefined })}
        >
          <option value="">Все категории</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <div className="mb-3 flex gap-2 overflow-x-auto pb-2">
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
            onClick={() => applyFilters({ ...filters, sinceMinutes: filters.sinceMinutes === opt.value ? undefined : opt.value })}
          >
            {opt.label}
          </Button>
        ))}
      </div>

      {loading && demands.length === 0 ? (
        <div className="flex items-center justify-center h-40">
          <div className="animate-spin rounded-full h-8 w-8 border-2 border-brand border-t-transparent" />
        </div>
      ) : demands.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-40 text-muted text-center px-4">
          <span className="text-4xl mb-2">📭</span>
          <p>Пока нет заявок по выбранным фильтрам</p>
        </div>
      ) : (
        <>
          <div className="space-y-3">
            {demands.map((d) => (
              <DemandCard key={d.id} demand={d} />
            ))}
          </div>
          {hasMore && (
            <div className="mt-4 text-center">
              <Button variant="secondary" onClick={loadMore} disabled={loading}>
                {loading ? "Загрузка..." : "Загрузить ещё"}
              </Button>
            </div>
          )}
        </>
      )}
    </main>
  );
}