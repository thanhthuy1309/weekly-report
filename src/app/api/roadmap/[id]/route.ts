import { z } from "zod";
import { body, route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { saveRoadmap } from "@/lib/roadmapRepo";
import { ROADMAP_STATUSES, type RoadmapEntry } from "@/lib/roadmap";

type Ctx = { params: Promise<{ id: string }> };

const schema = z.object({
  status: z.enum(ROADMAP_STATUSES).optional(),
  note: z.string().trim().max(1000).optional(),
  updated_at: z.string().max(40),
});

/** Mọi tài khoản đã đăng nhập đều cập nhật được mọi việc trong lộ trình. */
export const PUT = route<Ctx>(async (req, { params }) => {
  const me = await requireUser();
  const { id } = await params;
  const { updated_at, ...patch } = await body(req, schema);
  const { status, note, updated_at: savedAt } = await saveRoadmap(id, patch, updated_at, me.user_id);
  const entry: RoadmapEntry = { status, note, updated_at: savedAt, updated_by_name: me.full_name };
  return { ok: true, entry };
});
