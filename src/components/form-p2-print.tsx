"use client";
import * as React from "react";
import { WikaLogo } from "@/components/shell/wika-logo";
import { fmtDateNumeric, fmtNum, dayName } from "@/lib/format";
import type { Order, OrderItem, ProductionLog } from "@/lib/types";

export interface P2PrintGroup {
  tanggal: string;
  logs: ProductionLog[];
  orders: Map<string, Order>;
  items: Map<string, OrderItem>;
}

/**
 * Print-optimized Form P-2 mirroring PT. WIJAYA KARYA BETON Tbk — PPB PASURUAN
 * (scan0008.jpg.jpeg): Hari, Tanggal, Type Produksi, Jalur-Jalur Produksi (Ra/Ri/+/-),
 * Total, Tenaga Kerja (P/S/M), and 3-tier digital approval stamps.
 */
export function FormP2PrintSheet({ group }: { group: P2PrintGroup }) {
  const [printedOn, setPrintedOn] = React.useState("");
  React.useEffect(() => {
    setPrintedOn(new Date().toLocaleDateString("id-ID"));
  }, []);

  const jalurs = React.useMemo(() => {
    const s = Array.from(new Set(group.logs.map((l) => l.jalur))).sort();
    // Always display at least 4 jalur columns (up to 6 like the physical form)
    const cols = [...s];
    while (cols.length < Math.max(4, s.length) && cols.length < 6) cols.push("");
    return cols;
  }, [group.logs]);

  // Group rows by order_item_id
  const rows = React.useMemo(() => {
    const byItem = new Map<string, { item?: OrderItem; order?: Order; cells: Map<string, { ra: number; ri: number }>; ket: string }>();
    for (const l of group.logs) {
      const cur = byItem.get(l.order_item_id) ?? {
        item: group.items.get(l.order_item_id),
        order: group.items.get(l.order_item_id) ? group.orders.get(group.items.get(l.order_item_id)!.order_id) : undefined,
        cells: new Map(),
        ket: l.keterangan ?? "",
      };
      const prev = cur.cells.get(l.jalur) ?? { ra: 0, ri: 0 };
      cur.cells.set(l.jalur, { ra: prev.ra + l.ra_rencana, ri: prev.ri + l.ri_realisasi });
      if (l.keterangan && !cur.ket) cur.ket = l.keterangan;
      byItem.set(l.order_item_id, cur);
    }
    return Array.from(byItem.values());
  }, [group]);

  // Tenaga kerja summary per base jalur (e.g. VII -> 7A)
  const tkRows = React.useMemo(() => {
    const m = new Map<string, { p: number | null; s: number | null; m: number | null }>();
    for (const l of group.logs) {
      const base = l.jalur.split("/")[0];
      if (!m.has(base) && (l.tenaga_kerja_p !== null || l.tenaga_kerja_s !== null || l.tenaga_kerja_m !== null)) {
        m.set(base, { p: l.tenaga_kerja_p, s: l.tenaga_kerja_s, m: l.tenaga_kerja_m });
      }
    }
    return Array.from(m.entries());
  }, [group.logs]);

  const colTotals = jalurs.map((j) => {
    if (!j) return { ra: 0, ri: 0 };
    return rows.reduce(
      (acc, r) => {
        const c = r.cells.get(j);
        if (c) { acc.ra += c.ra; acc.ri += c.ri; }
        return acc;
      },
      { ra: 0, ri: 0 },
    );
  });
  const grandRa = colTotals.reduce((a, b) => a + b.ra, 0);
  const grandRi = colTotals.reduce((a, b) => a + b.ri, 0);

  const pemeriksa = group.logs.find((l) => l.nama_pemeriksa)?.nama_pemeriksa ?? "–";
  const mengetahui = group.logs.find((l) => l.nama_mengetahui)?.nama_mengetahui ?? "–";
  const approvedAt = group.logs.find((l) => l.approved_at)?.approved_at;
  const kkr = group.logs.find((l) => l.nama_kkr)?.nama_kkr ?? "–";
  const allApproved = group.logs.length > 0 && group.logs.every((l) => l.status_approval === "DISETUJUI");
  const allChecked = group.logs.length > 0 && group.logs.every((l) => l.status_approval !== "DRAFT");

  return (
    <div className="bg-white text-ink text-[11px] leading-tight">
      {/* Header matching scan0008.jpg.jpeg */}
      <div className="mb-3 flex items-center justify-between border-b-2 border-navy pb-2">
        <div className="flex items-center gap-3">
          <WikaLogo className="h-7" />
          <div className="text-[10px] leading-snug">
            <div className="font-bold text-navy">PT. WIJAYA KARYA BETON Tbk</div>
            <div className="font-semibold text-muted">PPB PASURUAN • PLANT 2F</div>
          </div>
        </div>
        <div className="text-center">
          <div className="text-xs font-extrabold tracking-wide text-navy">P - 2</div>
          <div className="text-sm font-extrabold text-navy">RENCANA VS REALISASI PRODUKSI HARIAN</div>
          <div className="num mt-0.5 text-[11px] font-semibold text-slate-700">
            HARI : {dayName(group.tanggal).toUpperCase()} &nbsp;&nbsp;|&nbsp;&nbsp; TANGGAL : {fmtDateNumeric(group.tanggal)}
          </div>
        </div>
        <div className="text-right text-[10px] text-muted">
          <div>Form Digital P-2</div>
          <div className="num">Dicetak: {printedOn || "–"}</div>
        </div>
      </div>

      {/* Main Grid */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse border border-slate-800 text-[10px]">
          <thead>
            <tr className="bg-slate-100">
              <th rowSpan={3} className="w-7 border border-slate-800 px-1 py-1 text-center">NO.</th>
              <th rowSpan={3} className="min-w-[180px] border border-slate-800 px-2 py-1 text-left">TYPE PRODUKSI</th>
              <th colSpan={jalurs.length * 3 + 3} className="border border-slate-800 px-2 py-1 text-center font-bold">JALUR - JALUR PRODUKSI</th>
              <th rowSpan={3} className="min-w-[120px] border border-slate-800 px-2 py-1 text-left">KETERANGAN</th>
            </tr>
            <tr className="bg-slate-50">
              {jalurs.map((j, idx) => (
                <th key={idx} colSpan={3} className="border border-slate-800 px-1 py-1 text-center font-semibold">
                  {j ? `JALUR : ${j}` : "JALUR :"}
                </th>
              ))}
              <th colSpan={3} className="border border-slate-800 bg-slate-100 px-1 py-1 text-center font-bold">TOTAL</th>
            </tr>
            <tr className="bg-slate-50">
              {[...jalurs, "TOTAL"].map((_, idx) => (
                <React.Fragment key={idx}>
                  <th className="w-8 border border-slate-800 px-1 py-0.5 text-center">Ra</th>
                  <th className="w-8 border border-slate-800 px-1 py-0.5 text-center">Ri</th>
                  <th className="w-8 border border-slate-800 px-1 py-0.5 text-center">+/-</th>
                </React.Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              let rowRa = 0;
              let rowRi = 0;
              return (
                <tr key={i}>
                  <td className="num border border-slate-800 px-1 py-1 text-center">{i + 1}</td>
                  <td className="border border-slate-800 px-2 py-1">
                    <div className="num font-semibold text-navy">{r.item?.type_produk ?? "–"}</div>
                    {r.order ? <div className="text-[9px] text-muted">{r.order.pelanggan} ({r.order.no_npp})</div> : null}
                  </td>
                  {jalurs.map((j, jIdx) => {
                    const c = j ? r.cells.get(j) : undefined;
                    if (c) { rowRa += c.ra; rowRi += c.ri; }
                    const diff = c ? c.ri - c.ra : 0;
                    return (
                      <React.Fragment key={jIdx}>
                        <td className="num border border-slate-800 px-1 py-1 text-right">{c ? fmtNum(c.ra) : ""}</td>
                        <td className="num border border-slate-800 px-1 py-1 text-right font-semibold">{c ? fmtNum(c.ri) : ""}</td>
                        <td className={`num border border-slate-800 px-1 py-1 text-right ${diff < 0 ? "font-bold text-alert" : ""}`}>
                          {c && diff !== 0 ? (diff > 0 ? `+${diff}` : diff) : ""}
                        </td>
                      </React.Fragment>
                    );
                  })}
                  <td className="num border border-slate-800 bg-slate-50 px-1 py-1 text-right font-semibold">{fmtNum(rowRa)}</td>
                  <td className="num border border-slate-800 bg-slate-50 px-1 py-1 text-right font-bold">{fmtNum(rowRi)}</td>
                  <td className={`num border border-slate-800 bg-slate-50 px-1 py-1 text-right font-bold ${rowRi - rowRa < 0 ? "text-alert" : ""}`}>
                    {rowRi - rowRa !== 0 ? (rowRi - rowRa > 0 ? `+${rowRi - rowRa}` : rowRi - rowRa) : "0"}
                  </td>
                  <td className="border border-slate-800 px-2 py-1 text-[10px]">
                    {r.ket}
                    {i === 0 && tkRows.length > 0 ? (
                      <div className="mt-1 border-t border-slate-300 pt-1 text-[9px]">
                        <div className="font-bold">TENAGA KERJA (P / S / M)</div>
                        {tkRows.map(([base, tk]) => (
                          <div key={base} className="num">{base}: {tk.p ?? "-"} / {tk.s ?? "-"} / {tk.m ?? "-"}</div>
                        ))}
                      </div>
                    ) : null}
                  </td>
                </tr>
              );
            })}
            <tr className="bg-slate-100 font-bold">
              <td colSpan={2} className="border border-slate-800 px-2 py-1.5 text-center">JUMLAH</td>
              {colTotals.map((ct, idx) => (
                <React.Fragment key={idx}>
                  <td className="num border border-slate-800 px-1 py-1.5 text-right">{ct.ra || ""}</td>
                  <td className="num border border-slate-800 px-1 py-1.5 text-right">{ct.ri || ""}</td>
                  <td className="num border border-slate-800 px-1 py-1.5 text-right">{ct.ri - ct.ra !== 0 ? ct.ri - ct.ra : ""}</td>
                </React.Fragment>
              ))}
              <td className="num border border-slate-800 px-1 py-1.5 text-right">{fmtNum(grandRa)}</td>
              <td className="num border border-slate-800 px-1 py-1.5 text-right">{fmtNum(grandRi)}</td>
              <td className={`num border border-slate-800 px-1 py-1.5 text-right ${grandRi - grandRa < 0 ? "text-alert" : ""}`}>
                {grandRi - grandRa}
              </td>
              <td className="border border-slate-800 px-2 py-1.5" />
            </tr>
          </tbody>
        </table>
      </div>

      {/* 3-Tier Sign-Off Block */}
      <div className="mt-4 grid grid-cols-3 gap-4 pt-2 text-center text-[10px]">
        <div className="rounded border border-slate-300 p-2.5">
          <div className="text-muted">Dibuat / Input KKR,</div>
          <div className="my-2 inline-block rounded border border-wika/40 bg-wika-soft px-2 py-0.5 text-[9px] font-bold text-wika-dark">
            TERCATAT DIGITAL
          </div>
          <div className="font-bold text-navy">{kkr}</div>
          <div className="text-[9px] text-muted">Kepala Kelompok Regu (KKR)</div>
        </div>
        <div className="rounded border border-slate-300 p-2.5">
          <div className="text-muted">Diperiksa,</div>
          <div className={`my-2 inline-block rounded border px-2 py-0.5 text-[9px] font-bold ${allChecked ? "border-wika/40 bg-wika-soft text-wika-dark" : "border-slate-300 bg-slate-100 text-muted"}`}>
            {allChecked ? "TERVERIFIKASI DIGITAL" : "MENUNGGU VERIFIKASI"}
          </div>
          <div className="font-bold text-navy">{pemeriksa}</div>
          <div className="text-[9px] text-muted">Ass. Kasi Prod / Koord. Kep. Jalur</div>
        </div>
        <div className="rounded border border-slate-300 p-2.5">
          <div className="text-muted">Mengetahui,</div>
          <div className={`my-2 inline-block rounded border px-2 py-0.5 text-[9px] font-bold ${allApproved ? "border-ok/40 bg-ok-soft text-ok" : "border-slate-300 bg-slate-100 text-muted"}`}>
            {allApproved ? "DISETUJUI DIGITAL" : "MENUNGGU PERSETUJUAN"}
          </div>
          <div className="font-bold text-navy">{mengetahui}</div>
          <div className="text-[9px] text-muted">Kasi Produksi {approvedAt ? `• ${new Date(approvedAt).toLocaleString("id-ID")}` : ""}</div>
        </div>
      </div>
    </div>
  );
}
