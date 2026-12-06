/**
 * WIKA Pasuruan — Real data seeder.
 *   npm run seed            (reads the two xlsx files in the project root)
 *   npx tsx scripts/seed-wika-data.ts [folder-with-xlsx]
 * Output: src/data/wika-pasuruan-seed.json  (used by the local fallback store AND `npm run seed:supabase`)
 */
import ExcelJS from "exceljs";
import fs from "node:fs";
import path from "node:path";
import { buildDataset } from "../src/lib/excel-import";

const ROOT = process.argv[2] ?? path.resolve(__dirname, "..");
const FILE_ADPROD = path.join(ROOT, "MG.44.26.SELASA. 24 - 11 - 2026.xlsx");
const FILE_DIST = path.join(ROOT, "MG 44.2026 (AKTIF & TITIPAN ).xlsx");
const OUT = path.resolve(__dirname, "..", "src", "data", "wika-pasuruan-seed.json");

async function main() {
  const wb1 = new ExcelJS.Workbook();
  await wb1.xlsx.readFile(FILE_ADPROD);
  const wb2 = new ExcelJS.Workbook();
  await wb2.xlsx.readFile(FILE_DIST);
  const { dataset, report, extra } = buildDataset({
    adprod: wb1, dist: wb2, withP2Sample: true,
    sources: [path.basename(FILE_ADPROD), path.basename(FILE_DIST), "scan0008.jpg.jpeg"],
  });
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(dataset, null, 1));
  console.log(report.join("\n"));
  console.log(`\nORDERS=${dataset.orders.length} ITEMS=${dataset.order_items.length}`);
  console.log(`PROD_LOGS=${dataset.production_logs.length} DIST_LOGS=${dataset.distribution_logs.length} TITIPAN=${dataset.stock_titipan.length} PROYEK=${dataset.proyek_berjalan.length} orphans=${extra.orphans}`);
  console.log(`Wrote ${OUT}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
