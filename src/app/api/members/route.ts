import { body, route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { upsertMember } from "@/lib/repo";
import { memberSchema } from "@/lib/schemas";
import { fillKr } from "@/lib/autoTranslate";

export const POST = route(async (req) => {
  await requireUser({ roles: ["admin", "leader"] });
  const { data, warning } = await fillKr(await body(req, memberSchema), [["role_kr", "role_vn"]]);
  const id = await upsertMember(null, data);
  return { ok: true, member_id: id, warning };
});
