"use client";

import { useState, useEffect } from "react";
import { getCategories, getDemands } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Card, CardContent } from "@/components/ui/Card";
import { Separator } from "@/components/ui/Separator";
import type { Category, Listing } from "@/lib/types";

export default function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [demands, setDemands] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);

  useEffect(() => {
    loadCategories();
  }, []);

  async function loadCategories() {
    try {
      const data = await getCategories();
      setCategories(data);
    } catch (e) {
      console.error(e);
    }
  }

  async function loadDemands(reset = false) {
    setLoading(true);
    try {
      const nextPage = reset ? 0 : page + 1;
      const data = await getDemands({
        page: nextPage,
        limit: 20,
        categoryId: selectedTags[0] ? Number(selectedTags[0]) : undefined,
      });
      if (reset) setDemands(data);
      else setDemands((prev) => [...prev, ...data]);
      setPage(nextPage);
      setHasMore(data.length === 20);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  function toggleTag(tag: string) {
    setSelectedTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [tag]));
    setPage(0);
    setDemands([]);
    loadDemands(true);
  }

  return (
    <main className="flex-1 px-4 pt-4 pb-20 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Категории</h1>
        <Button variant="ghost" size="sm" onClick={() => { setSelectedTags([]); setPage(0); setDemands([]); loadDemands(true); }}>
          Сбросить
        </Button>
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <Button
                key={c.id}
                variant={selectedTags.includes(String(c.id)) ? "primary" : "secondary"}
                size="sm"
                onClick={() => toggleTag(String(c.id))}
              >
                {c.name}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {selectedTags.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selectedTags.map((tag) => {
            const cat = categories.find((c) => String(c.id) === tag);
            return (
              <Badge key={tag} variant="primary" className="gap-1" onClick={() => toggleTag(tag)}>
                {cat?.name}
                <span>✕</span>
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
        <div className="flex flex-col items-center justify-center h-40 text-muted text-center px-4">
          <span className="text-4xl mb-2">🏷️</span>
          <p>Выберите категорию для просмотра заявок</p>
        </div>
      ) : (
        <>
          <div className="space-y-3">
            {demands.map((d) => (
              <Card key={d.id} className="overflow-hidden">
                <CardContent className="p-4">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 bg-brand/15 rounded-full flex items-center justify-center text-brand text-sm">
                      {d.category?.name?.[0] || "📋"}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <Badge variant="primary" className="text-xs">{d.category?.name || "Без категории"}</Badge>
                        <Badge variant="success" className="text-xs capitalize">{d.type}</Badge>
                        {d.is_nearby && <Badge variant="warning" className="text-xs">Рядом</Badge>}
                        {d.is_remote && <Badge variant="default" className="text-xs">На выезд</Badge>}
                      </div>
                      <p className="text-sm text-foreground line-clamp-2">{d.raw_text}</p>
                      <p className="text-xs text-muted mt-1">📍 {d.city || ""} {d.district || ""} · {d.published_at ? new Date(d.published_at).toLocaleString("ru-RU") : ""}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
          {hasMore && (
            <div className="text-center">
              <Button variant="secondary" onClick={() => loadDemands()} disabled={loading}>
                {loading ? "Загрузка..." : "Загрузить ещё"}
              </Button>
            </div>
          )}
        </>
      )}
    </main>
  );
}