import { z } from "zod";
import { body, route } from "@/lib/http";
import { isManager, requireUser } from "@/lib/auth";
import { updateMemberLeave, upsertMember } from "@/lib/repo";
import { memberSchema } from "@/lib/schemas";
import { HttpError } from "@/lib/errors";

type Ctx = { params: Promise<{ id: string }> };

export const PUT = route<Ctx>(async (req, { params }) => {
  const me = await requireUser();
  const { id } = await params;
  if (isManager(me)) {
    await upsertMember(id, await body(req, memberSchema));
    return { ok: true };
  }
  // Member: chỉ sửa ngày nghỉ của chính mình
  if (me.member_id !== id) throw new HttpError(403, "Bạn chỉ được sửa ngày nghỉ của chính mình");
  const b = await body(req, z.object({ leave_day: z.string().max(50), leave_plan: z.string().max(50), leave_plan_note: z.string().max(500) }));
  await updateMemberLeave(id, b.leave_day, b.leave_plan, b.leave_plan_note);
  return { ok: true };
});
