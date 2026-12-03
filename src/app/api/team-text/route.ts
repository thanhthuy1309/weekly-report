import { body, route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { saveTeamText } from "@/lib/repo";
import { teamTextSchema } from "@/lib/schemas";

export const PUT = route(async (req) => {
  await requireUser({ roles: ["admin", "leader"] });
  const { rows } = await body(req, teamTextSchema);
  await saveTeamText(rows.filter((r) => r.kr || r.vn));
  return { ok: true };
});
