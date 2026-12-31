import "server-only";
import { randomUUID } from "crypto";
import { env } from "./env";
import { driveApi } from "./google";
import {
  appendRows,
  bool,
  clearBody,
  colIndex,
  colLetter,
  ensureColumns,
  ensureSheet,
  get,
  isFormula,
  isoToSerial,
  keepFormulas,
  num,
  readTables,
  sameCell,
  serialToIso,
  str,
  updateCells,
  writeBlock,
  type Cell,
  type Row,
  type Table,
} from "./sheets";
import { normalizeLink } from "./roadmap";
import {
  activeMembers,
  availableMd,
  deriveWeek,
  isAiUsed,
  aiSummaryLines,
  leaderCommentRows,
  withFixedResourceComment,
  leaveNoteText,
  mdDays,
  mergeLeaderComments,
  periodText,
  renumberTasks,
} from "./calc";
import { AI_AREA_VALUES, DAY_CODES, STATUSES } from "./types";
import type {
  BackupWeek,
  DriveImage,
  Lists,
  Member,
  Task,
  TeamTextRow,
  UserRecord,
  WeekConfig,
  WeekData,
} from "./types";

import { HttpError } from "./errors";
import { callAppsScript } from "./appsScript";
import { fillKrRows } from "./autoTranslate";
export { HttpError };

// --------------------------------------------------------------------------- tên cột
const S = {
  tasks: "Tasks",
  ai: "AI_Usage",
  members: "Members",
  config: "Config",
  text: "Team_Text",
  lists: "Lists",
  users: "Users",
  log: "Export_Log",
} as const;

const TASK_NEW_COLS = ["row_id", "updated_at", "updated_by", "image_file_id", "roadmap_id", "work_type", "ai_allowed", "rework"];
const MEMBER_NEW_COLS = ["active", "sort_order"];
/** Cột Tasks do công thức của Sheet gốc tính: có công thức thì không bao giờ ghi đè. */
const TASK_DERIVED = new Set(["period", "ai_used", "member_name (auto)", "check (auto)"]);
/** Sheet cần biết ô nào là công thức. AI_Usage tính hoàn toàn bằng công thức nên web không ghi vào. */
const FORMULA_SHEETS = ["Tasks", "Members", "Config"];
export const USER_COLS = [
  "user_id",
  "full_name",
  "email",
  "phone",
  "password_hash",
  "role",
  "member_id",
  "must_change_password",
  "active",
  "failed_attempts",
  "locked_until",
  "session_version",
  "created_at",
  "updated_at",
  "last_login_at",
];
const LOG_COLS = ["exported_at", "user_id", "file_name", "drive_file_id", "drive_url", "slide_count"];
const LIST_HEADERS: Record<keyof Lists, string> = {
  status: "status",
  ai_area: "ai_area",
  client: "client",
  day: "Day",
  aem_tools: "AEM Tools",
  ai_tools: "AI Tool",
};

const nowIso = () => new Date().toISOString();
const isRealTaskRow = (t: Table, r: Row) => !!str(get(t, r, "member_id")) || !!str(get(t, r, "task_name"));

// --------------------------------------------------------------------------- cache đọc
const cache = new Map<string, { at: number; data: WeekData }>();
const TTL = 30_000;
export function invalidate(fileId?: string) {
  if (fileId) cache.delete(fileId);
  else cache.clear();
}

// --------------------------------------------------------------------------- map dòng -> đối tượng
function toTask(t: Table, r: Row): Task {
  const start = str(get(t, r, "Start")).toUpperCase();
  const end = str(get(t, r, "End")).toUpperCase();
  return {
    row_id: str(get(t, r, "row_id")),
    member_id: str(get(t, r, "member_id")),
    task_no: num(get(t, r, "task_no"), r.rowNumber - 1),
    client: str(get(t, r, "client")),
    task_name: str(get(t, r, "task_name")),
    start,
    end,
    period: str(get(t, r, "period")) || periodText(start, end),
    qty: num(get(t, r, "qty")),
    md: num(get(t, r, "md")),
    ai_effect_md: num(get(t, r, "AI_effect_md")),
    status: str(get(t, r, "status")).toUpperCase(),
    tools: str(get(t, r, "tools")),
    ai_area: str(get(t, r, "AI_area")),
    ai_uses: str(get(t, r, "AI_uses")),
    ai_used: bool(get(t, r, "ai_used")),
    highlight: bool(get(t, r, "highlight")),
    comment: str(get(t, r, "comment")),
    image_path: str(get(t, r, "image_path")),
    image_file_id: str(get(t, r, "image_file_id")),
    roadmap_id: normalizeLink(str(get(t, r, "roadmap_id"))),
    work_type: str(get(t, r, "work_type")),
    ai_allowed: str(get(t, r, "ai_allowed")),
    rework: num(get(t, r, "rework")),
    updated_at: str(get(t, r, "updated_at")),
    updated_by: str(get(t, r, "updated_by")),
  };
}

