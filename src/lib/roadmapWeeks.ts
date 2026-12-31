// Chia lộ trình và công việc thật theo tuần (Thứ Hai đến Chủ Nhật) cho tab "Từng người".
import { PEOPLE, daysBetween, itemsOf, personStatus, quarterOf, type PersonKey, type Quarter, type RoadmapData, type RoadmapItem, type RoadmapStatus } from "./roadmap";
import type { Member, Task } from "./types";

const YEAR = 2027;
const DAY = 86400000;
const toUtc = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
export const addDaysIso = (iso: string, n: number) => new Date(toUtc(iso) + n * DAY).toISOString().slice(0, 10);

/** Thứ Hai của tuần chứa ngày này. */
export const mondayOf = (iso: string) => addDaysIso(iso, -((new Date(toUtc(iso)).getUTCDay() + 6) % 7));

/** Quý mở mặc định: trước 2027 là Q1, sau 2027 là Q4. */
export function currentQuarter(today: string): Quarter {
  const y = Number(today.slice(0, 4));
  return y < YEAR ? 1 : y > YEAR ? 4 : quarterOf(today);
}

/** Các Thứ Hai của mọi tuần có ít nhất một ngày trong quý. Tuần vắt qua hai quý có mặt ở cả hai. */
export function weeksOfQuarter(q: Quarter): string[] {
  const first = `${YEAR}-${String(q * 3 - 2).padStart(2, "0")}-01`;
  const next = q === 4 ? `${YEAR + 1}-01-01` : `${YEAR}-${String(q * 3 + 1).padStart(2, "0")}-01`;
  const out: string[] = [];
  for (let w = mondayOf(first); w < next; w = addDaysIso(w, 7)) out.push(w);
  return out;
}

export type WeekItemGroup = "late" | "due" | "soon";
export interface WeekItem {
  item: RoadmapItem;
  status: RoadmapStatus;
  group: WeekItemGroup;
}
/**
 * Việc lộ trình của một người ở một tuần: việc đến hạn trong tuần.
 * Riêng tuần hiện tại có thêm việc chưa xong đã quá hạn từ các tuần trước và việc đến hạn trong 14 ngày tới.
 */
export function weekItems(data: RoadmapData, key: PersonKey, weekStart: string, today: string): WeekItem[] {
  const weekEnd = addDaysIso(weekStart, 6);
  const isCurrent = mondayOf(today) === weekStart;
  const out: WeekItem[] = [];
  for (const item of itemsOf(data, key)) {
    const status = personStatus(data, item, key);
    if (item.due >= weekStart && item.due <= weekEnd) out.push({ item, status, group: "due" });
    else if (isCurrent && status !== "DONE") {
      if (item.due < weekStart) out.push({ item, status, group: "late" });
      else if (daysBetween(today, item.due) <= 14) out.push({ item, status, group: "soon" });
    }
  }
  return out;
}

/** Việc chưa xong của một người đến hạn hôm nay (daysLate = 0) hoặc đã quá hạn, trễ lâu nhất trước. */
export function dueAlerts(data: RoadmapData, key: PersonKey, today: string): { item: RoadmapItem; daysLate: number }[] {
  return itemsOf(data, key)
    .filter((i) => i.due <= today && personStatus(data, i, key) !== "DONE")
    .map((item) => ({ item, daysLate: daysBetween(item.due, today) }));
}

// --------------------------------------------------------------------------- công việc thật
export interface WeekTask {
  client: string;
  task_name: string;
  status: string;
}
export type PersonTasks = Record<PersonKey, WeekTask[]>;
export interface RoadmapWeeks {
  /** Công việc thật theo Thứ Hai của tuần. Tuần không có dữ liệu thì không có khóa. */
  weeks: Record<string, PersonTasks>;
  /** Tuần có file backup nhưng không đọc được. */
  failed: string[];
  /** Người trong lộ trình không tìm thấy trong sheet Members hiện tại. */
  unmatched: string[];
}

const lastWord = (s: string) => s.normalize("NFC").trim().toLowerCase().split(/\s+/).pop() ?? "";

/** Ghép theo tên gọi (từ cuối của tên VN), không theo mã: thứ tự M01–M03 khác thứ tự trong lộ trình. */
export function memberKeys(members: Pick<Member, "member_id" | "name_vn">[]): Map<string, PersonKey> {
  const out = new Map<string, PersonKey>();
  for (const p of PEOPLE) {
    const found = members.filter((m) => lastWord(m.name_vn) === lastWord(p.name));
    if (found.length === 1) out.set(found[0].member_id, p.key); // trùng tên thì bỏ qua còn hơn gán nhầm
  }
  return out;
}

export function groupTasks(tasks: Pick<Task, "member_id" | "client" | "task_name" | "status">[], members: Pick<Member, "member_id" | "name_vn">[]): PersonTasks {
  const keys = memberKeys(members);
  const out: PersonTasks = { m1: [], m2: [], m3: [] };
  for (const t of tasks) {
    const k = keys.get(t.member_id);
    if (k) out[k].push({ client: t.client, task_name: t.task_name, status: t.status });
  }
  return out;
}
