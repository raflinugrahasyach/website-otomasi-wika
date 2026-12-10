import { notFound } from "next/navigation";
import { PenerimaanView } from "@/components/penerimaan-view";
import type { InventoryKategori } from "@/lib/types";

const SLUG_TO_KATEGORI: Record<string, InventoryKategori> = {
  material: "MATERIAL",
  "suku-cadang": "SUKU_CADANG",
  bbm: "BBM",
};

export function generateStaticParams() {
  return [{ kategori: "material" }, { kategori: "suku-cadang" }, { kategori: "bbm" }];
}

export default async function PenerimaanKategoriPage({
  params,
}: {
  params: Promise<{ kategori: string }>;
}) {
  const { kategori } = await params;
  const resolved = SLUG_TO_KATEGORI[kategori.toLowerCase()];
  if (!resolved) notFound();
  return <PenerimaanView kategori={resolved} />;
}