function toMember(t: Table, r: Row, standardMd: number, idx: number): Member {
  const leave = str(get(t, r, "leave_day"));
  const availRaw = get(t, r, "available_md");
  const avail = availRaw === null || availRaw === "" ? availableMd(leave, standardMd) : num(availRaw, standardMd);
  const activeRaw = get(t, r, "active");
  return {
    member_id: str(get(t, r, "member_id")),
    name_kr: str(get(t, r, "name_kr")),
    name_vn: str(get(t, r, "name_vn")),
    role_kr: str(get(t, r, "role_kr")),
    role_vn: str(get(t, r, "role_vn")),
    available_md: avail,
    leave_day: leave,
    leave_note: str(get(t, r, "leave_note")) || leaveNoteText(leave, avail),
    leave_plan: str(get(t, r, "leave_plan")),
    leave_plan_note: str(get(t, r, "leave_plan_note")),
    active: activeRaw === null || activeRaw === "" ? true : bool(activeRaw),
    sort_order: num(get(t, r, "sort_order"), idx + 1),
  };
}

function readConfig(t: Table): WeekConfig {
  const kv = new Map<string, Cell>();
  for (const r of t.rows) {
    const k = str(r.values[0]).replace(/\s*\(auto\)$/, "");
    if (k) kv.set(k, r.values[1] ?? null);
  }
  let wd = kv.get("write_date") ?? "";
  if (typeof wd === "number") wd = serialToIso(wd);
  const writeDate = str(wd);
  const der = deriveWeek(writeDate);
  const s = (k: string) => {
    const v = kv.get(k);
    return typeof v === "number" && v > 30000 ? serialToIso(v) : str(v ?? "");
  };
  return {
    team_name_kr: s("team_name_kr"),
    team_name_vn: s("team_name_vn"),
    writer: s("writer"),
    write_date: writeDate,
    week_start: der?.week_start ?? s("week_start"),
    week_end: der?.week_end ?? s("week_end"),
    week_label_kr: der?.week_label_kr ?? s("week_label_kr"),
    week_label_vn: der?.week_label_vn ?? s("week_label_vn"),
    period: der?.period ?? s("period"),
    standard_md: num(kv.get("standard_md") ?? null, 5),
    image_folder_id: s("image_folder_id"),
  };
}

function readLists(t: Table): Lists {
  const col = (h: string) => {
    const i = colIndex(t, h);
    if (i < 0) return [];
    return t.rows.map((r) => str(r.values[i] ?? null)).filter(Boolean);
  };
  return {
    status: [...STATUSES],
    ai_area: [...AI_AREA_VALUES],
    client: col(LIST_HEADERS.client),
    day: [...DAY_CODES],
    aem_tools: col(LIST_HEADERS.aem_tools),
    ai_tools: col(LIST_HEADERS.ai_tools),
  };
}

// --------------------------------------------------------------------------- Drive
export async function listImages(folderId: string): Promise<DriveImage[]> {
  const out: DriveImage[] = [];
  let pageToken: string | undefined;
  do {
    const res = await driveApi().files.list({
      q: `'${folderId}' in parents and trashed = false and mimeType contains 'image/'`,
      fields: "nextPageToken, files(id, name, mimeType)",
      pageSize: 1000,
      pageToken,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });
    for (const f of res.data.files ?? []) out.push({ id: f.id!, name: f.name!, mimeType: f.mimeType ?? "" });
    pageToken = res.data.nextPageToken ?? undefined;
  } while (pageToken);
  return out;
}

export async function listBackups(): Promise<BackupWeek[]> {
  const res = await driveApi().files.list({
    q: `'${env.backupFolderId}' in parents and trashed = false and mimeType = 'application/vnd.google-apps.spreadsheet' and name contains 'Weekly_Report_Data_'`,
    fields: "files(id, name, createdTime)",
    orderBy: "name desc",
    pageSize: 500,
    supportsAllDrives: true,
    includeItemsFromAllDrives: true,
  });
  return (res.data.files ?? []).map((f) => ({
    fileId: f.id!,
    name: f.name!,
    weekStart: /(\d{4}-\d{2}-\d{2})/.exec(f.name ?? "")?.[1] ?? "",
    createdTime: f.createdTime ?? "",
  }));
}

