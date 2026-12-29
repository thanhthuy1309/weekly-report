import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { readMeasure } from "@/lib/measureRepo";

export const GET = route(async () => {
  await requireUser();
  return { entries: await readMeasure() };
});
