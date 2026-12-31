import { z } from "zod";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { deriveWeek } from "@/lib/calc";
import { listBackups, loadBackupTasks, loadWeek } from "@/lib/repo";
import { PEOPLE, type Quarter } from "@/lib/roadmap";
import { groupTasks, memberKeys, mondayOf, weeksOfQuarter, type RoadmapWeeks } from "@/lib/roadmapWeeks";

const CONCURRENCY = 4;

/** Công việc thật của từng người theo tuần: tuần đang làm từ file chính, tuần cũ từ file backup. */
export const GET = route(async (req) => {
  await requireUser();
  const url = new URL(req.url);
  const q = z.coerce.number().int().min(1).max(4).parse(url.searchParams.get("q")) as Quarter;
  const wanted = new Set(weeksOfQuarter(q));
  const [cur, backups] = await Promise.all([loadWeek(undefined, url.searchParams.get("fresh") === "1"), listBackups()]);

  const matched = new Set(memberKeys(cur.members).values());
  const out: RoadmapWeeks = { weeks: {}, failed: [], unmatched: PEOPLE.filter((p) => !matched.has(p.key)).map((p) => p.name) };
  const curWeek = deriveWeek(cur.config.write_date)?.week_start_iso;
  if (curWeek && wanted.has(curWeek)) out.weeks[curWeek] = groupTasks(cur.tasks, cur.members);

  const byWeek = new Map<string, string>();
  for (const b of backups) {
    const w = b.weekStart && mondayOf(b.weekStart);
    if (w && w !== curWeek && wanted.has(w) && !byWeek.has(w)) byWeek.set(w, b.fileId);
  }
  const queue = [...byWeek];
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      for (let job = queue.shift(); job; job = queue.shift()) {
        const [w, fileId] = job;
        try {
          const { tasks, members } = await loadBackupTasks(fileId);
          out.weeks[w] = groupTasks(tasks, members);
        } catch (e) {
          console.error(`Không đọc được file backup tuần ${w}`, e);
          out.failed.push(w);
        }
      }
    }),
  );
  return out;
});
