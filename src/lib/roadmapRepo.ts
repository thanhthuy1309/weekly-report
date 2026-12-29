import "server-only";
import { env } from "./env";
import { HttpError } from "./errors";
import { ROADMAP_STATUSES, parentOf, roadmapItem, statusFromTasks, subItems, type RoadmapStatus } from "./roadmap";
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

/** expectedUpdatedAt = null: ghi không cần so phiên bản (tự đổi theo công việc). */
export async function saveRoadmap(
  id: string,
  patch: { status?: RoadmapStatus; note?: string },
  expectedUpdatedAt: string | null,
  userId: string,
): Promise<RoadmapRow> {
  const item = roadmapItem(id);
  if (!item) throw new HttpError(404, "Không tìm thấy việc này trong lộ trình");
  if (patch.status && subItems(id).length) throw new HttpError(400, "Việc này đã tách theo từng người, vui lòng tích mục của từng người");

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

  const rows = currentRows(t);
  const row = rows.get(id);
  const parentRow = rows.get(parentOf(id) ?? ""); // tiến độ lưu trước khi tách
  const cur: RoadmapRow = row ? toRow(t, row) : { status: parentRow ? toRow(t, parentRow).status : "TODO", note: "", updated_at: "", updated_by: "" };
  if (expectedUpdatedAt !== null && cur.updated_at !== expectedUpdatedAt) throw new HttpError(409, "Việc này vừa được người khác cập nhật. Đã tải lại bản mới nhất, vui lòng kiểm tra rồi lưu lại.");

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

/**
 * Đổi trạng thái việc lộ trình theo các công việc đang gắn: tất cả DONE thì Xong, còn lại là Đang làm.
 * Công việc đã lưu xong trước đó nên lỗi ở đây chỉ trả về warning, không làm hỏng thao tác lưu.
 */
export async function syncRoadmapStatus(
  id: string,
  loadTasks: () => Promise<{ roadmap_id: string; status: string }[]>,
  userId: string,
): Promise<{ changed?: RoadmapStatus; warning?: string }> {
  if (subItems(id).length) return { warning: "Việc lộ trình này đã tách theo từng người. Chọn lại mục của người làm ở ô «Thuộc lộ trình» để tự cập nhật tiến độ." };
  try {
    const status = statusFromTasks(await loadTasks(), id);
    if (!status || (await readRoadmap())[id]?.status === status) return {};
    await saveRoadmap(id, { status }, null, userId);
    return { changed: status };
  } catch (e) {
    console.error("Không cập nhật được lộ trình", e);
    return { warning: `Đã lưu công việc nhưng chưa cập nhật được Lộ trình AI: ${e instanceof Error ? e.message : e}` };
  }
}
