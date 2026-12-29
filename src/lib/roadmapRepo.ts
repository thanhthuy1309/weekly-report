import "server-only";
import { env } from "./env";
import { HttpError } from "./errors";
import { OWNERS, ROADMAP_STATUSES, isSubId, roadmapItem, statusFromTasks, type Owner, type RoadmapStatus, type SubItem } from "./roadmap";
import { appendRows, bool, ensureColumns, ensureSheet, forgetTitles, get, readTables, str, updateCells, type Row, type Table } from "./sheets";

const SHEET = "Roadmap";
/** `title` chỉ để người mở Sheet đọc cho dễ, web không đọc lại. */
const COLS = ["item_id", "title", "status", "note", "updated_at", "updated_by"];
const SUB_SHEET = "Roadmap_Subitems";
/** Xóa mục con chỉ đánh dấu `deleted`: số dòng không bị lệch khi nhiều người cùng ghi, và khôi phục được. */
const SUB_COLS = ["sub_id", "item_id", "title", "owner", "status", "updated_at", "updated_by", "deleted"];

export interface RoadmapRow {
  status: RoadmapStatus;
  note: string;
  updated_at: string;
  updated_by: string;
}
export type SubRow = Omit<SubItem, "updated_by_name"> & { updated_by: string };

async function readSheets(...names: string[]): Promise<Table[]> {
  let t = await readTables(env.sheetId, names);
  if (names.some((n) => !t[n].header.length)) {
    // Có thể instance khác vừa tạo sheet mà danh sách sheet lưu tạm ở đây chưa biết
    forgetTitles(env.sheetId);
    t = await readTables(env.sheetId, names);
  }
  return names.map((n) => t[n]);
}

/** Đọc sheet để ghi: tạo sheet và cột còn thiếu nếu cần. */
async function openSheet(name: string, cols: string[]): Promise<Table> {
  let [t] = await readSheets(name);
  if (!t.header.length) {
    try {
      await ensureSheet(env.sheetId, name, cols);
    } catch (e) {
      // người khác vừa tạo xong cùng lúc thì dùng tiếp, còn lại là lỗi thật
      if (!(await readSheets(name))[0].header.length) throw e;
    }
    [t] = await readSheets(name);
  }
  await ensureColumns(env.sheetId, t, cols);
  return t;
}

/** Dòng hiện hành của từng việc. Lỡ trùng (hai người cùng ghi lần đầu) thì lấy dòng mới nhất. */
function currentRows(t: Table): Map<string, Row> {
  const out = new Map<string, Row>();
  for (const r of t.rows) {
    const id = str(get(t, r, "item_id"));
    if (!roadmapItem(id)) continue;
    const old = out.get(id);
    if (!old || str(get(t, r, "updated_at")) >= str(get(t, old, "updated_at"))) out.set(id, r);
  }
  return out;
}

const toStatus = (v: string): RoadmapStatus => {
  const s = v.toUpperCase() as RoadmapStatus;
  return ROADMAP_STATUSES.includes(s) ? s : "TODO";
};

function toRow(t: Table, r: Row): RoadmapRow {
  return {
    status: toStatus(str(get(t, r, "status"))),
    note: str(get(t, r, "note")),
    updated_at: str(get(t, r, "updated_at")),
    updated_by: str(get(t, r, "updated_by")),
  };
}

function subRows(t: Table): { row: Row; sub: SubRow }[] {
  return t.rows
    .filter((r) => str(get(t, r, "sub_id")) && roadmapItem(str(get(t, r, "item_id"))) && !bool(get(t, r, "deleted")))
    .map((r) => {
      const owner = str(get(t, r, "owner")) as Owner;
      return {
        row: r,
        sub: {
          id: str(get(t, r, "sub_id")),
          item_id: str(get(t, r, "item_id")),
          title: str(get(t, r, "title")),
          owner: OWNERS.includes(owner) ? owner : "all",
          status: toStatus(str(get(t, r, "status"))),
          updated_at: str(get(t, r, "updated_at")),
          updated_by: str(get(t, r, "updated_by")),
        },
      };
    });
}

export async function readRoadmap(): Promise<{ rows: Record<string, RoadmapRow>; subs: SubRow[] }> {
  const [t, st] = await readSheets(SHEET, SUB_SHEET);
  return { rows: Object.fromEntries([...currentRows(t)].map(([id, r]) => [id, toRow(t, r)])), subs: subRows(st).map((x) => x.sub) };
}

const CONFLICT = "vừa được người khác cập nhật. Đã tải lại bản mới nhất, vui lòng kiểm tra rồi lưu lại.";

