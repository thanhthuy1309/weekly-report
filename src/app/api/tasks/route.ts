import { z } from "zod";
import { body, route } from "@/lib/http";
import { canEditTask, requireUser } from "@/lib/auth";
import { createTask } from "@/lib/repo";
import { HttpError } from "@/lib/errors";
import { taskSchema } from "@/lib/schemas";

export const POST = route(async (req) => {
  const me = await requireUser();
  const { task } = await body(req, z.object({ task: taskSchema }));
  if (!canEditTask(me, task)) throw new HttpError(403, "Bạn chỉ được thêm công việc của chính mình");
  const id = await createTask(task, me.user_id);
  return { ok: true, row_id: id };
});
