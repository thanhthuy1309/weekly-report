import { z } from "zod";
import { body, route } from "@/lib/http";
import { canEditTask, requireUser } from "@/lib/auth";
import { fileParents, getTask, loadWeek, setTaskImage } from "@/lib/repo";
import { browserTicket, callAppsScript } from "@/lib/appsScript";
import { renumberTasks } from "@/lib/calc";
import { env } from "@/lib/env";
import { HttpError } from "@/lib/errors";

type Ctx = { params: Promise<{ id: string }> };

/** Cấp vé để trình duyệt upload ảnh thẳng lên Apps Script. */
export const POST = route<Ctx>(async (req, { params }) => {
  const me = await requireUser();
  const { id } = await params;
  const { ext } = await body(req, z.object({ ext: z.enum(["png", "jpg", "jpeg", "webp"]) }));
  const task = await getTask(id);
  if (!canEditTask(me, task)) throw new HttpError(403, "Bạn chỉ được upload ảnh cho công việc của chính mình");
  const week = await loadWeek();
  const k = renumberTasks(week.tasks, week.members).find((t) => t.row_id === id)?.memberIndex ?? 1;
  const baseName = `${task.member_id}_${k}`;
  const fileName = `${baseName}.${ext === "jpeg" ? "jpg" : ext}`;
  return {
    ...browserTicket("uploadImage", {
      folderId: env.imageFolderId,
      fileName,
      baseName,
      replaceFileId: task.image_file_id || "",
      maxBytes: 4 * 1024 * 1024,
    }),
    fileName,
  };
});

/** Gắn file vừa upload vào task. */
export const PUT = route<Ctx>(async (req, { params }) => {
  const me = await requireUser();
  const { id } = await params;
  const { fileId } = await body(req, z.object({ fileId: z.string().min(10).max(100) }));
  const task = await getTask(id);
  if (!canEditTask(me, task)) throw new HttpError(403, "Không có quyền");
  if (!(await fileParents(fileId)).includes(env.imageFolderId)) throw new HttpError(400, "File không nằm trong thư mục ảnh");
  await setTaskImage(id, fileId, me.user_id);
  return { ok: true };
});

export const DELETE = route<Ctx>(async (_req, { params }) => {
  const me = await requireUser();
  const { id } = await params;
  const task = await getTask(id);
  if (!canEditTask(me, task)) throw new HttpError(403, "Không có quyền");
  const week = await loadWeek();
  // ảnh gắn bằng ID, hoặc ảnh cũ khớp theo tên (image_path)
  const { normImageKey } = await import("@/lib/calc");
  const ids = new Set<string>();
  if (task.image_file_id) ids.add(task.image_file_id);
  for (const img of week.images) if (normImageKey(img.name) === normImageKey(task.image_path)) ids.add(img.id);
  for (const fid of ids) await callAppsScript("trashFile", { fileId: fid });
  await setTaskImage(id, "", me.user_id);
  return { ok: true };
});