export async function fileParents(fileId: string): Promise<string[]> {
  const res = await driveApi().files.get({ fileId, fields: "parents", supportsAllDrives: true });
  return res.data.parents ?? [];
}

// --------------------------------------------------------------------------- đọc một tuần
interface Raw {
  tables: Record<string, Table>;
  week: WeekData;
}

async function loadRaw(fileId: string, readOnly: boolean): Promise<Raw> {
  const tables = await readTables(fileId, [S.tasks, S.members, S.config, S.text, S.lists], readOnly ? [] : FORMULA_SHEETS);
  if (!readOnly) await ensureSchema(fileId, tables);
  const config = readConfig(tables[S.config]);
  const mt = tables[S.members];
  const members = mt.rows
    .filter((r) => str(get(mt, r, "member_id")))
    .map((r, i) => toMember(mt, r, config.standard_md, i));
  const tt = tables[S.tasks];
  const tasks = tt.rows.filter((r) => isRealTaskRow(tt, r)).map((r) => toTask(tt, r));
  // AI Usage: mỗi task có dùng AI = 1 dòng, tính từ chính Tasks (giống công thức sheet AI_Usage)
  const aiUsages: WeekData["aiUsages"] = [];
  const xt = tables[S.text];
  const teamText: TeamTextRow[] = xt.rows
    .map((r) => ({ key: str(r.values[0] ?? null), kr: str(r.values[1] ?? null), vn: str(r.values[2] ?? null) }))
    .filter((r) => r.key);
  const lists = readLists(tables[S.lists]);
  const imageFolderId = readOnly ? config.image_folder_id || env.imageFolderId : env.imageFolderId;
  const images = await listImages(imageFolderId);
  return {
    tables,
    week: { fileId, readOnly, config, members, tasks, aiUsages, teamText, lists, images, imageFolderId },
  };
}

/** Bổ sung cột/ID còn thiếu ở file chính (chạy tự động, chỉ ghi khi thiếu). */
async function ensureSchema(fileId: string, tables: Record<string, Table>) {
  const tt = tables[S.tasks];
  await ensureColumns(fileId, tt, TASK_NEW_COLS);
  await ensureColumns(fileId, tables[S.members], MEMBER_NEW_COLS);
  const upd: { rowNumber: number; fields: Record<string, Cell> }[] = [];
  for (const r of tt.rows) {
    if (isRealTaskRow(tt, r) && !str(get(tt, r, "row_id"))) {
      const id = randomUUID();
      upd.push({ rowNumber: r.rowNumber, fields: { row_id: id } });
      r.values[colIndex(tt, "row_id")] = id;
    }
  }
  await updateCells(fileId, tt, upd);
}

/** force: bỏ qua bộ nhớ đệm (mỗi máy chủ Vercel có bộ nhớ đệm riêng nên có thể đang giữ bản cũ). */
export async function loadWeek(fileId?: string, force = false): Promise<WeekData> {
  const id = fileId || env.sheetId;
  const c = cache.get(id);
  if (!force && c && Date.now() - c.at < TTL) return c.data;
  const raw = await loadRaw(id, id !== env.sheetId);
  cache.set(id, { at: Date.now(), data: raw.week });
  return raw.week;
}

const backupTasks = new Map<string, { at: number; data: Pick<WeekData, "tasks" | "members"> }>();
/** Chỉ công việc và thành viên của một file backup. Backup không đổi nên giữ lâu hơn bộ nhớ đệm tuần. */
export async function loadBackupTasks(fileId: string): Promise<Pick<WeekData, "tasks" | "members">> {
  const c = backupTasks.get(fileId);
  if (c && Date.now() - c.at < 30 * 60_000) return c.data;
  const { [S.tasks]: tt, [S.members]: mt } = await readTables(fileId, [S.tasks, S.members]);
  const data = {
    tasks: tt.rows.filter((r) => isRealTaskRow(tt, r)).map((r) => toTask(tt, r)),
    members: mt.rows.filter((r) => str(get(mt, r, "member_id"))).map((r, i) => toMember(mt, r, 5, i)),
  };
  backupTasks.set(fileId, { at: Date.now(), data });
  return data;
}

async function fresh(): Promise<Raw> {
  invalidate(env.sheetId);
  const raw = await loadRaw(env.sheetId, false);
  cache.set(env.sheetId, { at: Date.now(), data: raw.week });
  return raw;
}

