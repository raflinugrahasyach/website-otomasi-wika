import "server-only";
import ExcelJS from "exceljs";
import type { Cell, Table } from "../reports";
import {
  buildDistribusiLogTable, buildDistribusiTables, buildInventoryTable, buildMonitoringTables, buildProduksiP2Table, buildProyekTable, buildTitipanTable,
} from "../reports";
import type { Dataset, InventoryKategori } from "../types";

const NAVY = "FF0B1F3A";
const BLUE = "FF0077C8";
const HAIR = { style: "thin" as const, color: { argb: "FFCBD5E1" } };

function writeTable(wb: ExcelJS.Workbook, t: Table) {
  const allowFreeze = t.kind !== "distribusi" && t.kind !== "distribusi_log";
  const ws = wb.addWorksheet(t.name.slice(0, 31), {
    views: allowFreeze && t.freeze ? [{ state: "frozen", ySplit: t.freeze.row, xSplit: t.freeze.col }] : [],
    properties: { defaultRowHeight: 18 },
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  t.widths.forEach((w, i) => (ws.getColumn(i + 1).width = w));
  const ncol = Math.max(...t.rows.map((r) => r.length));
  t.rows.forEach((row, ri) => {
    const r = ws.getRow(ri + 1);
    row.forEach((c: Cell, ci) => {
      if (c === null || c === undefined) return;
      const cell = r.getCell(ci + 1);
      if (typeof c === "object") cell.value = { formula: c.f, result: c.v };
      else cell.value = c;
    });
  });
  const isHeader = new Set(t.headerRows);
  const isTotal = new Set(t.totalRows);
  const isTitle = new Set(t.titleRows ?? []);
  const lastHeader = Math.max(0, ...t.headerRows);
  t.rows.forEach((row, ri) => {
    const rn = ri + 1;
    const r = ws.getRow(rn);
    for (let c = 1; c <= ncol; c++) {
      const cell = r.getCell(c);
      if (isTitle.has(rn)) { cell.font = { bold: true, size: rn === 1 ? 13 : 11, color: { argb: NAVY } }; continue; }
      if (isHeader.has(rn)) {
        cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
        const useBlue =
          (rn === lastHeader && (t.kind === "monitoring" || t.kind === "distribusi")) ||
          t.kind === "produksi" ||
          t.kind === "distribusi_log" ||
          t.kind === "inventory";
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: useBlue ? BLUE : NAVY } };
        cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
        cell.border = { top: HAIR, left: HAIR, bottom: HAIR, right: HAIR };
        continue;
      }
      if (rn > lastHeader && lastHeader > 0 && (row[c - 1] !== null || isTotal.has(rn) || rn <= t.rows.length)) {
        cell.border = { top: HAIR, left: HAIR, bottom: HAIR, right: HAIR };
        cell.font = { size: 10, bold: isTotal.has(rn), name: "Calibri" };
        if (typeof (cell.value as unknown) === "number" || (cell.value && typeof cell.value === "object" && "formula" in (cell.value as object))) {
          cell.numFmt = t.kind === "inventory" && c >= 5 ? "#,##0.##;[Red]-#,##0.##;-" : "#,##0;[Red]-#,##0;-";
          cell.alignment = { horizontal: "right", vertical: "middle" };
        } else cell.alignment = { vertical: "middle", wrapText: t.kind === "distribusi" && c === 2 };
        if (isTotal.has(rn)) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
      }
    }
  });
  const pctCol = t.kind === "monitoring" ? 33 : t.kind === "proyek" ? 8 : 0;
  if (pctCol) for (let rn = lastHeader + 1; rn <= t.rows.length; rn++) ws.getRow(rn).getCell(pctCol).numFmt = "0.0%";
  if (t.kind === "titipan") for (let rn = lastHeader + 1; rn <= t.rows.length; rn++) { ws.getRow(rn).getCell(13).numFmt = '"Rp" #,##0'; ws.getRow(rn).getCell(12).numFmt = "#,##0.00"; }
  if (t.kind === "distribusi") for (let rn = lastHeader + 1; rn < t.rows.length; rn++) ws.getRow(rn).height = 20;
  t.merges.forEach((m) => ws.mergeCells(m.r1, m.c1, m.r2, m.c2));
  if (t.kind === "monitoring" || t.kind === "distribusi") ws.getRow(Math.min(...t.headerRows)).height = 22;
}

export type ExportKind = "master" | "produksi" | "distribusi" | "inventory";
export async function buildWorkbook(
  kind: ExportKind,
  data: Dataset,
  weekStart: string,
  tanggal?: string,
  kategori?: InventoryKategori,
): Promise<{ buffer: Buffer; sheets: string[]; rows: number }> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "PCP - PSR - PEP • Plant 2F Pasuruan";
  wb.created = new Date();
  let tables: Table[];
  if (kind === "master") {
    tables = [...buildMonitoringTables(data, weekStart), buildTitipanTable(data, weekEndOf(weekStart)), buildProyekTable(data, weekStart)];
  } else if (kind === "produksi") {
    tables = [buildProduksiP2Table(data, tanggal ? { tanggal } : { weekStart })];
  } else if (kind === "inventory") {
    const kat: InventoryKategori = kategori ?? "MATERIAL";
    tables = [buildInventoryTable(data, kat, tanggal ?? data.meta.as_of ?? "2026-11-24")];
  } else {
    const matrixTables = buildDistribusiTables(data, weekStart);
    const targetName = tanggal ? `DIST ${tanggal.slice(8, 10)}.${tanggal.slice(5, 7)}.${tanggal.slice(0, 4)}` : null;
    const filteredMatrix = targetName
      ? matrixTables.filter((t) => t.name === targetName)
      : matrixTables.filter((t) => t.rows.length > 7);
    const activeMatrix = filteredMatrix.length > 0 ? filteredMatrix : matrixTables.slice(0, 1);
    const summarySheet = { ...buildDistribusiLogTable(data, tanggal ? { tanggal } : { weekStart }), name: "REKAP MINGGUAN" };
    tables = [...activeMatrix, summarySheet];
  }
  tables.forEach((t) => writeTable(wb, t));
  const buf = Buffer.from(await wb.xlsx.writeBuffer());
  return { buffer: buf, sheets: tables.map((t) => t.name), rows: tables.reduce((a, t) => a + t.rows.length, 0) };
}

function weekEndOf(start: string) {
  const d = new Date(start + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + 6);
  return d.toISOString().slice(0, 10);
}
