import { z } from "zod";
import { body, route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { addSubItem } from "@/lib/roadmapRepo";
import { OWNERS, SUB_TITLE_MAX, type SubItem } from "@/lib/roadmap";

const schema = z.object({
  item_id: z.string().max(40),
  title: z.string().trim().min(1, "Nội dung mục con bắt buộc").max(SUB_TITLE_MAX),
  owner: z.enum(OWNERS),
});

/** Mọi tài khoản đã đăng nhập đều thêm, sửa, xóa được mục con. */
export const POST = route(async (req) => {
  const me = await requireUser();
  const { item_id, title, owner } = await body(req, schema);
  const { updated_by: _, ...row } = await addSubItem(item_id, { title, owner }, me.user_id);
  const sub: SubItem = { ...row, updated_by_name: me.full_name };
  return { ok: true, sub };
});