// --------------------------------------------------------------------------- Tasks
export interface TaskInput {
  member_id: string;
  client: string;
  task_name: string;
  start: string;
  end: string;
  qty: number;
  md: number;
  ai_effect_md: number;
  status: string;
  tools: string;
  ai_area: string;
  ai_uses: string;
  highlight: boolean;
  comment: string;
  roadmap_id?: string;
  work_type?: string;
  ai_allowed?: string;
  rework?: number;
}

function taskFields(t: TaskInput, aiTools: string[]): Record<string, Cell> {
  return {
    member_id: t.member_id,
    client: t.client,
    task_name: t.task_name,
    Start: t.start,
    End: t.end,
    period: periodText(t.start, t.end),
    qty: t.qty,
    md: t.md,
    AI_effect_md: t.ai_effect_md,
    status: t.status,
    tools: t.tools,
    AI_area: t.ai_area,
    AI_uses: t.ai_uses,
    ai_used: isAiUsed(t.tools, aiTools),
    highlight: t.highlight,
    comment: t.comment,
    ...(t.roadmap_id !== undefined && { roadmap_id: t.roadmap_id }),
    ...(t.work_type !== undefined && { work_type: t.work_type }),
    ...(t.ai_allowed !== undefined && { ai_allowed: t.ai_allowed }),
    ...(t.rework !== undefined && { rework: t.rework }),
  };
}

/**
 * Ghi một dòng Tasks mà không phá công thức của Sheet gốc:
 * - cột tự tính (period, ai_used, member_name, check): có công thức thì để công thức tự tính;
 * - md: chỉ ghi đè công thức khi người dùng nhập khác số ngày Start–End;
 * - các cột nhập liệu: ghi bình thường.
 */
async function writeTaskRow(tt: Table, rowNumber: number, fields: Record<string, Cell>, t?: { start: string; end: string }) {
  const upd = keepFormulas(tt, [{ rowNumber, fields }], (col, v) => {
    const c = col.toLowerCase();
    if (TASK_DERIVED.has(c)) return false;
    if (c === "md") return !!t && !sameCell(v, mdDays(t.start, t.end));
    return true;
  });
  await updateCells(env.sheetId, tt, upd);
}

/** Dòng trống đầu tiên trong vùng có sẵn của Tasks (để công thức và Resource_Summary tính tới); không có thì null. */
function firstEmptyTaskRow(tt: Table): number | null {
  const r = tt.rows.find((x) => !isRealTaskRow(tt, x));
  return r ? r.rowNumber : null;
}

export async function createTask(input: TaskInput, userId: string): Promise<string> {
  const raw = await fresh();
  const { week, tables } = raw;
  if (!week.members.some((m) => m.member_id === input.member_id)) throw new HttpError(400, "Thành viên không tồn tại");
  const tt = tables[S.tasks];
  const id = randomUUID();
  const maxNo = Math.max(0, ...week.tasks.filter((t) => t.member_id === input.member_id).map((t) => t.task_no));
  const fields: Record<string, Cell> = { ...taskFields(input, week.lists.ai_tools), row_id: id, task_no: maxNo + 0.5, updated_at: nowIso(), updated_by: userId };
  const empty = firstEmptyTaskRow(tt);
  if (empty) {
    // xóa giá trị cũ còn sót ở dòng trống (không đụng công thức) rồi ghi dữ liệu mới
    const blank: Record<string, Cell> = Object.fromEntries(tt.header.filter((h) => h).map((h) => [h, ""]));
    await writeTaskRow(tt, empty, { ...blank, ...fields }, input);
  } else {
    await appendRows(env.sheetId, tt, [fields]);
  }
  await syncDerived();
  return id;
}

function findRow(t: Table, rowId: string): Row | undefined {
  const i = colIndex(t, "row_id");
  return t.rows.find((r) => str(r.values[i] ?? null) === rowId);
}

export async function getTask(rowId: string): Promise<Task> {
  const raw = await fresh();
  const t = raw.week.tasks.find((x) => x.row_id === rowId);
  if (!t) throw new HttpError(404, "Không tìm thấy công việc");
  return t;
}

