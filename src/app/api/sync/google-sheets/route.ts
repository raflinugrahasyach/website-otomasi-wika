import { NextResponse } from "next/server";
import { loadState, runSheetsSync } from "@/lib/data-service";
import { checkSheetsHealth, sheetsConfigured } from "@/lib/server/sheets-sync";

/** Live connection health. */
export async function GET() {
  const st = await loadState();
  const id = st.settings.spreadsheet_id || process.env.GOOGLE_SPREADSHEET_ID || "";
  const health = await checkSheetsHealth(id);
  return NextResponse.json({
    configured: sheetsConfigured(), spreadsheet_id: id || null, health,
    service_account: process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL ?? null,
  });
}

/** Manual "Sync Now". Returns the result + dry-run preview. */
export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as { minggu?: number };
    const res = await runSheetsSync(undefined, "manual");
    return NextResponse.json(res);
  } catch (e) {
    return NextResponse.json({ status: "FAILED", message: e instanceof Error ? e.message : "Gagal sinkronisasi", sheets: [], rows: 0, preview: [] }, { status: 500 });
  }
}
