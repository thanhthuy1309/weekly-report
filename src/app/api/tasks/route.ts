import { z } from "zod";
import { body, route } from "@/lib/http";
import { canEditTask, requireUser } from "@/lib/auth";
import { createTask } from "@/lib/repo";
import { HttpError } from "@/lib/errors";
import { aiSchema, taskSchema } from "@/lib/schemas";

export const POST = route(async (req) => {
  const me = await requireUser();
  const { task, ai } = await body(req, z.object({ task: taskSchema, ai: z.array(aiSchema).max(20) }));
  if (!canEditTask(me, task)) throw new HttpError(403, "Bạn chỉ được thêm công việc của chính mình");
  const id = await createTask(task, ai, me.user_id);
  return { ok: true, row_id: id };
});
