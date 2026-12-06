import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { mutate } from "@/lib/data-service";
import { buildDataset } from "@/lib/excel-import";

/**
 * Batch import of WIKA Excel workbooks (.xlsx). Auto-detects:
 *  - ADPROD monitoring workbook (sheets PRACETAK / TP KOTAK / TP.BULAT / TL.2026 / LAPORAN STOCK TITIPAN)
 *  - Distribution recap workbook (sheets named DD.MM.YYYY)
 */
export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const files = form.getAll("files").filter((f): f is File => f instanceof File);
    if (!files.length) return NextResponse.json({ error: "Tidak ada file .xlsx yang diunggah" }, { status: 400 });
    let adprod: ExcelJS.Workbook | null = null;
    let dist: ExcelJS.Workbook | null = null;
    const detected: string[] = [];
    for (const f of files) {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load((await f.arrayBuffer()) as unknown as ArrayBuffer);
      const names = wb.worksheets.map((w) => w.name);
      if (names.some((n) => ["PRACETAK", "TP KOTAK", "TP.BULAT", "TL.2026"].includes(n))) { adprod = wb; detected.push(`${f.name}: Master ADPROD`); }
      else if (names.some((n) => /^\d{2}\.\d{2}\.\d{4}$/.test(n))) { dist = wb; detected.push(`${f.name}: Rekap Distribusi Harian`); }
      else detected.push(`${f.name}: format tidak dikenali (dilewati)`);
    }
    if (!adprod && !dist) return NextResponse.json({ error: "Format workbook tidak dikenali. Gunakan file MG (ADPROD) atau Rekap Distribusi Harian.", detected }, { status: 422 });
    const { dataset, report } = buildDataset({ adprod, dist, withP2Sample: false, sources: files.map((f) => f.name) });
    const before = dataset;
    await mutate({ op: "mergeDataset", dataset: before });
    return NextResponse.json({
      ok: true, detected, report,
      summary: { orders: dataset.orders.length, items: dataset.order_items.length, distribusi: dataset.distribution_logs.length, titipan: dataset.stock_titipan.length },
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Gagal mengimpor Excel" }, { status: 500 });
  }
}