export async function updateTask(rowId: string, input: TaskInput, expectedUpdatedAt: string, userId: string) {
  const raw = await fresh();
  const { tables, week } = raw;
  const tt = tables[S.tasks];
  const row = findRow(tt, rowId);
  if (!row) throw new HttpError(404, "Không tìm thấy công việc (có thể đã bị xóa)");
  const cur = toTask(tt, row);
  if (expectedUpdatedAt !== undefined && cur.updated_at !== expectedUpdatedAt)
    throw new HttpError(409, "Dữ liệu đã thay đổi, vui lòng tải lại");
  const fields: Record<string, Cell> = { ...taskFields(input, week.lists.ai_tools), updated_at: nowIso(), updated_by: userId };
  if (cur.member_id !== input.member_id) fields.task_no = 100000; // chuyển người: đưa xuống cuối danh sách của người mới
  await writeTaskRow(tt, row.rowNumber, fields, input);
  await syncDerived();
}

/** Xóa task: chỉ xóa giá trị trên dòng, giữ dòng và công thức (không làm lệch vùng công thức của Sheet). */
export async function deleteTask(rowId: string): Promise<{ imageFileId: string }> {
  const raw = await fresh();
  const tt = raw.tables[S.tasks];
  const row = findRow(tt, rowId);
  if (!row) throw new HttpError(404, "Không tìm thấy công việc");
  const imageFileId = str(get(tt, row, "image_file_id"));
  const blank: Record<string, Cell> = Object.fromEntries(tt.header.filter((h) => h).map((h) => [h, ""]));
  await updateCells(env.sheetId, tt, keepFormulas(tt, [{ rowNumber: row.rowNumber, fields: blank }]));
  await syncDerived();
  return { imageFileId };
}
/** Đổi thứ tự task của một thành viên. orderedIds = toàn bộ row_id của người đó theo thứ tự mới. */
export async function reorderTasks(memberId: string, orderedIds: string[]) {
  const raw = await fresh();
  const tt = raw.tables[S.tasks];
  const mine = raw.week.tasks.filter((t) => t.member_id === memberId);
  if (mine.length !== orderedIds.length || !mine.every((t) => orderedIds.includes(t.row_id)))
    throw new HttpError(409, "Danh sách công việc đã thay đổi, vui lòng tải lại");
  const base = Math.min(...mine.map((t) => t.task_no));
  const upd = orderedIds.map((id, i) => ({ rowNumber: findRow(tt, id)!.rowNumber, fields: { task_no: base + i * 0.001 } as Record<string, Cell> }));
  await updateCells(env.sheetId, tt, upd);
  await syncDerived();
}

export async function setTaskImage(rowId: string, fileId: string, userId: string) {
  const raw = await fresh();
  const tt = raw.tables[S.tasks];
  const row = findRow(tt, rowId);
  if (!row) throw new HttpError(404, "Không tìm thấy công việc");
  await updateCells(env.sheetId, tt, [{ rowNumber: row.rowNumber, fields: { image_file_id: fileId, updated_at: nowIso(), updated_by: userId } }]);
  invalidate(env.sheetId);
}

export interface Rename {
  fileId: string;
  newName: string;
}

/**
 * Tính lại các cột tự động (task_no, image_path, member_name, check, period, ai_used) cho toàn bảng,
 * đồng bộ task_no sang AI_Usage, và trả về danh sách ảnh cần đổi tên trên Drive.
 */
export async function syncDerived(): Promise<Rename[]> {
  const raw = await fresh();
  const { tables, week } = raw;
  const tt = tables[S.tasks];
  const byId = new Map(week.members.map((m) => [m.member_id, m]));
  const renum = renumberTasks(week.tasks, week.members);
  const upd: { rowNumber: number; fields: Record<string, Cell> }[] = [];
  const renames: Rename[] = [];
  const imgById = new Map(week.images.map((i) => [i.id, i]));
  for (const t of renum) {
    const row = findRow(tt, t.row_id);
    if (!row) continue;
    const m = byId.get(t.member_id);
    const want: Record<string, Cell> = {
      task_no: t.task_no,
      image_path: t.image_path,
      "member_name (auto)": m ? `${m.name_kr} ${m.name_vn}` : "",
      "check (auto)": m ? "OK" : "member_id?",
      period: periodText(t.start, t.end),
      ai_used: isAiUsed(t.tools, week.lists.ai_tools),
    };
    const fields: Record<string, Cell> = {};
    for (const [k, v] of Object.entries(want)) {
      const cur = get(tt, row, k);
      const same = typeof v === "number" ? num(cur, NaN) === v : typeof v === "boolean" ? bool(cur) === v && cur !== null && cur !== "" : str(cur) === v;
      if (!same && colIndex(tt, k) >= 0) fields[k] = v;
    }
    if (Object.keys(fields).length) upd.push({ rowNumber: row.rowNumber, fields });
    if (t.image_file_id) {
      const img = imgById.get(t.image_file_id);
      if (img) {
        const ext = /\.[^.]+$/.exec(img.name)?.[0] ?? ".png";
        const name = `${t.member_id}_${t.memberIndex}${ext}`;
        if (img.name !== name) renames.push({ fileId: img.id, newName: name });
      }
    }
  }
  // cột tự tính có công thức thì để công thức tự tính; task_no / image_path vẫn ghi
  await updateCells(env.sheetId, tt, keepFormulas(tt, upd, (col) => !TASK_DERIVED.has(col.toLowerCase())));
  invalidate(env.sheetId);
  if (renames.length) {
    await callAppsScript("renameFiles", { folderId: env.imageFolderId, renames });
  }
  return renames;
}

