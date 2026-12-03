import { z } from "zod";
import { body, route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { translateViToKo } from "@/lib/translate";

export const POST = route(async (req) => {
  await requireUser();
  const { texts } = await body(req, z.object({ texts: z.array(z.string().max(2000)).min(1).max(50) }));
  return { texts: await translateViToKo(texts) };
});
