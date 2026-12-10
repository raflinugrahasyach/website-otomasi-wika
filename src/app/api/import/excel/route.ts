import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { mutate } from "@/lib/data-service";
import { buildDataset } from "@/lib/excel-import";
import { parseMatgisWorkbook } from "@/lib/matgis-import";

/**
 * Batch import / upsert of Plant 2F Excel workbooks (.xlsx). Auto-detects:
 *  - ADPROD Master Monitoring workbook (sheets PRACETAK / TP KOTAK / TP.BULAT / TL.2026)
 *  - Distribution recap workbook (sheets named DD.MM.YYYY)
 *  - MATGIS Material Strategis workbook (sheet `Update` with KSD / MATERIAL)
 */
export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const files = form.getAll("files").filter((f): f is File => f instanceof File);
    const modeRaw = String(form.get("mode") ?? "upsert").toLowerCase();
    const mode: "append" | "upsert" = modeRaw === "append" ? "append" : "upsert";
    const tanggal = String(form.get("tanggal") ?? "2026-11-24");

    if (!files.length) return NextResponse.json({ error: "Tidak ada file .xlsx yang diunggah" }, { status: 400 });

    let adprod: ExcelJS.Workbook | null = null;
    let dist: ExcelJS.Workbook | null = null;
    let matgis: ExcelJS.Workbook | null = null;
    const detected: string[] = [];

    for (const f of files) {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load((await f.arrayBuffer()) as unknown as ArrayBuffer);
      const names = wb.worksheets.map((w) => w.name);
      if (names.some((n) => ["PRACETAK", "TP KOTAK", "TP.BULAT", "TL.2026"].includes(n))) {
        adprod = wb;
        detected.push(`${f.name}: Master Monitoring ADPROD (${mode === "upsert" ? "Update/Upsert" : "Tambah Baru"})`);
      } else if (names.some((n) => /^\d{2}\.\d{2}\.\d{4}$/.test(n))) {
        dist = wb;
        detected.push(`${f.name}: Rekap Distribusi Harian`);
      } else if (names.some((n) => /^update$/i.test(n))) {
        matgis = wb;
        detected.push(`${f.name}: MATGIS Material Strategis (${mode === "upsert" ? "Update/Upsert" : "Tambah Baru"})`);
      } else {
        detected.push(`${f.name}: format tidak dikenali (dilewati)`);
      }
    }

    if (!adprod && !dist && !matgis) {
      return NextResponse.json(
        { error: "Format workbook tidak dikenali. Gunakan file Master Monitoring (MG), Rekap Distribusi Harian, atau MATGIS (sheet Update).", detected },
        { status: 422 },
      );
    }

    const report: string[] = [];
    const summary: Record<string, number> = { orders: 0, items: 0, distribusi: 0, titipan: 0, material: 0 };

    if (adprod || dist) {
      const built = buildDataset({ adprod, dist, withP2Sample: false, sources: files.map((f) => f.name) });
      await mutate({ op: "mergeDataset", dataset: built.dataset, mode });
      report.push(...built.report);
      summary.orders = built.dataset.orders.length;
      summary.items = built.dataset.order_items.length;
      summary.distribusi = built.dataset.distribution_logs.length;
      summary.titipan = built.dataset.stock_titipan.length;
    }

    if (matgis) {
      const parsed = parseMatgisWorkbook(matgis, tanggal);
      await mutate({ op: "mergeInventory", items: parsed.items, transactions: parsed.transactions, mode });
      report.push(`MATGIS Update: ${parsed.items.length} material, ${parsed.transactions.length} transaksi harian`);
      summary.material = parsed.items.length;
    }

    return NextResponse.json({ ok: true, mode, detected, report, summary });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Gagal mengimpor Excel" }, { status: 500 });
  }
}
