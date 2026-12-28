import "server-only";
import { env } from "./env";
import { HttpError } from "./errors";
import { ROADMAP_ITEMS, ROADMAP_STATUSES, type RoadmapStatus } from "./roadmap";
import { appendRows, ensureColumns, ensureSheet, forgetTitles, get, readTables, str, updateCells, type Row, type Table } from "./sheets";

const SHEET = "Roadmap";
/** `title` chỉ để người mở Sheet đọc cho dễ, web không đọc lại. */
const COLS = ["item_id", "title", "status", "note", "updated_at", "updated_by"];

export interface RoadmapRow {
  status: RoadmapStatus;
  note: string;
  updated_at: string;
  updated_by: string;
}

async function readSheet(): Promise<Table> {
  const t = (await readTables(env.sheetId, [SHEET]))[SHEET];
  if (t.header.length) return t;
  // Có thể instance khác vừa tạo sheet mà danh sách sheet lưu tạm ở đây chưa biết
  forgetTitles(env.sheetId);
  return (await readTables(env.sheetId, [SHEET]))[SHEET];
}

/** Dòng hiện hành của từng việc. Lỡ trùng (hai người cùng ghi lần đầu) thì lấy dòng mới nhất. */
function currentRows(t: Table): Map<string, Row> {
  const out = new Map<string, Row>();
  for (const r of t.rows) {
    const id = str(get(t, r, "item_id"));
    if (!id) continue;
    const old = out.get(id);
    if (!old || str(get(t, r, "updated_at")) >= str(get(t, old, "updated_at"))) out.set(id, r);
  }
  return out;
}

function toRow(t: Table, r: Row): RoadmapRow {
  const s = str(get(t, r, "status")).toUpperCase() as RoadmapStatus;
  return {
    status: ROADMAP_STATUSES.includes(s) ? s : "TODO",
    note: str(get(t, r, "note")),
    updated_at: str(get(t, r, "updated_at")),
    updated_by: str(get(t, r, "updated_by")),
  };
}

export async function readRoadmap(): Promise<Record<string, RoadmapRow>> {
  const t = await readSheet();
  return Object.fromEntries([...currentRows(t)].map(([id, r]) => [id, toRow(t, r)]));
}

export async function saveRoadmap(
  id: string,
  patch: { status?: RoadmapStatus; note?: string },
  expectedUpdatedAt: string,
  userId: string,
): Promise<RoadmapRow> {
  const item = ROADMAP_ITEMS.find((i) => i.id === id);
  if (!item) throw new HttpError(404, "Không tìm thấy việc này trong lộ trình");

  let t = await readSheet();
  if (!t.header.length) {
    try {
      await ensureSheet(env.sheetId, SHEET, COLS);
    } catch (e) {
      // người khác vừa tạo xong cùng lúc thì dùng tiếp, còn lại là lỗi thật
      forgetTitles(env.sheetId);
      if (!(await readTables(env.sheetId, [SHEET]))[SHEET].header.length) throw e;
    }
    t = await readSheet();
  }
  await ensureColumns(env.sheetId, t, COLS);

  const row = currentRows(t).get(id);
  const cur: RoadmapRow = row ? toRow(t, row) : { status: "TODO", note: "", updated_at: "", updated_by: "" };
  if (cur.updated_at !== expectedUpdatedAt) throw new HttpError(409, "Việc này vừa được người khác cập nhật. Đã tải lại bản mới nhất, vui lòng kiểm tra rồi lưu lại.");

  const next: RoadmapRow = {
    status: patch.status ?? cur.status,
    note: patch.note ?? cur.note,
    updated_at: new Date().toISOString(),
    updated_by: userId,
  };
  const fields = { item_id: id, title: item.title, ...next };
  if (row) await updateCells(env.sheetId, t, [{ rowNumber: row.rowNumber, fields }]);
  else await appendRows(env.sheetId, t, [fields]);
  return next;
}
