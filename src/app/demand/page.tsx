"use client";

import { Suspense, useEffect, useState } from "react";
import { DemandDetailClient } from "./DemandDetailClient";
import { getDemandById } from "@/lib/api";
import Link from "next/link";
import type { Listing } from "@/lib/types";

function DemandDetailSkeleton() {
  return (
    <main className="flex-1 px-4 pt-4 pb-20 max-w-3xl mx-auto space-y-4">
      <div className="animate-pulse space-y-4">
        <div className="h-24 rounded-2xl bg-muted/30" />
        <div className="h-48 rounded-2xl bg-muted/30" />
        <div className="h-32 rounded-2xl bg-muted/30" />
        <div className="h-20 rounded-2xl bg-muted/30" />
        <div className="h-20 rounded-2xl bg-muted/30" />
      </div>
    </main>
  );
}

function DemandDetailWrapper({ demand }: { demand: Listing & { contacts: { kind: string; value: string; verified: boolean }[] } }) {
  return <DemandDetailClient initialDemand={demand} />;
}

export default function DemandPage() {
  const [demand, setDemand] = useState<Listing & { contacts: { kind: string; value: string; verified: boolean }[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const id = searchParams.get("id");

    if (!id) {
      setError("ID объявления не указан");
      setLoading(false);
      return;
    }

    const demandId: string = id;

    let cancelled = false;

    async function loadDemand() {
      try {
        const data = await getDemandById(demandId);
        if (!cancelled) {
          setDemand({ ...data, contacts: [] });
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Не удалось загрузить объявление");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadDemand();

    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return <DemandDetailSkeleton />;
  }

  if (error || !demand) {
    return (
      <main className="flex-1 px-4 pt-4 pb-20 max-w-3xl mx-auto flex items-center justify-center">
        <div className="text-center">
          <p className="text-muted-foreground mb-4">{error || "Объявление не найдено"}</p>
          <Link href="/" className="text-brand hover:underline">Вернуться в ленту</Link>
        </div>
      </main>
    );
  }

  return (
    <Suspense fallback={<DemandDetailSkeleton />}>
      <DemandDetailWrapper demand={demand} />
    </Suspense>
  );
}