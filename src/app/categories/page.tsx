"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { getCategories, getDemands } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Card, CardContent } from "@/components/ui/Card";
import { Separator } from "@/components/ui/Separator";
import { Icon } from "@/components/ui/Icon";
import { DemandCard } from "@/components/DemandCard";
import { useToast } from "@/components/Toast";
import type { Category, Listing } from "@/lib/types";

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<number[]>([]);
  const [demands, setDemands] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const requestRef = useRef(0);
  const { addToast } = useToast();

  const loadCategories = useCallback(async () => {
    try {
      const data = await getCategories();
      setCategories(data);
    } catch (e) {
      console.error(e);
      addToast("Ошибка загрузки категорий", "error");
    }
  }, [addToast]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const fetchPage = useCallback(async (pageToLoad: number, categoryIds: number[], reset: boolean) => {
    const requestId = ++requestRef.current;
    setLoading(true);
    try {
      const data = await getDemands({
        page: pageToLoad,
        limit: 20,
        categoryIds: categoryIds.length > 0 ? categoryIds : undefined,
      });
      if (requestId !== requestRef.current) return;
      setDemands((prev) => (reset ? data : [...prev, ...data]));
      setPage(pageToLoad);
      setHasMore(data.length === 20);
    } catch (e) {
      if (requestId !== requestRef.current) return;
      console.error(e);
      addToast("Ошибка загрузки заявок", "error");
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [addToast]);

  const toggleCategory = useCallback((categoryId: number) => {
    setSelectedCategoryIds((prev) =>
      prev.includes(categoryId) ? prev.filter((id) => id !== categoryId) : [...prev, categoryId]
    );
    setPage(0);
    setDemands([]);
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedCategoryIds([]);
    setPage(0);
    setDemands([]);
  }, []);

  // Reset demands when category selection changes.
  useEffect(() => {
    if (selectedCategoryIds.length === 0) {
      requestRef.current++;
      setDemands([]);
      setPage(0);
      setHasMore(true);
      setLoading(false);
      return;
    }
    fetchPage(0, selectedCategoryIds, true);
  }, [selectedCategoryIds, fetchPage]);

  const loadMore = useCallback(() => {
    if (!loading && hasMore) {
      fetchPage(page + 1, selectedCategoryIds, false);
    }
  }, [loading, hasMore, page, selectedCategoryIds, fetchPage]);

  return (
    <main className="flex-1 px-4 pt-4 pb-20 max-w-3xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Категории</h1>
        <Button variant="ghost" size="sm" onClick={clearSelection} disabled={selectedCategoryIds.length === 0}>
          Сбросить
        </Button>
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <Button
                key={c.id}
                variant={selectedCategoryIds.includes(c.id) ? "primary" : "secondary"}
                size="sm"
                onClick={() => toggleCategory(c.id)}
              >
                {c.name}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {selectedCategoryIds.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selectedCategoryIds.map((id) => {
            const cat = categories.find((c) => c.id === id);
            return (
              <Badge key={id} variant="primary" className="gap-1" onClick={() => toggleCategory(id)}>
                {cat?.name}
                <Icon name="x" size={12} />
              </Badge>
            );
          })}
        </div>
      )}

      <Separator />

      {loading && demands.length === 0 ? (
        <div className="flex items-center justify-center h-40">
          <div className="animate-spin rounded-full h-8 w-8 border-2 border-brand border-t-transparent" />
        </div>
      ) : demands.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-40 text-muted-foreground text-center px-4">
          <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-muted/10 text-muted-foreground">
            <Icon name="tags" size={24} />
          </span>
          <p>{selectedCategoryIds.length === 0 ? "Выберите категорию для просмотра заявок" : "Нет заявок в этой категории"}</p>
        </div>
      ) : (
        <>
          <div className="space-y-3">
            {demands.map((d) => (
              <DemandCard key={d.id} demand={d} />
            ))}
          </div>
          {hasMore && (
            <div className="text-center">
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