// --------------------------------------------------------------------------- Members
export interface MemberInput {
  name_kr: string;
  name_vn: string;
  role_kr: string;
  role_vn: string;
  leave_day: string;
  leave_plan: string;
  leave_plan_note: string;
  active: boolean;
  sort_order: number;
}

function memberFields(m: MemberInput, standardMd: number): Record<string, Cell> {
  const leave = DAY_CODES.filter((d) => m.leave_day.toUpperCase().includes(d)).join(",");
  const avail = availableMd(leave, standardMd);
  return {
    name_kr: m.name_kr,
    name_vn: m.name_vn,
    role_kr: m.role_kr,
    role_vn: m.role_vn,
    leave_day: leave,
    available_md: avail,
    leave_note: leaveNoteText(leave, avail),
    leave_plan: DAY_CODES.filter((d) => m.leave_plan.toUpperCase().includes(d)).join(","),
    leave_plan_note: m.leave_plan_note,
    active: m.active,
    sort_order: m.sort_order,
  };
}

export async function upsertMember(memberId: string | null, input: MemberInput): Promise<string> {
  const raw = await fresh();
  const mt = raw.tables[S.members];
  const std = raw.week.config.standard_md;
  if (memberId) {
    const row = mt.rows.find((r) => str(get(mt, r, "member_id")) === memberId);
    if (!row) throw new HttpError(404, "Không tìm thấy thành viên");
    // available_md, leave_note, leave_plan_note là công thức ở Sheet gốc: không ghi đè
    await updateCells(env.sheetId, mt, keepFormulas(mt, [{ rowNumber: row.rowNumber, fields: memberFields(input, std) }]));
  } else {
    const nums = raw.week.members.map((m) => parseInt(m.member_id.replace(/\D/g, ""), 10)).filter(Number.isFinite);
    memberId = `M${String(Math.max(0, ...nums) + 1).padStart(2, "0")}`;
    await appendRows(env.sheetId, mt, [{ member_id: memberId, ...memberFields(input, std) }]);
  }
  await syncDerived();
  return memberId;
}

/** Member tự sửa ngày nghỉ của mình. */
export async function updateMemberLeave(memberId: string, leaveDay: string, leavePlan: string, leavePlanNote: string) {
  const raw = await fresh();
  const m = raw.week.members.find((x) => x.member_id === memberId);
  if (!m) throw new HttpError(404, "Không tìm thấy thành viên");
  await upsertMember(memberId, { ...m, leave_day: leaveDay, leave_plan: leavePlan, leave_plan_note: leavePlanNote });
}

// --------------------------------------------------------------------------- Config
export async function updateConfig(input: { team_name_kr: string; team_name_vn: string; writer: string; write_date: string; standard_md: number }, fileId = env.sheetId) {
  const tables = await readTables(fileId, [S.config, S.members], [S.config, S.members]);
  const ct = tables[S.config];
  const der = deriveWeek(input.write_date);
  if (!der) throw new HttpError(400, "Ngày viết không hợp lệ");
  const want: Record<string, Cell> = {
    team_name_kr: input.team_name_kr,
    team_name_vn: input.team_name_vn,
    writer: input.writer,
    // ghi dạng ngày (số) để công thức week_start/week_label… của Sheet tính được
    write_date: isoToSerial(input.write_date) ?? input.write_date,
    week_start: der.week_start,
    week_end: der.week_end,
    week_label_kr: der.week_label_kr,
    week_label_vn: der.week_label_vn,
    period: der.period,
    standard_md: input.standard_md,
  };
  await writeConfig(fileId, ct, want);
  // standard_md đổi -> tính lại MD khả dụng
  const mt = tables[S.members];
  const upd = mt.rows
    .filter((r) => str(get(mt, r, "member_id")))
    .map((r) => {
      const leave = str(get(mt, r, "leave_day"));
      const avail = availableMd(leave, input.standard_md);
      return { rowNumber: r.rowNumber, fields: { available_md: avail, leave_note: leaveNoteText(leave, avail) } as Record<string, Cell> };
    });
  await updateCells(fileId, mt, keepFormulas(mt, upd));
  invalidate(fileId);
}

