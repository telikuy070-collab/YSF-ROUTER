import { getDemandById } from "@/lib/api";
import { notFound } from "next/navigation";
import { DemandDetailClient } from "./DemandDetailClient";
import { createClient } from "@/lib/supabase";

interface DemandDetailPageProps {
  params: Promise<{ id: string }>;
}

export async function generateStaticParams() {
  const supabase = createClient();
  const { data } = await supabase
    .from("ysf_listings")
    .select("id")
    .eq("type", "demand")
    .eq("status", "active")
    .limit(100);
  return (data || []).map((d) => ({ id: d.id }));
}

export default async function DemandDetailPage({ params }: DemandDetailPageProps) {
  const { id } = await params;
  try {
    const demand = await getDemandById(id);
    return <DemandDetailClient initialDemand={demand} />;
  } catch {
    notFound();
  }
}