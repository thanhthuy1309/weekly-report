import { body, route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { upsertMember } from "@/lib/repo";
import { memberSchema } from "@/lib/schemas";

export const POST = route(async (req) => {
  await requireUser({ roles: ["admin", "leader"] });
  const input = await body(req, memberSchema);
  const id = await upsertMember(null, input);
  return { ok: true, member_id: id };
});
