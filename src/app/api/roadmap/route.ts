import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { readUsers } from "@/lib/repo";
import { readRoadmap } from "@/lib/roadmapRepo";
import type { RoadmapData } from "@/lib/roadmap";

export const GET = route(async () => {
  await requireUser();
  const [{ rows, subs }, { users }] = await Promise.all([readRoadmap(), readUsers()]);
  const names = new Map(users.map((u) => [u.user_id, u.full_name]));
  const data: RoadmapData = { progress: {}, subs: subs.map(({ updated_by, ...s }) => ({ ...s, updated_by_name: names.get(updated_by) ?? "" })) };
  for (const [id, { updated_by, ...r }] of Object.entries(rows)) data.progress[id] = { ...r, updated_by_name: names.get(updated_by) ?? "" };
  return data;
});
