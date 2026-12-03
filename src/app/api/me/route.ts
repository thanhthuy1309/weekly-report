import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth";

export const GET = route(async () => {
  return { user: await requireUser() };
});
