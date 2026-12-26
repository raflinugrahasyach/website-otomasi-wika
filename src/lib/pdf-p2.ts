"use client";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { dayName, fmtDateNumeric, fmtNum, fmtSigned } from "@/lib/format";
import type { Order, OrderItem, ProductionLog } from "@/lib/types";

export interface PdfP2Options {
  tanggal: string;
  jalurLabel?: string;
  logs: ProductionLog[];
  orders: Map<string, Order>;
  items: Map<string, OrderItem>;
}

/**
 * Generates and downloads an exact A4 Landscape PDF (297mm x 210mm, 8mm margins -> 281mm content width)
 * for Form P-2 so columns & sign-off blocks NEVER clip on any browser or mobile device.
 */
export function downloadFormP2Pdf({ tanggal, jalurLabel, logs, orders, items }: PdfP2Options) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const margin = 8;
  const pageW = 297;
  const contentW = pageW - margin * 2; // 281mm

  // Top Header Bar
  doc.setFillColor(11, 31, 58); // #0B1F3A Navy
  doc.rect(margin, margin, contentW, 16, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("PCP - PSR - PEP • PLANT 2F PASURUAN", margin + 4, margin + 6.5);

  doc.setFontSize(8.5);
  doc.setFont("helvetica", "normal");
  doc.text("PT WIJAYA KARYA BETON Tbk — Pabrik Produk Beton Pasuruan", margin + 4, margin + 12);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("FORM P-2 : RENCANA VS REALISASI PRODUKSI HARIAN", pageW - margin - 4, margin + 6.5, { align: "right" });

  doc.setFontSize(8.5);
  doc.setFont("helvetica", "normal");
  const jalurSuffix = jalurLabel ? `  |  JALUR : ${jalurLabel}` : "";
  doc.text(
    `HARI : ${dayName(tanggal).toUpperCase()}  |  TANGGAL : ${fmtDateNumeric(tanggal)}${jalurSuffix}`,
    pageW - margin - 4,
    margin + 12,
    { align: "right" },
  );

  // Build table rows
  let totalRa = 0;
  let totalRi = 0;
  const sorted = [...logs].sort((a, b) => a.jalur.localeCompare(b.jalur));

  const body = sorted.map((l, idx) => {
    const it = items.get(l.order_item_id);
    const ord = it ? orders.get(it.order_id) : undefined;
    const ra = l.ra_rencana || 0;
    const ri = l.ri_realisasi || 0;
    const diff = ri - ra;
    totalRa += ra;
    totalRi += ri;
    const pelProyek = ord ? `${ord.pelanggan}\n${ord.proyek}` : "-";
    return [
      String(idx + 1),
      l.jalur,
      ord?.no_spprb || ord?.no_npp || "-",
      pelProyek,
      it?.type_produk || "-",
      it?.kode_sumber_daya || "-",
      fmtNum(ra),
      fmtNum(ri),
      fmtSigned(diff),
      l.status_approval,
      l.keterangan || "-",
    ];
  });

  const totalDiff = totalRi - totalRa;
  body.push([
    "",
    "",
    "",
    "",
    "TOTAL KESELURUHAN",
    `${sorted.length} baris`,
    fmtNum(totalRa),
    fmtNum(totalRi),
    fmtSigned(totalDiff),
    "",
    "",
  ]);

  // Exact column widths summing to 281mm (fits 100% inside A4 Landscape)
  autoTable(doc, {
    startY: margin + 19,
    margin: { left: margin, right: margin, bottom: 10 },
    tableWidth: contentW,
    head: [[
      "No", "Jalur", "No. SPPrB / NPP", "Pelanggan & Proyek", "Type Produk", "Kode SD",
      "Ra", "Ri", "+/-", "Status", "Keterangan",
    ]],
    body,
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 8,
      cellPadding: { top: 2, right: 2, bottom: 2, left: 2 },
      overflow: "linebreak",
      valign: "middle",
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [0, 119, 200], // #0077C8 WIKA Blue
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8,
      halign: "center",
    },
    columnStyles: {
      0: { cellWidth: 9, halign: "center" },
      1: { cellWidth: 16, halign: "center", fontStyle: "bold" },
      2: { cellWidth: 38 },
      3: { cellWidth: 56 },
      4: { cellWidth: 46, fontStyle: "bold" },
      5: { cellWidth: 22 },
      6: { cellWidth: 13, halign: "right" },
      7: { cellWidth: 13, halign: "right", fontStyle: "bold" },
      8: { cellWidth: 13, halign: "right", fontStyle: "bold" },
      9: { cellWidth: 20, halign: "center" },
      10: { cellWidth: 35 },
    },
    didParseCell: (data) => {
      // Style TOTAL row
      if (data.section === "body" && data.row.index === body.length - 1) {
        data.cell.styles.fillColor = [226, 232, 240];
        data.cell.styles.fontStyle = "bold";
        data.cell.styles.textColor = [11, 31, 58];
      }
      // Highlight negative deviation in red
      if (data.section === "body" && data.column.index === 8) {
        const txt = String(data.cell.raw ?? "");
        if (txt.startsWith("-")) {
          data.cell.styles.textColor = [217, 35, 46];
        } else if (txt !== "0") {
          data.cell.styles.textColor = [5, 150, 105];
        }
      }
    },
  });

  // 3-Tier Sign-off Block (never split across page break)
  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 120;
  let signY = finalY + 8;
  if (signY + 34 > 202) {
    doc.addPage("a4", "landscape");
    signY = margin + 6;
  }

  const kkr = logs.find((l) => l.nama_kkr)?.nama_kkr ?? "–";
  const pemeriksa = logs.find((l) => l.nama_pemeriksa)?.nama_pemeriksa ?? "–";
  const mengetahui = logs.find((l) => l.nama_mengetahui)?.nama_mengetahui ?? "–";
  const allApproved = logs.length > 0 && logs.every((l) => l.status_approval === "DISETUJUI");
  const allChecked = logs.length > 0 && logs.every((l) => l.status_approval !== "DRAFT");

  const boxW = (contentW - 12) / 3;
  const boxes = [
    { role: "Dibuat / Input KKR,", status: "TERCATAT DIGITAL", name: kkr, title: "Kepala Kelompok Regu (KKR)", ok: true },
    { role: "Diperiksa,", status: allChecked ? "TERVERIFIKASI DIGITAL" : "MENUNGGU VERIFIKASI", name: pemeriksa, title: "Ass. Kasi Prod / Koord. Kep. Jalur", ok: allChecked },
    { role: "Mengetahui,", status: allApproved ? "DISETUJUI DIGITAL" : "MENUNGGU PERSETUJUAN", name: mengetahui, title: "Kasi Produksi", ok: allApproved },
  ];

  boxes.forEach((b, i) => {
    const x = margin + i * (boxW + 6);
    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(x, signY, boxW, 28, 1.5, 1.5, "FD");

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(b.role, x + boxW / 2, signY + 5, { align: "center" });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(b.ok ? 5 : 100, b.ok ? 150 : 116, b.ok ? 105 : 139);
    doc.text(`[ ${b.status} ]`, x + boxW / 2, signY + 13, { align: "center" });

    doc.setFontSize(9);
    doc.setTextColor(11, 31, 58);
    doc.text(b.name, x + boxW / 2, signY + 20.5, { align: "center" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(b.title, x + boxW / 2, signY + 25.2, { align: "center" });
  });

  const safeJalur = (jalurLabel || "SEMUA_JALUR").replace(/[^A-Za-z0-9_-]/g, "_");
  doc.save(`FORM_P2_${tanggal}_${safeJalur}.pdf`);
}
