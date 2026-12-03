/** Liệt kê các vùng bị khóa (protected ranges) của Sheet: npx tsx scripts/list-protections.ts */
import { config } from "dotenv";
config({ path: ".env.local" });
import { sheets } from "@googleapis/sheets";
import { JWT } from "google-auth-library";

const auth = new JWT({
  email: process.env.GOOGLE_SA_EMAIL,
  key: (process.env.GOOGLE_SA_PRIVATE_KEY ?? "").replace(/\\n/g, "\n"),
  scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});
const api = sheets({ version: "v4", auth });
async function main() {
const r = await api.spreadsheets.get({
  spreadsheetId: process.env.SHEET_ID!,
  fields: "sheets(properties(title,sheetId,gridProperties(columnCount,rowCount)),protectedRanges)",
});
for (const s of r.data.sheets ?? []) {
  const p = s.properties!;
  console.log(`\n# ${p.title}  (${p.gridProperties?.rowCount} hàng × ${p.gridProperties?.columnCount} cột)`);
  for (const pr of s.protectedRanges ?? []) {
    const rg = pr.range ?? {};
    const whole = rg.startColumnIndex === undefined && rg.startRowIndex === undefined;
    console.log(
      `  - "${pr.description ?? ""}" ${whole ? "CẢ SHEET" : `hàng ${rg.startRowIndex ?? 0}-${rg.endRowIndex ?? "∞"}, cột ${rg.startColumnIndex ?? 0}-${rg.endColumnIndex ?? "∞"}`}` +
        ` | warningOnly=${!!pr.warningOnly} | editors=${(pr.editors?.users ?? []).join(", ") || "(chỉ chủ)"}` +
        (pr.unprotectedRanges?.length ? ` | trừ ${pr.unprotectedRanges.length} vùng` : ""),
    );
  }
}
}
main().catch((e) => { console.error("Lỗi:", e.message); process.exit(1); });
