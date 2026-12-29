import { z } from "zod";
import { body, route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { deleteSubItem, saveSubItem } from "@/lib/roadmapRepo";
import { OWNERS, ROADMAP_STATUSES, SUB_TITLE_MAX, type SubItem } from "@/lib/roadmap";

type Ctx = { params: Promise<{ id: string }> };

const schema = z.object({
  title: z.string().trim().min(1, "Nội dung mục con bắt buộc").max(SUB_TITLE_MAX).optional(),
  owner: z.enum(OWNERS).optional(),
  status: z.enum(ROADMAP_STATUSES).optional(),
  updated_at: z.string().max(40),
});

export const PUT = route<Ctx>(async (req, { params }) => {
  const me = await requireUser();
  const { id } = await params;
  const { updated_at, ...patch } = await body(req, schema);
  const { updated_by: _, ...row } = await saveSubItem(id, patch, updated_at, me.user_id);
  const sub: SubItem = { ...row, updated_by_name: me.full_name };
  return { ok: true, sub };
});

export const DELETE = route<Ctx>(async (_req, { params }) => {
  const me = await requireUser();
  const { id } = await params;
  await deleteSubItem(id, me.user_id);
  return { ok: true };
});
