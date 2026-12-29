import { z } from "zod";
import { body, route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { listBackups, loadWeek, resetForNewWeek } from "@/lib/repo";
import { syncMeasure } from "@/lib/measureRepo";
import { callAppsScript } from "@/lib/appsScript";
import { deriveWeek } from "@/lib/calc";
import { env } from "@/lib/env";
import { HttpError } from "@/lib/errors";

/** Danh sách tuần đã sao lưu. */
export const GET = route(async () => {
  await requireUser();
  return { weeks: await listBackups() };
});

/** Tạo tuần mới: (1) Apps Script sao lưu file + ảnh, (2) dọn dữ liệu file chính. */
export const POST = route(async (req) => {
  const me = await requireUser({ roles: ["admin", "leader"] });
  const { write_date } = await body(req, z.object({ write_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }));
  const next = deriveWeek(write_date);
  if (!next) throw new HttpError(400, "Ngày viết không hợp lệ");
  const cur = await loadWeek();
  const curWeek = deriveWeek(cur.config.write_date);
  if (!curWeek) throw new HttpError(400, "Tuần hiện tại chưa có ngày viết hợp lệ (trang Thông tin tuần)");
  if (next.week_start_iso <= curWeek.week_start_iso) throw new HttpError(400, "Tuần mới phải sau tuần hiện tại");
  const name = `Weekly_Report_Data_${curWeek.week_start_iso}`;
  if ((await listBackups()).some((b) => b.name === name))
    throw new HttpError(409, `Đã có file backup ${name}. Xóa hoặc đổi tên file đó trên Drive trước nếu muốn sao lưu lại.`);

  // Ghi đủ số đo của tuần cũ trước khi dọn: MD tuần này được cộng dồn cho việc còn làm tiếp
  try {
    const w = await loadWeek(undefined, true);
    await syncMeasure(w, w.tasks, me.user_id);
  } catch (e) {
    throw new HttpError(502, `Chưa ghi được Nhật ký đo nên chưa tạo tuần mới: ${(e as Error).message}`);
  }

  let backup: { fileId?: string; url?: string; imageFolderId?: string };
  try {
    backup = await callAppsScript("backupWeek", {
      sheetId: env.sheetId,
      backupFolderId: env.backupFolderId,
      imageFolderId: env.imageFolderId,
      name,
      imageSubfolder: `img_${curWeek.week_start_iso}`,
    });
  } catch (e) {
    throw new HttpError(502, `Bước 1 (sao lưu) thất bại, chưa thay đổi dữ liệu: ${(e as Error).message}`);
  }
  let reset: { warning?: string; kept: number; removed: number };
  try {
    reset = await resetForNewWeek(write_date);
  } catch (e) {
    throw new HttpError(
      500,
      `Đã sao lưu (${backup.url ?? name}) nhưng bước 2 (dọn dữ liệu) thất bại: ${(e as Error).message}. Hãy báo Admin kiểm tra Sheet.`,
    );
  }
  return { ok: true, backup, warning: reset.warning, kept: reset.kept, removed: reset.removed };
});
