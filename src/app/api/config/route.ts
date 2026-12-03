import { body, route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { updateConfig } from "@/lib/repo";
import { configSchema } from "@/lib/schemas";
import { fillKr } from "@/lib/autoTranslate";

export const PUT = route(async (req) => {
  await requireUser({ roles: ["admin", "leader"] });
  const { data, warning } = await fillKr(await body(req, configSchema), [["team_name_kr", "team_name_vn"]]);
  await updateConfig(data);
  return { ok: true, warning };
});
