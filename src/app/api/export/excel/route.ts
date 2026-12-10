import { NextResponse } from "next/server";
import { loadState, logExport } from "@/lib/data-service";
import { buildWorkbook, type ExportKind } from "@/lib/server/excel-export";
import type { InventoryKategori } from "@/lib/types";
import { weekOf, weekStartOf } from "@/lib/wika";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const rawType = url.searchParams.get("type");
    const type: ExportKind =
      rawType === "produksi"
        ? "produksi"
        : rawType === "distribusi"
          ? "distribusi"
          : rawType === "inventory"
            ? "inventory"
            : "master";
    const minggu = Number(url.searchParams.get("minggu"));
    const tanggal = url.searchParams.get("tanggal") || undefined;
    const rawKat = (url.searchParams.get("kategori") || "MATERIAL").toUpperCase();
    const kategori: InventoryKategori =
      rawKat === "SUKU_CADANG" ? "SUKU_CADANG" : rawKat === "BBM" ? "BBM" : "MATERIAL";

    const state = await loadState();
    const start = tanggal
      ? weekOf(tanggal).start
      : Number.isFinite(minggu) && minggu > 0
        ? weekStartOf(minggu)
        : weekOf(state.data.meta.as_of).start;

    const { buffer, sheets, rows } = await buildWorkbook(type, state.data, start, tanggal, kategori);
    const w = weekOf(start);
    const tglStr = tanggal ?? state.data.meta.as_of;

    let name: string;
    let logLabel: string;
    if (type === "produksi") {
      name = `REKAP_PRODUKSI_P2_MINGGU_${w.minggu}_${tglStr}.xlsx`;
      logLabel = `Export Rekap Produksi P-2 Minggu ${w.minggu}${tanggal ? ` (${tanggal})` : ""}`;
    } else if (type === "distribusi") {
      name = `REKAP_DISTRIBUSI_RITASE_MINGGU_${w.minggu}_${tglStr}.xlsx`;
      logLabel = `Export Rekap Distribusi & Ritase Minggu ${w.minggu}${tanggal ? ` (${tanggal})` : ""}`;
    } else if (type === "inventory") {
      name = `PENERIMAAN_${kategori}_${tglStr}.xlsx`;
      logLabel = `Export Pendatangan & Pemakaian ${kategori} (${tglStr})`;
    } else {
      name = `MG.${w.minggu}.${String(w.tahun).slice(2)}.MASTER-MONITORING.xlsx`;
      logLabel = `Export Master Monitoring Minggu ${w.minggu}`;
    }

    await logExport(sheets, rows, logLabel).catch(() => undefined);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${encodeURIComponent(name)}"; filename*=UTF-8''${encodeURIComponent(name)}`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Gagal membuat Excel" }, { status: 500 });
  }
}