async function writeConfig(fileId: string, ct: Table, want: Record<string, Cell>) {
  const upd: { rowNumber: number; fields: Record<string, Cell> }[] = [];
  const add: Record<string, Cell>[] = [];
  for (const [k, v] of Object.entries(want)) {
    const row = ct.rows.find((r) => str(r.values[0] ?? null).replace(/\s*\(auto\)$/, "") === k);
    if (row) upd.push({ rowNumber: row.rowNumber, fields: { [ct.header[1] || "value"]: v } });
    else add.push({ [ct.header[0] || "key"]: k, [ct.header[1] || "value"]: v });
  }
  // week_start/week_end/week_label/period là công thức ở Sheet gốc: không ghi đè
  await updateCells(fileId, ct, keepFormulas(ct, upd));
  await appendRows(fileId, ct, add);
}

// --------------------------------------------------------------------------- Team Text
export async function saveTeamText(rows: TeamTextRow[]) {
  const out = withFixedResourceComment(rows);
  await clearBody(env.sheetId, [{ sheet: S.text, cols: "A:C" }]);
  await writeBlock(env.sheetId, S.text, "A2", out.map((r) => [r.key, r.kr, r.vn]));
  invalidate(env.sheetId);
}

// --------------------------------------------------------------------------- Lists
export async function saveLists(input: { client: string[]; aem_tools: string[]; ai_tools: string[] }) {
  const tables = await readTables(env.sheetId, [S.lists]);
  const lt = tables[S.lists];
  const cols: [keyof typeof input, string][] = [
    ["client", LIST_HEADERS.client],
    ["aem_tools", LIST_HEADERS.aem_tools],
    ["ai_tools", LIST_HEADERS.ai_tools],
  ];
  for (const [key, header] of cols) {
    let i = colIndex(lt, header);
    if (i < 0) {
      await ensureColumns(env.sheetId, lt, [header]);
      i = colIndex(lt, header);
    }
    const letter = colLetter(i);
    await clearBody(env.sheetId, [{ sheet: S.lists, cols: `${letter}:${letter}` }]);
    const vals = input[key].map((v) => v.trim()).filter(Boolean);
    await writeBlock(env.sheetId, S.lists, `${letter}2`, vals.map((v) => [v]));
  }
  invalidate(env.sheetId);
}

// --------------------------------------------------------------------------- Export log
export async function logExport(e: { user_id: string; file_name: string; drive_file_id: string; drive_url: string; slide_count: number }) {
  await ensureSheet(env.sheetId, S.log, LOG_COLS);
  const t = (await readTables(env.sheetId, [S.log]))[S.log];
  await appendRows(env.sheetId, t, [{ exported_at: nowIso(), ...e }]);
}

export async function readExportLog(limit = 30) {
  const t = (await readTables(env.sheetId, [S.log]))[S.log];
  return t.rows
    .map((r) => ({
      exported_at: str(get(t, r, "exported_at")),
      user_id: str(get(t, r, "user_id")),
      file_name: str(get(t, r, "file_name")),
      drive_url: str(get(t, r, "drive_url")),
      slide_count: num(get(t, r, "slide_count")),
    }))
    .reverse()
    .slice(0, limit);
}

