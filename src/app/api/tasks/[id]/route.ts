import { z } from "zod";
import { body, route } from "@/lib/http";
import { canEditTask, requireUser } from "@/lib/auth";
import { deleteTask, getTask, loadWeek, updateTask } from "@/lib/repo";
import { callAppsScript } from "@/lib/appsScript";
import { syncRoadmapStatus } from "@/lib/roadmapRepo";
import { HttpError } from "@/lib/errors";
import { taskSchema } from "@/lib/schemas";
import { autoTranslateTask } from "@/lib/autoTranslate";

type Ctx = { params: Promise<{ id: string }> };

export const PUT = route<Ctx>(async (req, { params }) => {
  const me = await requireUser();
  const { id } = await params;
  const { task, updated_at } = await body(req, z.object({ task: taskSchema, updated_at: z.string().max(40) }));
  const cur = await getTask(id);
  if (!canEditTask(me, cur) || !canEditTask(me, task)) throw new HttpError(403, "Bạn chỉ được sửa công việc của chính mình");
  const { task: tr, warning } = await autoTranslateTask(task);
  await updateTask(id, tr, updated_at, me.user_id);
  // chỉ khi gắn hoặc đổi trạng thái: sửa chỗ khác thì không đè trạng thái lộ trình đã chỉnh tay
  const link = task.roadmap_id ?? cur.roadmap_id;
  const roadmap =
    link && (link !== cur.roadmap_id || task.status !== cur.status)
      ? await syncRoadmapStatus(link, async () => (await loadWeek(undefined, true)).tasks, me.user_id)
      : {};
  return { ok: true, warning, roadmap };
});

export const DELETE = route<Ctx>(async (_req, { params }) => {
  const me = await requireUser();
  const { id } = await params;
  const cur = await getTask(id);
  if (!canEditTask(me, cur)) throw new HttpError(403, "Bạn chỉ được xóa công việc của chính mình");
  const { imageFileId } = await deleteTask(id);
  if (imageFileId) {
    try {
      await callAppsScript("trashFile", { fileId: imageFileId });
    } catch (e) {
      console.error("Không chuyển được ảnh vào thùng rác", e);
    }
  }
  return { ok: true };
});
