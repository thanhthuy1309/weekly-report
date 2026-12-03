import "server-only";
import { sheetsApi } from "./google";

export type Cell = string | number | boolean | null;

export interface Row {
  rowNumber: number; // số dòng trong sheet (1-based)
  values: Cell[];
}

export interface Table {
  sheet: string;
  header: string[];
  rows: Row[];
}

export function colLetter(index0: number): string {
  let n = index0 + 1;
  let s = "";
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

const q = (sheet: string) => `'${sheet.replace(/'/g, "''")}'`;

/** Đọc nhiều sheet trong 1 lần gọi. Sheet không tồn tại -> trả về bảng rỗng. */
export async function readTables(spreadsheetId: string, names: string[]): Promise<Record<string, Table>> {
  const titles = await sheetTitles(spreadsheetId);
  const exist = names.filter((n) => titles.has(n));
  const out: Record<string, Table> = {};
  for (const n of names) out[n] = { sheet: n, header: [], rows: [] };
  if (!exist.length) return out;
  const res = await sheetsApi().spreadsheets.values.batchGet({
    spreadsheetId,
    ranges: exist.map((n) => `${q(n)}!A1:ZZ`),
    valueRenderOption: "UNFORMATTED_VALUE",
    dateTimeRenderOption: "SERIAL_NUMBER",
  });
  res.data.valueRanges?.forEach((vr, i) => {
    const values = (vr.values ?? []) as Cell[][];
    const header = (values[0] ?? []).map((h) => String(h ?? "").trim());
    out[exist[i]] = {
      sheet: exist[i],
      header,
      rows: values.slice(1).map((v, j) => ({ rowNumber: j + 2, values: v })),
    };
  });
  return out;
}

/** Tìm cột theo tên (không phân biệt hoa thường). */
export function colIndex(t: Table, name: string): number {
  const n = name.toLowerCase();
  return t.header.findIndex((h) => h.toLowerCase() === n);
}

export function get(t: Table, r: Row, name: string): Cell {
  const i = colIndex(t, name);
  return i < 0 ? null : (r.values[i] ?? null);
}

export function str(v: Cell): string {
  return v === null || v === undefined ? "" : String(v).trim();
}
export function num(v: Cell, d = 0): number {
  if (v === null || v === undefined || v === "") return d;
  const n = typeof v === "number" ? v : parseFloat(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : d;
}
export function bool(v: Cell): boolean {
  if (typeof v === "boolean") return v;
  return ["Y", "YES", "TRUE", "1", "✓", "✔"].includes(String(v ?? "").trim().toUpperCase());
}

/** Thêm cột còn thiếu vào cuối dòng tiêu đề. */
export async function ensureColumns(spreadsheetId: string, t: Table, cols: string[]) {
  const missing = cols.filter((c) => colIndex(t, c) < 0);
  if (!missing.length) return;
  const start = t.header.length;
  await sheetsApi().spreadsheets.values.update({
    spreadsheetId,
    range: `${q(t.sheet)}!${colLetter(start)}1`,
    valueInputOption: "RAW",
    requestBody: { values: [missing] },
  });
  t.header.push(...missing);
}

/** Ghi một số ô của nhiều dòng trong một lần gọi. */
export async function updateCells(
  spreadsheetId: string,
  t: Table,
  updates: { rowNumber: number; fields: Record<string, Cell> }[],
) {
  const data: { range: string; values: Cell[][] }[] = [];
  for (const u of updates) {
    for (const [k, v] of Object.entries(u.fields)) {
      const i = colIndex(t, k);
      if (i < 0) continue;
      data.push({ range: `${q(t.sheet)}!${colLetter(i)}${u.rowNumber}`, values: [[v ?? ""]] });
    }
  }
  if (!data.length) return;
  for (let i = 0; i < data.length; i += 500) {
    await sheetsApi().spreadsheets.values.batchUpdate({
      spreadsheetId,
      requestBody: { valueInputOption: "RAW", data: data.slice(i, i + 500) },
    });
  }
}

/** Thêm dòng mới ở cuối bảng (append là thao tác nguyên tử phía Google). */
export async function appendRows(spreadsheetId: string, t: Table, objs: Record<string, Cell>[]) {
  if (!objs.length) return;
  const values = objs.map((o) => {
    const row: Cell[] = t.header.map(() => "");
    for (const [k, v] of Object.entries(o)) {
      const i = colIndex(t, k);
      if (i >= 0) row[i] = v ?? "";
    }
    // bỏ ô trống ở cuối để không đè lên cột ghi chú
    while (row.length && row[row.length - 1] === "") row.pop();
    return row;
  });
  await sheetsApi().spreadsheets.values.append({
    spreadsheetId,
    range: `${q(t.sheet)}!A1`,
    valueInputOption: "RAW",
    insertDataOption: "INSERT_ROWS",
    requestBody: { values },
  });
}

const titleCache = new Map<string, { at: number; map: Map<string, number> }>();
async function sheetMeta(spreadsheetId: string): Promise<Map<string, number>> {
  const c = titleCache.get(spreadsheetId);
  if (c && Date.now() - c.at < 5 * 60_000) return c.map;
  const res = await sheetsApi().spreadsheets.get({ spreadsheetId, fields: "sheets.properties(sheetId,title)" });
  const map = new Map<string, number>();
  for (const s of res.data.sheets ?? []) map.set(s.properties?.title ?? "", s.properties?.sheetId ?? 0);
  titleCache.set(spreadsheetId, { at: Date.now(), map });
  return map;
}
export async function sheetTitles(spreadsheetId: string) {
  return new Set((await sheetMeta(spreadsheetId)).keys());
}

/** Xóa hẳn các dòng (xóa từ dưới lên để số dòng không bị lệch). */
export async function deleteRows(spreadsheetId: string, sheet: string, rowNumbers: number[]) {
  if (!rowNumbers.length) return;
  const sheetId = (await sheetMeta(spreadsheetId)).get(sheet);
  if (sheetId === undefined) throw new Error(`Không thấy sheet ${sheet}`);
  const sorted = [...new Set(rowNumbers)].sort((a, b) => b - a);
  await sheetsApi().spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: sorted.map((r) => ({
        deleteDimension: { range: { sheetId, dimension: "ROWS", startIndex: r - 1, endIndex: r } },
      })),
    },
  });
}

