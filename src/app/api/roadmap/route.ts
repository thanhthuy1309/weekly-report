import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { readUsers } from "@/lib/repo";
import { readRoadmap } from "@/lib/roadmapRepo";
import type { RoadmapProgress } from "@/lib/roadmap";

export const GET = route(async () => {
  await requireUser();
  const [rows, { users }] = await Promise.all([readRoadmap(), readUsers()]);
  const names = new Map(users.map((u) => [u.user_id, u.full_name]));
  const progress: RoadmapProgress = {};
  for (const [id, { updated_by, ...r }] of Object.entries(rows)) progress[id] = { ...r, updated_by_name: names.get(updated_by) ?? "" };
  return { progress };
});