/** expectedUpdatedAt = null: ghi không cần so phiên bản (tự đổi theo công việc). */
export async function saveRoadmap(
  id: string,
  patch: { status?: RoadmapStatus; note?: string },
  expectedUpdatedAt: string | null,
  userId: string,
): Promise<RoadmapRow> {
  const item = roadmapItem(id);
  if (!item) throw new HttpError(404, "Không tìm thấy việc này trong lộ trình");
  if (patch.status && (await readRoadmap()).subs.some((s) => s.item_id === id))
    throw new HttpError(409, "Việc này đã có mục con nên trạng thái tự tính theo mục con. Đã tải lại bản mới nhất.");

  const t = await openSheet(SHEET, COLS);
  const row = currentRows(t).get(id);
  const cur: RoadmapRow = row ? toRow(t, row) : { status: "TODO", note: "", updated_at: "", updated_by: "" };
  if (expectedUpdatedAt !== null && cur.updated_at !== expectedUpdatedAt) throw new HttpError(409, `Việc này ${CONFLICT}`);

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

// --------------------------------------------------------------------------- mục con
export async function addSubItem(itemId: string, input: { title: string; owner: Owner }, userId: string): Promise<SubRow> {
  if (!roadmapItem(itemId)) throw new HttpError(404, "Không tìm thấy việc này trong lộ trình");
  const t = await openSheet(SUB_SHEET, SUB_COLS);
  const sub: SubRow = {
    id: `${itemId}.${crypto.randomUUID().slice(0, 8)}`,
    item_id: itemId,
    title: input.title,
    owner: input.owner,
    status: "TODO",
    updated_at: new Date().toISOString(),
    updated_by: userId,
  };
  const { id, ...rest } = sub;
  await appendRows(env.sheetId, t, [{ sub_id: id, ...rest }]);
  return sub;
}

async function findSub(id: string) {
  const [t] = await readSheets(SUB_SHEET);
  const found = subRows(t).find((x) => x.sub.id === id);
  if (!found) throw new HttpError(404, "Mục con này không còn, có thể người khác vừa xóa");
  return { t, ...found };
}

export async function saveSubItem(
  id: string,
  patch: { title?: string; owner?: Owner; status?: RoadmapStatus },
  expectedUpdatedAt: string | null,
  userId: string,
): Promise<SubRow> {
  const { t, row, sub } = await findSub(id);
  if (expectedUpdatedAt !== null && sub.updated_at !== expectedUpdatedAt) throw new HttpError(409, `Mục con này ${CONFLICT}`);
  const next: SubRow = {
    ...sub,
    title: patch.title ?? sub.title,
    owner: patch.owner ?? sub.owner,
    status: patch.status ?? sub.status,
    updated_at: new Date().toISOString(),
    updated_by: userId,
  };
  const { title, owner, status, updated_at, updated_by } = next;
  await updateCells(env.sheetId, t, [{ rowNumber: row.rowNumber, fields: { title, owner, status, updated_at, updated_by } }]);
  return next;
}

export async function deleteSubItem(id: string, userId: string): Promise<void> {
  const { t, row } = await findSub(id);
  await ensureColumns(env.sheetId, t, SUB_COLS);
  await updateCells(env.sheetId, t, [{ rowNumber: row.rowNumber, fields: { deleted: "Y", updated_at: new Date().toISOString(), updated_by: userId } }]);
}

/**
 * Đổi trạng thái việc lộ trình (hoặc mục con) theo các công việc đang gắn: tất cả DONE thì Xong, còn lại là Đang làm.
 * Công việc đã lưu xong trước đó nên lỗi ở đây chỉ trả về warning, không làm hỏng thao tác lưu.
 */
export async function syncRoadmapStatus(
  id: string,
  loadTasks: () => Promise<{ roadmap_id: string; status: string }[]>,
  userId: string,
): Promise<{ changed?: RoadmapStatus; warning?: string }> {
  try {
    const status = statusFromTasks(await loadTasks(), id);
    if (!status) return {};
    if (isSubId(id)) {
      if ((await findSub(id)).sub.status === status) return {};
      await saveSubItem(id, { status }, null, userId);
      return { changed: status };
    }
    const { rows, subs } = await readRoadmap();
    if (subs.some((s) => s.item_id === id))
      return { warning: "Việc lộ trình này đã có mục con nên không tự đổi trạng thái. Chọn mục con ở ô «Thuộc lộ trình» để tự cập nhật tiến độ." };
    if (rows[id]?.status === status) return {};
    await saveRoadmap(id, { status }, null, userId);
    return { changed: status };
  } catch (e) {
    console.error("Không cập nhật được lộ trình", e);
    return { warning: `Đã lưu công việc nhưng chưa cập nhật được Lộ trình AI: ${e instanceof Error ? e.message : e}` };
  }
}
