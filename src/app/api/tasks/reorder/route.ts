import { z } from "zod";
import { body, route } from "@/lib/http";
import { canEditTask, requireUser } from "@/lib/auth";
import { reorderTasks } from "@/lib/repo";
import { HttpError } from "@/lib/errors";

export const POST = route(async (req) => {
  const me = await requireUser();
  const { member_id, ids } = await body(req, z.object({ member_id: z.string().min(1), ids: z.array(z.string().uuid()).min(1).max(200) }));
  if (!canEditTask(me, { member_id })) throw new HttpError(403, "Bạn chỉ được sắp xếp công việc của chính mình");
  await reorderTasks(member_id, ids);
  return { ok: true };
});
