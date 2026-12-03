import { body, route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { saveLists } from "@/lib/repo";
import { listsSchema } from "@/lib/schemas";

export const PUT = route(async (req) => {
  await requireUser({ roles: ["admin"] });
  await saveLists(await body(req, listsSchema));
  return { ok: true };
});
