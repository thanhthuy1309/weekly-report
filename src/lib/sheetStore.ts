import "server-only";
import { env } from "./env";
import { ensureColumns, ensureSheet, forgetTitles, readTables, type Table } from "./sheets";

/** Đọc các sheet do web tự tạo (chưa có thì là bảng rỗng). */
export async function readSheets(...names: string[]): Promise<Table[]> {
  let t = await readTables(env.sheetId, names);
  if (names.some((n) => !t[n].header.length)) {
    // Có thể instance khác vừa tạo sheet mà danh sách sheet lưu tạm ở đây chưa biết
    forgetTitles(env.sheetId);
    t = await readTables(env.sheetId, names);
  }
  return names.map((n) => t[n]);
}

/** Đọc sheet để ghi: tạo sheet và cột còn thiếu nếu cần. */
export async function openSheet(name: string, cols: string[]): Promise<Table> {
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