/** Xóa giá trị từ dòng 2 trở xuống của các cột chỉ định (giữ tiêu đề). */
export async function clearBody(spreadsheetId: string, ranges: { sheet: string; cols?: string }[]) {
  await sheetsApi().spreadsheets.values.batchClear({
    spreadsheetId,
    requestBody: { ranges: ranges.map((r) => `${q(r.sheet)}!${r.cols ? r.cols.replace(":", "2:") : "A2:ZZ"}`) },
  });
}

/** Ghi một khối giá trị bắt đầu tại ô chỉ định. */
export async function writeBlock(spreadsheetId: string, sheet: string, startCell: string, values: Cell[][]) {
  if (!values.length) return;
  await sheetsApi().spreadsheets.values.update({
    spreadsheetId,
    range: `${q(sheet)}!${startCell}`,
    valueInputOption: "RAW",
    requestBody: { values: values.map((r) => r.map((v) => v ?? "")) },
  });
}

/** Tạo sheet mới nếu chưa có, ghi dòng tiêu đề. */
export async function ensureSheet(spreadsheetId: string, title: string, header: string[], hidden = false) {
  const titles = await sheetTitles(spreadsheetId);
  if (titles.has(title)) return false;
  await sheetsApi().spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: { requests: [{ addSheet: { properties: { title, hidden } } }] },
  });
  titleCache.delete(spreadsheetId);
  await writeBlock(spreadsheetId, title, "A1", [header]);
  return true;
}

/** Ngày dạng serial của Google Sheets -> YYYY-MM-DD. */
export function serialToIso(n: number): string {
  const d = new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000);
  return d.toISOString().slice(0, 10);
}
