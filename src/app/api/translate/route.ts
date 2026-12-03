import { z } from "zod";
import { body, route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { translateItems } from "@/lib/translate";

export const POST = route(async (req) => {
  await requireUser();
  const { texts, to } = await body(req, z.object({ texts: z.array(z.string().max(2000)).min(1).max(50), to: z.enum(["ko", "en"]).default("ko") }));
  return { texts: await translateItems(texts.map((text) => ({ text, to }))) };
});
