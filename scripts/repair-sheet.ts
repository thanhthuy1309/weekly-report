/**
 * Sửa dữ liệu do bản web cũ ghi lên sheet có công thức.
 *   npx tsx scripts/repair-sheet.ts --sheet <SHEET_ID>            (chỉ xem, không ghi)
 *   npx tsx scripts/repair-sheet.ts --sheet <SHEET_ID> --apply    (ghi thật)
 * Việc làm:
 *  1. AI_Usage: xóa các dòng giá trị tĩnh web đã chèn (có row_id/task_row_id) để công thức FILTER ở A2 tràn lại,
 *     xóa cột header thừa row_id / task_row_id / updated_at. Không đụng ô công thức.
 *  2. Tasks: chuyển công việc nằm ngoài vùng 2–28 vào dòng trống đầu tiên trong 2–28 (chỉ ghi ô không có công thức),
 *     rồi xóa dòng cũ.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
import { sheets } from "@googleapis/sheets";
import { JWT } from "google-auth-library";

const arg = (k: string) => {
  const i = process.argv.indexOf(k);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const SHEET = arg("--sheet") || process.env.SHEET_ID!;
const APPLY = process.argv.includes("--apply");
const LAST_TASK_ROW = 28;
const EXTRA_AI_COLS = ["row_id", "task_row_id", "updated_at"];

const auth = new JWT({
  email: process.env.GOOGLE_SA_EMAIL,
  key: (process.env.GOOGLE_SA_PRIVATE_KEY ?? "").replace(/\\n/g, "\n"),
  scopes: ["https://www.googleapis.com/auth/spreadsheets"],
});
const api = sheets({ version: "v4", auth });
const col = (i: number) => {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};
type V = string | number | boolean;
const isF = (v: unknown) => typeof v === "string" && v.startsWith("=");
const empty = (v: unknown) => v === undefined || v === null || v === "";

async function grid(sheet: string, render: "FORMULA" | "UNFORMATTED_VALUE") {
  const r = await api.spreadsheets.values.get({ spreadsheetId: SHEET, range: `'${sheet}'!A1:ZZ`, valueRenderOption: render });
  return (r.data.values ?? []) as V[][];
}

async function main() {
  const meta = await api.spreadsheets.get({ spreadsheetId: SHEET, fields: "properties.title" });
  console.log(`Sheet: ${meta.data.properties?.title} (${SHEET}) — ${APPLY ? "GHI THẬT" : "CHỈ XEM (thêm --apply để ghi)"}`);
  const writes: { range: string; values: V[][] }[] = [];

  // ---------------- 1. AI_Usage
  const af = await grid("AI_Usage", "FORMULA");
  const head = (af[0] ?? []).map((h) => String(h ?? "").trim().toLowerCase());
  const extra = head.map((h, i) => (EXTRA_AI_COLS.includes(h) ? i : -1)).filter((i) => i >= 0);
  console.log(`\n# AI_Usage: header = ${JSON.stringify(af[0])}`);
  const idIdx = extra.filter((i) => head[i] !== "updated_at");
  const isInjected = (r: number) => idIdx.some((i) => !empty(af[r]?.[i]));
  // dòng mẫu: dòng ≥3 không bị chèn, có công thức ở cột C (dùng để khôi phục công thức bị ghi đè)
  let refRow = -1;
  for (let r = 2; r < af.length && refRow < 0; r++) if (!isInjected(r) && isF(af[r]?.[2])) refRow = r;
  const fromRef = (c: number, r: number): V | null => {
    if (refRow < 0 || c < 2 || !isF(af[refRow]?.[c])) return null;
    return String(af[refRow][c]).replace(new RegExp(`(\\$[A-Z]+)${refRow + 1}(?!\\d)`, "g"), `$1${r + 1}`);
  };
  for (let r = 1; r < af.length; r++) {
    const row = af[r] ?? [];
    if (!isInjected(r)) continue;
    const width = Math.max(row.length, head.length);
    const vals: V[] = [];
    const cleared: string[] = [];
    for (let c = 0; c < width; c++) {
      if (isF(row[c])) vals.push(row[c]); // giữ công thức
      else {
        const f = r > 1 ? fromRef(c, r) : null;
        vals.push(f ?? "");
        if (!empty(row[c])) cleared.push(`${col(c)}=${JSON.stringify(row[c]).slice(0, 40)}${f ? " (→ công thức)" : ""}`);
      }
    }
    console.log(`  dòng ${r + 1}: xóa ${cleared.join(", ")}`);
    writes.push({ range: `'AI_Usage'!A${r + 1}:${col(width - 1)}${r + 1}`, values: [vals] });
  }
  for (const i of extra) {
    console.log(`  header ${col(i)}1 "${af[0][i]}" → xóa`);
    writes.push({ range: `'AI_Usage'!${col(i)}1`, values: [[""]] });
  }

  // ---------------- 2. Tasks
  const tf = await grid("Tasks", "FORMULA");
  const tv = await grid("Tasks", "UNFORMATTED_VALUE");
  const th = (tf[0] ?? []).map((h) => String(h ?? "").trim().toLowerCase());
  const mi = th.indexOf("member_id");
  const ni = th.indexOf("task_name");
  const real = (r: number) => !empty(tv[r]?.[mi]) || !empty(tv[r]?.[ni]);
  const free: number[] = [];
  for (let r = 1; r < LAST_TASK_ROW; r++) if (!real(r)) free.push(r);
  console.log(`\n# Tasks: dòng trống trong 2–${LAST_TASK_ROW}: ${free.map((r) => r + 1).join(", ") || "(không còn)"}`);
  for (let r = LAST_TASK_ROW; r < tv.length; r++) {
    if (!real(r)) continue;
    const to = free.shift();
    if (to === undefined) {
      console.log(`  dòng ${r + 1}: KHÔNG còn chỗ trong 2–${LAST_TASK_ROW}, bỏ qua`);
      continue;
    }
    const src = tv[r];
    const dst: V[] = [];
    for (let c = 0; c < th.length; c++) {
      if (isF(tf[to]?.[c])) dst.push(tf[to][c]); // ô đích có công thức: giữ
      else dst.push(src[c] ?? "");
    }
    const clr: V[] = th.map((_, c) => (isF(tf[r]?.[c]) ? tf[r][c] : ""));
    console.log(`  dòng ${r + 1} "${src[ni]}" → dòng ${to + 1}`);
    writes.push({ range: `'Tasks'!A${to + 1}:${col(th.length - 1)}${to + 1}`, values: [dst] });
    writes.push({ range: `'Tasks'!A${r + 1}:${col(th.length - 1)}${r + 1}`, values: [clr] });
  }

  if (!writes.length) return console.log("\nKhông có gì cần sửa.");
  if (!APPLY) return console.log(`\n${writes.length} vùng sẽ được ghi. Chạy lại với --apply.`);
  await api.spreadsheets.values.batchUpdate({ spreadsheetId: SHEET, requestBody: { valueInputOption: "USER_ENTERED", data: writes } });
  console.log(`\nĐã ghi ${writes.length} vùng.`);
}
main().catch((e) => {
  console.error("Lỗi:", e.message);
  process.exit(1);
});
