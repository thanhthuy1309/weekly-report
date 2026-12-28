import { z } from "zod";
import { body, route } from "@/lib/http";
import { canEditTask, requireUser } from "@/lib/auth";
import { createTask, loadWeek } from "@/lib/repo";
import { syncRoadmapStatus } from "@/lib/roadmapRepo";
import { HttpError } from "@/lib/errors";
import { taskSchema } from "@/lib/schemas";
import { autoTranslateTask } from "@/lib/autoTranslate";

export const POST = route(async (req) => {
  const me = await requireUser();
  const { task } = await body(req, z.object({ task: taskSchema }));
  if (!canEditTask(me, task)) throw new HttpError(403, "Bạn chỉ được thêm công việc của chính mình");
  const { task: tr, warning } = await autoTranslateTask(task);
  const id = await createTask(tr, me.user_id);
  const roadmap = task.roadmap_id ? await syncRoadmapStatus(task.roadmap_id, async () => (await loadWeek(undefined, true)).tasks, me.user_id) : {};
  return { ok: true, row_id: id, warning, roadmap };
});
