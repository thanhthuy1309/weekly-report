import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { listBackups, loadWeek } from "@/lib/repo";
import { HttpError } from "@/lib/errors";

export const GET = route(async (req) => {
  await requireUser();
  const sp = new URL(req.url).searchParams;
  const file = sp.get("file") || undefined;
  if (file) {
    // chỉ cho mở file nằm trong thư mục Backup
    const ok = (await listBackups()).some((b) => b.fileId === file);
    if (!ok) throw new HttpError(404, "Không tìm thấy tuần này trong thư mục Backup");
  }
  return await loadWeek(file, sp.get("fresh") === "1");
});
