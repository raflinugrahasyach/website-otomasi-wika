/**
 * PCP - PSR - PEP (Plant 2F Pasuruan) — Real data seeder.
 *   npm run seed            (reads the xlsx files in context/ or project root)
 *   npx tsx scripts/seed-wika-data.ts [folder-with-xlsx]
 * Output: src/data/wika-pasuruan-seed.json (used by local fallback store AND `npm run seed:supabase`)
 */
import ExcelJS from "exceljs";
import fs from "node:fs";
import path from "node:path";
import { buildDataset } from "../src/lib/excel-import";
import { buildStarterNonMaterialInventory, parseMatgisWorkbook } from "../src/lib/matgis-import";

const PROJECT_ROOT = path.resolve(__dirname, "..");
const ARG_DIR = process.argv[2];

function resolveFile(filename: string): string {
  const candidates = [
    ...(ARG_DIR ? [path.join(ARG_DIR, filename)] : []),
    path.join(PROJECT_ROOT, "context", filename),
    path.join(PROJECT_ROOT, filename),
  ];
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) throw new Error(`File tidak ditemukan: ${filename}\nDicari di:\n${candidates.join("\n")}`);
  return found;
}

const OUT = path.resolve(PROJECT_ROOT, "src", "data", "wika-pasuruan-seed.json");

async function main() {
  const fileAdprod = resolveFile("MG.44.26.SELASA. 24 - 11 - 2026.xlsx");
  const fileDist = resolveFile("MG 44.2026 (AKTIF & TITIPAN ).xlsx");
  const fileMatgis = resolveFile("Salinan dari MATGIS (Material Strategis) (1).xlsx");

  const wb1 = new ExcelJS.Workbook();
  await wb1.xlsx.readFile(fileAdprod);

  const wb2 = new ExcelJS.Workbook();
  await wb2.xlsx.readFile(fileDist);

  const wbMatgis = new ExcelJS.Workbook();
  await wbMatgis.xlsx.readFile(fileMatgis);

  const { dataset, report, extra } = buildDataset({
    adprod: wb1,
    dist: wb2,
    withP2Sample: true,
    sources: [path.basename(fileAdprod), path.basename(fileDist), path.basename(fileMatgis), "scan0008.jpg.jpeg"],
  });

  const matgis = parseMatgisWorkbook(wbMatgis, dataset.meta.as_of);
  const starter = buildStarterNonMaterialInventory(dataset.meta.as_of);

  dataset.inventory_items = [...matgis.items, ...starter.items];
  dataset.inventory_transactions = [...matgis.transactions, ...starter.transactions];
  dataset.audit_logs = [];
  dataset.meta.pabrik = "Plant 2F Pasuruan";

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(dataset, null, 1));
  console.log(report.join("\n"));
  console.log(`MATGIS Material: ${matgis.items.length} items, ${matgis.transactions.length} daily tx`);
  console.log(`Starter Suku Cadang & BBM: ${starter.items.length} items, ${starter.transactions.length} daily tx`);
  console.log(`\nORDERS=${dataset.orders.length} ITEMS=${dataset.order_items.length}`);
  console.log(`PROD_LOGS=${dataset.production_logs.length} DIST_LOGS=${dataset.distribution_logs.length} TITIPAN=${dataset.stock_titipan.length} INV_ITEMS=${dataset.inventory_items.length} INV_TX=${dataset.inventory_transactions.length} orphans=${extra.orphans}`);
  console.log(`Wrote ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
