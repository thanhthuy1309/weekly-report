// Mẫu đo giá trị cơ sở của nhóm AEM. Nhập một lần ở form Công việc, web ghi sang sheet "Nhật ký đo".
import { deriveWeek, isAiUsed, toIsoDate } from "./calc";
import { DAY_CODES, type Task, type WeekData } from "./types";

export const WORK_TYPES = ["Migration", "Upgrade", "Patch", "Component", "Bug"] as const;
export type WorkType = (typeof WORK_TYPES)[number];
export const NO_MEASURE = "Không đo";
export const WORK_TYPE_VALUES = [...WORK_TYPES, NO_MEASURE] as const;
export const YES_NO = ["Có", "Không"] as const;
export const HOURS_PER_MD = 8;

export const WORK_TYPE_INFO: Record<WorkType, { includes: string; unit: string; start: string; stop: string; rework: string }> = {
  Migration: {
    includes: "Chuyển nội dung, template hoặc cấu hình sang cấu trúc hoặc phiên bản mới",
    unit: "trang hoặc component đã chuyển",
    start: "Nhận ticket",
    stop: "Chuyển xong và qua kiểm tra",
    rework: "Số trang phải chuyển lại do lỗi",
  },
  Upgrade: {
    includes: "Nâng cấp phiên bản AEM, SDK hoặc thư viện",
    unit: "module hoặc bundle đã nâng",
    start: "Nhận ticket",
    stop: "Nâng xong, build và test đạt",
    rework: "Số lỗi phát sinh sau nâng cấp",
  },
  Patch: {
    includes: "Áp dụng bản vá bảo mật, hotfix hoặc service pack",
    unit: "bản vá đã áp dụng",
    start: "Nhận ticket",
    stop: "Áp dụng xong và kiểm tra đạt",
    rework: "Số lần phải vá lại",
  },
  Component: {
    includes: "Tạo hoặc sửa component: HTL, Sling Model, dialog, clientlib",
    unit: "component hoàn thành",
    start: "Nhận thiết kế hoặc spec",
    stop: "Merge sau review",
    rework: "Số vòng sửa theo review",
  },
  Bug: { includes: "Tìm nguyên nhân và sửa lỗi", unit: "bug đã sửa", start: "Nhận ticket", stop: "Ticket đóng", rework: "Số lần bug bị mở lại" },
};
export const isWorkType = (v: string): v is WorkType => (WORK_TYPES as readonly string[]).includes(v);

export interface MeasureEntry {
  key: string;
  task_row_id: string; // trống: dòng nhập tay trong Sheet
  done_date: string; // YYYY-MM-DD, trống = chưa xong, chưa tính vào tổng hợp
  person: string;
  ticket: string;
  client: string;
  work_type: WorkType;
  ai_allowed: string; // "Có" | "Không"
  ai_used: string; // "Có" | "Không"
  qty: number;
  hours: number;
  rework: number;
  note: string;
  md_weeks: MdWeeks;
  updated_at: string;
}

/** MD của từng tuần (khóa là Thứ Hai), để việc kéo dài nhiều tuần được cộng dồn. Lưu dạng "2027-01-04:3; 2027-01-11:2". */
export type MdWeeks = Record<string, number>;
export function parseMdWeeks(s: string): MdWeeks {
  const out: MdWeeks = {};
  for (const m of s.matchAll(/(\d{4}-\d{2}-\d{2}):(\d+(?:\.\d+)?)/g)) out[m[1]] = Number(m[2]);
  return out;
}
export const formatMdWeeks = (w: MdWeeks) =>
  Object.keys(w)
    .sort()
    .map((k) => `${k}:${w[k]}`)
    .join("; ");
const sumMd = (w: MdWeeks) => Object.values(w).reduce((s, x) => s + x, 0);
/** MD đã ghi ở các tuần trước tuần đang làm. */
export const earlierMd = (w: MdWeeks, weekStart: string) => sumMd(Object.fromEntries(Object.entries(w).filter(([k]) => k !== weekStart)));
export const weekStartOf = (week: WeekData) => deriveWeek(week.config.write_date)?.week_start_iso ?? "";

/** Số đo suy từ một công việc. `weeks`: MD đã ghi trước đó của công việc này. */
export function entryFromTask(t: Task, week: WeekData, weeks: MdWeeks): Omit<MeasureEntry, "key" | "updated_at"> {
  if (!isWorkType(t.work_type)) throw new Error("Công việc không thuộc mẫu đo");
  const start = weekStartOf(week);
  if (!start) throw new Error("Tuần hiện tại chưa có ngày viết hợp lệ");
  const md_weeks = { ...weeks, [start]: t.md };
  const day = Math.max(0, DAY_CODES.indexOf(t.end as (typeof DAY_CODES)[number]));
  return {
    task_row_id: t.row_id,
    done_date: t.status === "DONE" ? toIsoDate(new Date(Date.parse(`${start}T00:00:00Z`) + day * 86400000)) : "",
    person: week.members.find((m) => m.member_id === t.member_id)?.name_vn ?? t.member_id,
    ticket: t.task_name,
    client: t.client,
    work_type: t.work_type,
    ai_allowed: t.ai_allowed,
    ai_used: isAiUsed(t.tools, week.lists.ai_tools) ? "Có" : "Không",
    qty: t.qty,
    hours: sumMd(md_weeks) * HOURS_PER_MD,
    rework: t.rework,
    note: t.comment,
    md_weeks,
  };
}

/** Lựa chọn "cho phép AI" gần nhất của cùng khách hàng. */
export function suggestAiAllowed(entries: MeasureEntry[], client: string): string {
  const same = entries.filter((e) => client && e.client === client && e.ai_allowed);
  return same.sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0]?.ai_allowed ?? "";
}

// --------------------------------------------------------------------------- tổng hợp (cùng công thức với mẫu)
export const hoursPerUnit = (l: { hours: number; qty: number }[]): number | null => {
  const qty = l.reduce((s, e) => s + e.qty, 0);
  return qty ? l.reduce((s, e) => s + e.hours, 0) / qty : null;
};
export const finished = (entries: MeasureEntry[], month = "") => entries.filter((e) => e.done_date && (!month || e.done_date.startsWith(month)));

function stats(l: MeasureEntry[]) {
  const allowed = l.filter((e) => e.ai_allowed === "Có");
  return {
    count: l.length,
    qty: l.reduce((s, e) => s + e.qty, 0),
    hours: l.reduce((s, e) => s + e.hours, 0),
    perUnit: hoursPerUnit(l),
    rework: l.length ? l.reduce((s, e) => s + e.rework, 0) / l.length : null,
    allowedCount: allowed.length,
    perUnitAllowed: hoursPerUnit(allowed),
    perUnitBanned: hoursPerUnit(l.filter((e) => e.ai_allowed === "Không")),
  };
}
export const summaryByType = (l: MeasureEntry[]) => WORK_TYPES.map((type) => ({ type, ...stats(l.filter((e) => e.work_type === type)) }));
export function summaryByPerson(l: MeasureEntry[]) {
  return [...new Set(l.map((e) => e.person))].map((person) => {
    const mine = l.filter((e) => e.person === person);
    return { person, count: mine.length, hours: mine.reduce((s, e) => s + e.hours, 0) };
  });
}
