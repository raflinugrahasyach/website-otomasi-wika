import { NextResponse } from "next/server";
import { loadState, runMatgisManualSync, runSheetsSync, runStockyardManualSync } from "@/lib/data-service";
import { checkSheetsHealth, sheetsConfigured } from "@/lib/server/sheets-sync";
import { MATGIS_SPREADSHEET_ID } from "@/lib/server/matgis-sync";
import { STOCKYARD_SPREADSHEET_ID } from "@/lib/server/stockyard-sync";

/** Live connection health across Master, MATGIS, and Stockyard. */
export async function GET() {
  const st = await loadState();
  const id = st.settings.spreadsheet_id || process.env.GOOGLE_SPREADSHEET_ID || "";
  const health = await checkSheetsHealth(id);
  return NextResponse.json({
    configured: sheetsConfigured(),
    spreadsheet_id: id || null,
    matgis_spreadsheet_id: MATGIS_SPREADSHEET_ID,
    stockyard_spreadsheet_id: STOCKYARD_SPREADSHEET_ID,
    health,
    service_account: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL ?? null,
  });
}

/** Manual "Sync Now" supporting 3 independent targets: "master" | "matgis" | "stockyard". */
export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as { target?: "master" | "matgis" | "stockyard" };
    if (body.target === "matgis") {
      return NextResponse.json(await runMatgisManualSync());
    }
    if (body.target === "stockyard") {
      return NextResponse.json(await runStockyardManualSync());
    }
    return NextResponse.json(await runSheetsSync(undefined, "manual"));
  } catch (e) {
    return NextResponse.json(
      { status: "FAILED", message: e instanceof Error ? e.message : "Gagal sinkronisasi", sheets: [], rows: 0, preview: [] },
      { status: 500 },
    );
  }
}