// --------------------------------------------------------------------------- Tuần mới
/** Sau khi Apps Script đã sao lưu: dọn dữ liệu file chính và chuyển sang tuần mới. Việc chưa DONE được giữ, bỏ ảnh. */
export async function resetForNewWeek(writeDate: string): Promise<{ warning?: string; kept: number; removed: number }> {
  const der = deriveWeek(writeDate);
  if (!der) throw new HttpError(400, "Ngày viết không hợp lệ");
  const tables = await readTables(env.sheetId, [S.tasks, S.members, S.config], [S.tasks, S.members, S.config]);
  const tt = tables[S.tasks];
  const real = tt.rows.filter((r) => isRealTaskRow(tt, r));
  const doneRows = real.filter((r) => str(get(tt, r, "status")).toUpperCase() === "DONE");
  if (doneRows.length) {
    const blank: Record<string, Cell> = Object.fromEntries(tt.header.filter((h) => h).map((h) => [h, ""]));
    await updateCells(env.sheetId, tt, keepFormulas(tt, doneRows.map((r) => ({ rowNumber: r.rowNumber, fields: { ...blank } }))));
  }
  await syncDerived();
  const after = await fresh();
  const tt2 = after.tables[S.tasks];
  const keptRows = tt2.rows.filter((r) => isRealTaskRow(tt2, r));
  await updateCells(
    env.sheetId,
    tt2,
    keepFormulas(
      tt2,
      keptRows.map((r) => ({ rowNumber: r.rowNumber, fields: { image_file_id: "", image_path: "" } as Record<string, Cell> })),
      (col) => {
        const c = col.toLowerCase();
        return c === "image_path" || c === "image_file_id";
      },
    ),
  );
  const keptTasks = keptRows.map((r) => toTask(tt2, r));
  const lines = mergeLeaderComments([], keptTasks, after.week.members);
  const filled = await fillKrRows(leaderCommentRows(lines));
  const ai = aiSummaryLines(keptTasks, after.week.lists.ai_tools).map((l, i) => ({ key: `ai_summary_${i + 1}`, kr: l.kr, vn: l.vn }));
  await saveTeamText([...filled.rows, ...ai]);
  const cfg = readConfig(tables[S.config]);
  await writeConfig(env.sheetId, tables[S.config], {
    write_date: isoToSerial(writeDate) ?? writeDate,
    week_start: der.week_start,
    week_end: der.week_end,
    week_label_kr: der.week_label_kr,
    week_label_vn: der.week_label_vn,
    period: der.period,
  });
  const mt = tables[S.members];
  const upd = mt.rows
    .filter((r) => str(get(mt, r, "member_id")))
    .map((r) => {
      const leave = str(get(mt, r, "leave_plan"));
      const avail = availableMd(leave, cfg.standard_md);
      return {
        rowNumber: r.rowNumber,
        fields: { leave_day: leave, available_md: avail, leave_note: leaveNoteText(leave, avail), leave_plan: "", leave_plan_note: "" } as Record<string, Cell>,
      };
    });
  await updateCells(env.sheetId, mt, keepFormulas(mt, upd));
  invalidate();
  return { warning: filled.warning, kept: real.length - doneRows.length, removed: doneRows.length };
}

// --------------------------------------------------------------------------- Users
let usersCache: { at: number; users: UserRecord[]; table: Table } | null = null;

function toUser(t: Table, r: Row): UserRecord {
  return {
    user_id: str(get(t, r, "user_id")),
    full_name: str(get(t, r, "full_name")),
    email: str(get(t, r, "email")).toLowerCase(),
    phone: str(get(t, r, "phone")),
    password_hash: str(get(t, r, "password_hash")),
    role: (str(get(t, r, "role")) || "member") as UserRecord["role"],
    member_id: str(get(t, r, "member_id")),
    must_change_password: bool(get(t, r, "must_change_password")),
    active: bool(get(t, r, "active")),
    failed_attempts: num(get(t, r, "failed_attempts")),
    locked_until: str(get(t, r, "locked_until")),
    session_version: num(get(t, r, "session_version"), 1),
    created_at: str(get(t, r, "created_at")),
    updated_at: str(get(t, r, "updated_at")),
    last_login_at: str(get(t, r, "last_login_at")),
  };
}

export async function readUsers(force = false): Promise<{ users: UserRecord[]; table: Table }> {
  if (!force && usersCache && Date.now() - usersCache.at < TTL) return usersCache;
  await ensureSheet(env.sheetId, S.users, USER_COLS, true);
  const t = (await readTables(env.sheetId, [S.users]))[S.users];
  await ensureColumns(env.sheetId, t, USER_COLS);
  const users = t.rows.filter((r) => str(get(t, r, "user_id"))).map((r) => toUser(t, r));
  usersCache = { at: Date.now(), users, table: t };
  return usersCache;
}

export async function updateUser(userId: string, fields: Partial<Record<(typeof USER_COLS)[number], Cell>>) {
  const { table } = await readUsers(true);
  const row = table.rows.find((r) => str(get(table, r, "user_id")) === userId);
  if (!row) throw new HttpError(404, "Không tìm thấy tài khoản");
  await updateCells(env.sheetId, table, [{ rowNumber: row.rowNumber, fields: { ...fields, updated_at: nowIso() } }]);
  usersCache = null;
}

export async function addUser(u: Omit<UserRecord, "created_at" | "updated_at" | "last_login_at">) {
  const { table } = await readUsers(true);
  await appendRows(env.sheetId, table, [{ ...u, created_at: nowIso(), updated_at: nowIso(), last_login_at: "" }]);
  usersCache = null;
}

export { activeMembers };
