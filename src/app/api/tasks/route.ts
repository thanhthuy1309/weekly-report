import { z } from "zod";
import { body, route } from "@/lib/http";
import { canEditTask, requireUser } from "@/lib/auth";
import { createTask, loadWeek } from "@/lib/repo";
import { syncRoadmapStatus } from "@/lib/roadmapRepo";
import { measureWarning, syncMeasure } from "@/lib/measureRepo";
import { HttpError } from "@/lib/errors";
import { taskSchema } from "@/lib/schemas";
import { autoTranslateTask } from "@/lib/autoTranslate";

export const POST = route(async (req) => {
  const me = await requireUser();
  const { task } = await body(req, z.object({ task: taskSchema }));
  if (!canEditTask(me, task)) throw new HttpError(403, "Bạn chỉ được thêm công việc của chính mình");
  const { task: tr, warning } = await autoTranslateTask(task);
  const id = await createTask(tr, me.user_id);
  let loaded: ReturnType<typeof loadWeek> | undefined;
  const week = () => (loaded ??= loadWeek(undefined, true));
  const roadmap = task.roadmap_id ? await syncRoadmapStatus(task.roadmap_id, async () => (await week()).tasks, me.user_id) : {};
  const measure = task.work_type
    ? await measureWarning(async () => {
        const w = await week();
        await syncMeasure(w, w.tasks.filter((t) => t.row_id === id), me.user_id);
      })
    : undefined;
  return { ok: true, row_id: id, warning, roadmap, measure_warning: measure };
});
