import { body, route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { saveTeamText } from "@/lib/repo";
import { teamTextSchema } from "@/lib/schemas";
import { fillKrRows } from "@/lib/autoTranslate";

export const PUT = route(async (req) => {
  await requireUser({ roles: ["admin", "leader"] });
  const { rows } = await body(req, teamTextSchema);
  const filled = await fillKrRows(rows.filter((r) => r.kr || r.vn));
  await saveTeamText(filled.rows);
  return { ok: true, warning: filled.warning };
});
