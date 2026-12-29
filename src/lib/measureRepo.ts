import "server-only";
import { env } from "./env";
import { NO_MEASURE, entryFromTask, formatMdWeeks, hoursPerUnit, isWorkType, parseMdWeeks, WORK_TYPE_INFO, type MeasureEntry } from "./measure";
import { openSheet, readSheets } from "./sheetStore";
import { appendRows, bool, get, num, serialToIso, str, updateCells, type Cell, type Row, type Table } from "./sheets";
import type { Task, WeekData } from "./types";

const SHEET = "Nhật ký đo";
/** 12 cột đầu đúng mẫu đo, không đổi tên hay thứ tự. Các cột sau để web nhận ra dòng của công việc nào. */
const COLS = [
  "Ngày xong", "Người làm", "Mã ticket", "Loại việc", "Dự án cho phép AI", "Có dùng AI không", "Khối lượng", "Đơn vị", "Giờ thực tế", "Số lần sửa lại", "Giờ trên mỗi đơn vị", "Ghi chú",
  "client", "task_row_id", "md_weeks", "updated_at", "updated_by", "deleted",
];

const toDate = (v: Cell) => (typeof v === "number" ? serialToIso(v) : str(v));

export async function readMeasure(): Promise<MeasureEntry[]> {
  const [t] = await readSheets(SHEET);
  const out = new Map<string, MeasureEntry>();
  for (const r of t.rows) {
    const s = (c: string) => str(get(t, r, c));
    const work_type = s("Loại việc");
    if (!isWorkType(work_type) || bool(get(t, r, "deleted"))) continue;
    const key = s("task_row_id") || `row-${r.rowNumber}`;
    out.set(key, {
      key,
      task_row_id: s("task_row_id"),
      done_date: toDate(get(t, r, "Ngày xong")),
      person: s("Người làm"),
      ticket: s("Mã ticket"),
      client: s("client"),
      work_type,
      ai_allowed: s("Dự án cho phép AI"),
      ai_used: s("Có dùng AI không"),
      qty: num(get(t, r, "Khối lượng")),
      hours: num(get(t, r, "Giờ thực tế")),
      rework: num(get(t, r, "Số lần sửa lại")),
      note: s("Ghi chú"),
      md_weeks: parseMdWeeks(s("md_weeks")),
      updated_at: s("updated_at"),
    });
  }
  return [...out.values()];
}

const rowsByTask = (t: Table) => new Map(t.rows.map((r): [string, Row] => [str(get(t, r, "task_row_id")), r]).filter(([id]) => id));

/** Ghi số đo của các công việc: mỗi công việc một dòng, lưu lại thì cập nhật đúng dòng đó. "Không đo" thì bỏ dòng cũ nếu có. */
export async function syncMeasure(week: WeekData, tasks: Task[], userId: string): Promise<void> {
  const measured = tasks.filter((t) => isWorkType(t.work_type));
  const skipped = tasks.filter((t) => t.work_type === NO_MEASURE);
  if (!measured.length && !skipped.length) return;
  const t = measured.length ? await openSheet(SHEET, COLS) : (await readSheets(SHEET))[0];
  const rows = rowsByTask(t);
  const stamp = { updated_at: new Date().toISOString(), updated_by: userId };
  const updates: { rowNumber: number; fields: Record<string, Cell> }[] = [];
  const adds: Record<string, Cell>[] = [];
  for (const task of measured) {
    const row = rows.get(task.row_id);
    const e = entryFromTask(task, week, row ? parseMdWeeks(str(get(t, row, "md_weeks"))) : {});
    const fields: Record<string, Cell> = {
      "Ngày xong": e.done_date,
      "Người làm": e.person,
      "Mã ticket": e.ticket,
      "Loại việc": e.work_type,
      "Dự án cho phép AI": e.ai_allowed,
      "Có dùng AI không": e.ai_used,
      "Khối lượng": e.qty,
      "Đơn vị": WORK_TYPE_INFO[e.work_type].unit,
      "Giờ thực tế": e.hours,
      "Số lần sửa lại": e.rework,
      "Giờ trên mỗi đơn vị": hoursPerUnit([e]) ?? "",
      "Ghi chú": e.note,
      client: e.client,
      task_row_id: e.task_row_id,
      md_weeks: formatMdWeeks(e.md_weeks),
      ...stamp,
      deleted: "",
    };
    if (row) updates.push({ rowNumber: row.rowNumber, fields });
    else adds.push(fields);
  }
  for (const task of skipped) {
    const row = rows.get(task.row_id);
    if (row && !bool(get(t, row, "deleted"))) updates.push({ rowNumber: row.rowNumber, fields: { deleted: "Y", ...stamp } });
  }
  await updateCells(env.sheetId, t, updates);
  await appendRows(env.sheetId, t, adds);
}

export async function removeMeasure(taskRowId: string, userId: string): Promise<void> {
  const [t] = await readSheets(SHEET);
  const row = rowsByTask(t).get(taskRowId);
  if (row) await updateCells(env.sheetId, t, [{ rowNumber: row.rowNumber, fields: { deleted: "Y", updated_at: new Date().toISOString(), updated_by: userId } }]);
}

/** Công việc đã lưu xong trước đó nên lỗi ghi số đo chỉ trả về lời nhắc, không làm hỏng thao tác lưu. */
export async function measureWarning(run: () => Promise<void>): Promise<string | undefined> {
  try {
    await run();
  } catch (e) {
    console.error("Không ghi được Nhật ký đo", e);
    return `Đã lưu công việc nhưng chưa cập nhật được Nhật ký đo: ${e instanceof Error ? e.message : e}. Mở công việc và bấm Lưu lại để ghi.`;
  }
}
