import "server-only";
import { randomUUID } from "crypto";
import { callAppsScript } from "./appsScript";
import { env } from "./env";
import { HttpError } from "./errors";
import { driveApi } from "./google";
import { LIBRARY_KINDS, LIBRARY_MAX_BYTES, canEditLibrary, extOf, type LibraryItem, type LibraryKind } from "./library";
import { openSheet, readSheets } from "./sheetStore";
import { appendRows, bool, get, num, str, updateCells, type Row, type Table } from "./sheets";
import type { SessionUser } from "./types";

const SHEET = "Library";
/** Xóa chỉ đánh dấu `deleted`: số dòng không bị lệch khi nhiều người cùng ghi. */
const COLS = ["id", "name", "kind", "description", "tags", "file_id", "file_name", "size", "owner_id", "created_at", "updated_at", "updated_by", "deleted"];

export type LibraryRow = Omit<LibraryItem, "owner_name" | "updated_by_name"> & { file_id: string; updated_by: string };
export interface LibraryInput {
  name: string;
  kind: LibraryKind;
  description: string;
  tags: string;
}

export function libraryFolder(): string {
  if (!env.libraryFolderId) throw new HttpError(503, "Chưa cấu hình thư mục Drive cho Prompt & Skills (biến LIBRARY_FOLDER_ID, xem README)");
  return env.libraryFolderId;
}

function toRow(t: Table, r: Row): LibraryRow {
  const kind = str(get(t, r, "kind")) as LibraryKind;
  return {
    id: str(get(t, r, "id")),
    name: str(get(t, r, "name")),
    kind: LIBRARY_KINDS.includes(kind) ? kind : "prompt",
    description: str(get(t, r, "description")),
    tags: str(get(t, r, "tags")),
    file_id: str(get(t, r, "file_id")),
    file_name: str(get(t, r, "file_name")),
    size: num(get(t, r, "size")),
    owner_id: str(get(t, r, "owner_id")),
    updated_at: str(get(t, r, "updated_at")),
    updated_by: str(get(t, r, "updated_by")),
  };
}
const liveRows = (t: Table) => t.rows.filter((r) => str(get(t, r, "id")) && !bool(get(t, r, "deleted"))).map((row) => ({ row, item: toRow(t, row) }));

export async function readLibrary(): Promise<LibraryRow[]> {
  const [t] = await readSheets(SHEET);
  return liveRows(t)
    .map((x) => x.item)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

export async function getLibraryItem(id: string): Promise<LibraryRow> {
  const found = (await readLibrary()).find((x) => x.id === id);
  if (!found) throw new HttpError(404, "Mục này không còn, có thể người khác vừa xóa");
  return found;
}

/** File vừa upload: phải nằm trong thư mục thư viện và chưa thuộc mục nào (nếu không, xóa mục này sẽ xóa file của người khác). */
async function checkFile(t: Table, fileId: string) {
  const { data } = await driveApi().files.get({ fileId, fields: "name, size, parents, trashed", supportsAllDrives: true });
  if (data.trashed || !(data.parents ?? []).includes(libraryFolder())) throw new HttpError(400, "File không nằm trong thư mục Prompt & Skills");
  if (t.rows.some((r) => str(get(t, r, "file_id")) === fileId)) throw new HttpError(400, "File này đã thuộc một mục khác");
  const size = Number(data.size ?? 0);
  if (!extOf(data.name ?? "") || size > LIBRARY_MAX_BYTES) throw new HttpError(400, "File sai định dạng hoặc quá lớn");
  return { file_id: fileId, file_name: data.name!, size };
}

export async function addLibraryItem(input: LibraryInput, fileId: string, me: SessionUser): Promise<LibraryRow> {
  const t = await openSheet(SHEET, COLS);
  const file = await checkFile(t, fileId);
  const now = new Date().toISOString();
  const item: LibraryRow = { id: randomUUID(), ...input, ...file, owner_id: me.user_id, updated_at: now, updated_by: me.user_id };
  await appendRows(env.sheetId, t, [{ ...item, created_at: now }]);
  return item;
}

/** Mở một mục để sửa hoặc xóa: kiểm tra còn tồn tại và người dùng có quyền. */
async function openForEdit(id: string, me: SessionUser) {
  const t = await openSheet(SHEET, COLS);
  const found = liveRows(t).find((x) => x.item.id === id);
  if (!found) throw new HttpError(404, "Mục này không còn, có thể người khác vừa xóa");
  if (!canEditLibrary(me, found.item.owner_id)) throw new HttpError(403, "Bạn chỉ được sửa, xóa mục của chính mình");
  return { t, ...found };
}

/** Thông tin trong sheet đã lưu xong nên lỗi dọn file cũ chỉ là cảnh báo. */
async function trash(fileId: string): Promise<string | undefined> {
  if (!fileId) return;
  try {
    await callAppsScript("trashFile", { fileId });
  } catch (e) {
    console.error("Không chuyển được file vào thùng rác", e);
    return `Đã lưu, nhưng chưa chuyển được file cũ vào thùng rác Drive: ${e instanceof Error ? e.message : e}`;
  }
}

export async function saveLibraryItem(id: string, input: LibraryInput, fileId: string | undefined, expectedUpdatedAt: string, me: SessionUser) {
  const { t, row, item } = await openForEdit(id, me);
  if (item.updated_at !== expectedUpdatedAt) throw new HttpError(409, "Mục này vừa được người khác cập nhật. Đã tải lại bản mới nhất, vui lòng kiểm tra rồi lưu lại.");
  const file = fileId ? await checkFile(t, fileId) : {};
  const fields = { ...input, ...file, updated_at: new Date().toISOString(), updated_by: me.user_id };
  await updateCells(env.sheetId, t, [{ rowNumber: row.rowNumber, fields }]);
  return { item: { ...item, ...fields }, warning: fileId ? await trash(item.file_id) : undefined };
}

export async function deleteLibraryItem(id: string, me: SessionUser) {
  const { t, row, item } = await openForEdit(id, me);
  await updateCells(env.sheetId, t, [{ rowNumber: row.rowNumber, fields: { deleted: "Y", updated_at: new Date().toISOString(), updated_by: me.user_id } }]);
  return { warning: await trash(item.file_id) };
}
