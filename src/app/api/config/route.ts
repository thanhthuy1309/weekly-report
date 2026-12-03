import { body, route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { updateConfig } from "@/lib/repo";
import { configSchema } from "@/lib/schemas";

export const PUT = route(async (req) => {
  await requireUser({ roles: ["admin", "leader"] });
  await updateConfig(await body(req, configSchema));
  return { ok: true };
});
