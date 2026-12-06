import { NextResponse } from "next/server";
import { loadState, logExport } from "@/lib/data-service";
import { buildWorkbook, type ExportKind } from "@/lib/server/excel-export";
import { weekOf, weekStartOf } from "@/lib/wika";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const type = (url.searchParams.get("type") === "distribusi" ? "distribusi" : "master") as ExportKind;
    const minggu = Number(url.searchParams.get("minggu"));
    const state = await loadState();
    const start = Number.isFinite(minggu) && minggu > 0 ? weekStartOf(minggu) : weekOf(state.data.meta.as_of).start;
    const { buffer, sheets, rows } = await buildWorkbook(type, state.data, start);
    const w = weekOf(start);
    const name = type === "master" ? `MG.${w.minggu}.${String(w.tahun).slice(2)}.MASTER-MONITORING.xlsx` : `MG ${w.minggu}.${w.tahun} REKAP DISTRIBUSI HARIAN.xlsx`;
    await logExport(sheets, rows, `Export ${type === "master" ? "Master Monitoring" : "Rekap Distribusi Harian"} Minggu ${w.minggu}`).catch(() => undefined);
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
