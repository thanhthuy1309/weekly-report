// Quy tắc tính toán, chép theo generate_report.py (script là chuẩn khi có khác biệt).
import { AI_AREAS, DAY_CODES, type AiUsage, type DriveImage, type Member, type Task } from "./types";

/** ID ảnh của task: ưu tiên image_file_id, nếu không có thì khớp theo tên (image_path) như script Python. */
export function resolveImageId(task: Pick<Task, "image_file_id" | "image_path">, week: { images: DriveImage[] }): string | null {
  if (task.image_file_id && week.images.some((i) => i.id === task.image_file_id)) return task.image_file_id;
  const key = normImageKey(task.image_path);
  return week.images.find((i) => normImageKey(i.name) === key)?.id ?? null;
}

const DAY_KR: Record<string, string> = { T2: "월", T3: "화", T4: "수", T5: "목", T6: "금", T7: "토", CN: "일" };

/** Start/End -> "월 · T2" hoặc "수~목 · T4–T5". */
export function periodText(a: string, b: string): string {
  if (!DAY_KR[a] || !DAY_KR[b]) return "";
  return a === b ? `${DAY_KR[a]} · ${a}` : `${DAY_KR[a]}~${DAY_KR[b]} · ${a}–${b}`;
}

/** Số ngày làm việc từ Start đến End (T2..T6). */
export function mdDays(a: string, b: string): number {
  const ia = DAY_CODES.indexOf(a as never);
  const ib = DAY_CODES.indexOf(b as never);
  if (ia < 0 || ib < 0) return 0;
  return (((ib - ia) % 5) + 5) % 5 + 1;
}

export function fmtQty(q: number): string {
  return Math.abs(q - Math.trunc(q)) < 1e-9 ? String(Math.trunc(q)) : String(+q.toFixed(4));
}

export function fmt2(n: number): string {
  return n.toFixed(2);
}

export function splitList(v: string): string[] {
  return String(v ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** "T5,T6" -> ["T5","T6"] (chỉ nhận T2..T6, đúng thứ tự). */
export function parseLeaveDays(v: string): string[] {
  const txt = String(v ?? "").toUpperCase();
  return DAY_CODES.filter((d) => txt.includes(d));
}

export function availableMd(leaveDay: string, standardMd = 5): number {
  return Math.max(0, standardMd - parseLeaveDays(leaveDay).length);
}

export function leaveNoteText(leaveDay: string, avail: number): string {
  const days = parseLeaveDays(leaveDay);
  if (!days.length) return "";
  return (
    `${days.map((d) => DAY_KR[d]).join("·")} 휴가 → 가용 ${avail.toFixed(1)} MD / ` +
    `Nghỉ phép ${days.join(",")} → khả dụng ${avail.toFixed(1)} MD`
  );
}

export function isAiUsed(tools: string, aiTools: string[]): boolean {
  const t = String(tools ?? "").toLowerCase();
  return aiTools.some((a) => a && t.includes(a.toLowerCase()));
}

// ----------------------------------------------------------------- tuần báo cáo
function pad(n: number) {
  return String(n).padStart(2, "0");
}
export function toIsoDate(d: Date): string {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
export function parseIsoDate(s: string): Date | null {
  const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(String(s ?? "").trim());
  if (!m) return null;
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
}
function addDays(d: Date, n: number) {
  return new Date(d.getTime() + n * 86400000);
}
function isoWeekday(d: Date) {
  return d.getUTCDay() === 0 ? 7 : d.getUTCDay();
}

/**
 * Từ ngày viết -> tuần báo cáo. Tuần = T2–T6 của tuần chứa (ngày − 1): viết Thứ Hai -> tuần trước.
 * Tuần thuộc tháng của ngày Thứ Năm; 1주차 = tuần có Thứ Năm đầu tiên.
 */
export function deriveWeek(writeDate: string) {
  const d = parseIsoDate(writeDate);
  if (!d) return null;
  const start = addDays(d, -isoWeekday(addDays(d, -1)));
  const end = addDays(start, 4);
  const thu = addDays(start, 3);
  const wk = Math.floor((thu.getUTCDate() - 1) / 7) + 1;
  const md = (x: Date) => `${pad(x.getUTCMonth() + 1)}/${pad(x.getUTCDate())}`;
  return {
    week_start_iso: toIsoDate(start),
    week_start: `${start.getUTCMonth() + 1}/${start.getUTCDate()}`,
    week_end: `${end.getUTCMonth() + 1}/${end.getUTCDate()}`,
    week_label_kr: `${thu.getUTCFullYear()}년 ${thu.getUTCMonth() + 1}월 ${wk}주차`,
    week_label_vn: `Tuần ${wk} tháng ${thu.getUTCMonth() + 1}/${thu.getUTCFullYear()}`,
    period: `${md(start)} (월 T2) – ${md(end)} (금 T6)`,
  };
}

// ----------------------------------------------------------------- lĩnh vực AI
export function areaIndex(area: string): number | null {
  const head = area.split("/")[0].trim();
  const full = area.trim().toLowerCase();
  const i = AI_AREAS.findIndex(
    (a) => head === a.kr || full === a.vn.toLowerCase() || head.toLowerCase() === a.vn.toLowerCase(),
  );
  return i < 0 ? null : i;
}
export function areaIndexes(area: string): Set<number> {
  const out = new Set<number>();
  for (const p of String(area ?? "").split(",")) {
    const i = areaIndex(p);
    if (i !== null) out.add(i);
  }
  return out;
}

// ----------------------------------------------------------------- sắp xếp & đánh số
export function activeMembers(members: Member[]): Member[] {
  return members.filter((m) => m.active).sort((a, b) => a.sort_order - b.sort_order);
}

/** Câu nhận xét tự sinh cho việc chưa DONE. */
export function completionComment(taskName: string): string {
  return `Hoàn thành ${taskName.trim()}`;
}

/**
 * Nhận xét trưởng nhóm: giữ dòng đã viết, thêm "Hoàn thành [tên]" cho việc chưa DONE
 * (trùng đúng câu thì bỏ qua), gỡ dòng đúng câu đó khi việc đã DONE.
 * Cùng một tên thì một dòng. Thứ tự dòng mới theo thành viên rồi task_no.
 */
export function mergeLeaderComments<T extends { status: string; task_name: string; member_id: string; task_no: number }>(
  existing: { vn: string; kr: string }[],
  tasks: T[],
  members: Member[],
): { vn: string; kr: string }[] {
  const order = new Map(activeMembers(members).map((m, i) => [m.member_id, i]));
  const allIds = new Map(members.map((m, i) => [m.member_id, 1000 + i]));
  const sorted = [...tasks].sort((a, b) => {
    const oa = order.get(a.member_id) ?? allIds.get(a.member_id) ?? 9999;
    const ob = order.get(b.member_id) ?? allIds.get(b.member_id) ?? 9999;
    return oa - ob || a.task_no - b.task_no;
  });
  const open: string[] = [];
  const done = new Set<string>();
  for (const t of sorted) {
    const name = t.task_name.trim();
    if (!name) continue;
    const line = completionComment(name);
    if (t.status.toUpperCase() === "DONE") done.add(line);
    else if (!open.includes(line)) open.push(line);
  }
  const kept = existing.filter((l) => {
    const vn = l.vn.trim();
    if (open.includes(vn)) return true;
    if (done.has(vn)) return false;
    return true;
  });
  const have = new Set(kept.map((l) => l.vn.trim()));
  return [...kept, ...open.filter((vn) => !have.has(vn)).map((vn) => ({ vn, kr: "" }))];
}

/**
 * Tóm tắt sử dụng AI, cùng câu đang có trong Team_Text.
 * Dòng 1: mỗi tổ hợp công cụ AI (đúng thứ tự danh mục AI Tool, giống TEXTJOIN của sheet) xuất hiện một lần, rồi lĩnh vực.
 * Dòng 2: câu cố định + tổng AI_effect_md (cột effect).
 */
export function aiSummaryLines(
  tasks: { tools: string; ai_area: string; ai_effect_md: number }[],
  aiToolNames: string[],
): { vn: string; kr: string }[] {
  const tools: string[] = [];
  const areas: string[] = [];
  let md = 0;
  for (const t of tasks) {
    if (!isAiUsed(t.tools, aiToolNames)) continue;
    const combo = aiToolNames.filter((n) => n && t.tools.toLowerCase().includes(n.toLowerCase())).join(", ");
    if (combo && !tools.includes(combo)) tools.push(combo);
    for (const part of String(t.ai_area ?? "").split(",")) {
      const a = part.trim();
      if (a && !areas.includes(a)) areas.push(a);
    }
    md += Number(t.ai_effect_md) || 0;
  }
  if (!tools.length && !areas.length) return [];
  const out: { vn: string; kr: string }[] = [];
  if (tools.length) {
    const toolTxt = tools.join(" · ");
    const vnAreas = areas.map(areaVn).filter(Boolean);
    const krAreas = areas.map(areaKr).filter(Boolean);
    out.push({
      vn: vnAreas.length ? `Dùng ${toolTxt} (${vnAreas.join(" · ")})` : `Dùng ${toolTxt}`,
      kr: krAreas.length ? `${toolTxt} 활용 (${krAreas.join(" · ")})` : `${toolTxt} 활용`,
    });
  }
  const total = Math.round((md + Number.EPSILON) * 100) / 100;
  if (total > 0) {
    const n = Number(total.toFixed(2)).toString();
    out.push({
      vn: `AI tạo bản nháp, người kiểm tra → tiết kiệm khoảng ${n} MD`,
      kr: `초안 생성 후 사람이 검수 → 약 ${n} MD 절감`,
    });
  }
  return out;
}

const AUTO_VN_TOOLS = /^Dùng [^()]+\([^()]+\)$/;
const AUTO_VN_EFFECT = /^AI tạo bản nháp, người kiểm tra → tiết kiệm khoảng [\d.]+ MD$/;
const AUTO_KR_TOOLS = /^[^()]+ 활용 \([^()]+\)$/;
const AUTO_KR_EFFECT = /^초안 생성 후 사람이 검수 → 약 [\d.]+ MD 절감$/;

/** Dòng do aiSummaryLines sinh (để cập nhật khi dữ liệu đổi, và không đụng dòng viết tay). */
export function isAutoAiSummary(l: { vn: string; kr: string }): boolean {
  const vn = l.vn.trim();
  const kr = l.kr.trim();
  if (vn && (AUTO_VN_TOOLS.test(vn) || AUTO_VN_EFFECT.test(vn))) return true;
  return !vn && !!kr && (AUTO_KR_TOOLS.test(kr) || AUTO_KR_EFFECT.test(kr));
}

/** Giữ dòng viết tay. Dòng tự sinh được thay bằng bản mới (hoặc gỡ khi không còn task dùng AI). */
export function mergeAiSummary(
  existing: { vn: string; kr: string }[],
  tasks: { tools: string; ai_area: string; ai_effect_md: number }[],
  aiToolNames: string[],
): { vn: string; kr: string }[] {
  const generated = aiSummaryLines(tasks, aiToolNames);
  const vn = new Set(generated.map((l) => l.vn.trim()));
  const kr = new Set(generated.map((l) => l.kr.trim()));
  const kept = existing.filter((l) => {
    if (isAutoAiSummary(l)) return false;
    if (l.vn.trim() && vn.has(l.vn.trim())) return false;
    if (!l.vn.trim() && l.kr.trim() && kr.has(l.kr.trim())) return false;
    return true;
  });
  return [...generated, ...kept];
}

function areaVn(area: string): string {
  const i = area.indexOf(" / ");
  return (i < 0 ? area : area.slice(i + 3)).trim();
}
function areaKr(area: string): string {
  const i = area.indexOf(" / ");
  return (i < 0 ? area : area.slice(0, i)).trim();
}

/** Nhận xét nguồn lực: câu cố định, không sinh từ số liệu. Tạo tuần mới vẫn ghi lại câu này. */
export const FIXED_RESOURCE_COMMENT = {
  kr: "과부하 인원 없음, 다음 주 배치 변경 없음",
  vn: "Không ai quá tải, tuần sau giữ nguyên phân công",
};

/** Bỏ mọi dòng resource_comment rồi gắn lại đúng một câu cố định. */
export function withFixedResourceComment(rows: { key: string; kr: string; vn: string }[]) {
  const rest = rows.filter((r) => r.key !== "resource_comment" && !/^resource_comment_\d+$/.test(r.key));
  return [...rest, { key: "resource_comment", kr: FIXED_RESOURCE_COMMENT.kr, vn: FIXED_RESOURCE_COMMENT.vn }];
}

/** Key sheet cho các dòng Nhận xét trưởng nhóm (một dòng không có hậu tố số). */
export function leaderCommentRows(lines: { vn: string; kr: string }[]): { key: string; vn: string; kr: string }[] {
  const filled = lines.filter((l) => l.vn.trim() || l.kr.trim());
  return filled.map((l, i) => ({
    key: filled.length === 1 ? "leader_comment" : `leader_comment_${i + 1}`,
    vn: l.vn.trim(),
    kr: l.kr.trim(),
  }));
}

/** Tên ảnh chuẩn hóa để so khớp: bỏ thư mục, đuôi, hoa/thường, số 0 đứng đầu (M03_01 = M03_1). */
export function normImageKey(path: string): string {
  const base = String(path ?? "").split(/[\\/]/).pop() ?? "";
  const stem = base.replace(/\.[^.]+$/, "").trim().toLowerCase();
  const m = /^(.*?)[_\- ]0*(\d+)$/.exec(stem);
  return m ? `${m[1]}_${m[2]}` : stem;
}

/**
 * Đánh số lại toàn bộ task: theo thứ tự thành viên, trong mỗi người theo task_no hiện tại.
 * Trả về danh sách task (đã sắp) với task_no, image_path mới, và index trong từng người.
 */
export function renumberTasks(tasks: Task[], members: Member[]): (Task & { memberIndex: number })[] {
  const order = new Map(activeMembers(members).map((m, i) => [m.member_id, i]));
  const allIds = new Map(members.map((m, i) => [m.member_id, 1000 + i]));
  const sorted = [...tasks].sort((a, b) => {
    const oa = order.get(a.member_id) ?? allIds.get(a.member_id) ?? 9999;
    const ob = order.get(b.member_id) ?? allIds.get(b.member_id) ?? 9999;
    return oa - ob || a.task_no - b.task_no;
  });
  const per = new Map<string, number>();
  return sorted.map((t, i) => {
    const k = (per.get(t.member_id) ?? 0) + 1;
    per.set(t.member_id, k);
    return { ...t, task_no: i + 1, image_path: `img/${t.member_id}_${k}.png`, memberIndex: k };
  });
}

// ----------------------------------------------------------------- số liệu tổng hợp
export interface MemberStats {
  md: number;
  avail: number;
  util: number;
  n: number;
  qty: number;
  done: number;
  ai: number;
  tools: string;
}

export function memberStats(m: Member, tasks: Task[]): MemberStats {
  const t = tasks.filter((x) => x.member_id === m.member_id);
  const total = t.reduce((s, x) => s + (x.md || 0), 0);
  const counts = new Map<string, number>();
  for (const x of t) for (const tl of splitList(x.tools)) counts.set(tl, (counts.get(tl) ?? 0) + 1);
  // Counter.most_common: nhiều nhất trước, cùng số lần thì theo thứ tự xuất hiện
  const tools = [...counts.entries()]
    .map((e, i) => ({ e, i }))
    .sort((a, b) => b.e[1] - a.e[1] || a.i - b.i)
    .slice(0, 3)
    .map((x) => x.e[0])
    .join(", ");
  return {
    md: total,
    avail: m.available_md,
    util: m.available_md ? total / m.available_md : 0,
    n: t.length,
    qty: t.reduce((s, x) => s + (x.qty || 0), 0),
    done: t.filter((x) => x.status === "DONE").length,
    ai: t.filter((x) => x.ai_used).length,
    tools,
  };
}

export interface TeamStats {
  members: number;
  md: number;
  avail: number;
  util: number;
  n: number;
  qty: number;
  done: number;
  ai: number;
}

export function teamStats(members: Member[], tasks: Task[]): TeamStats {
  const st = members.map((m) => memberStats(m, tasks));
  const md = st.reduce((s, x) => s + x.md, 0);
  const av = st.reduce((s, x) => s + x.avail, 0);
  return {
    members: members.length,
    md,
    avail: av,
    util: av ? md / av : 0,
    n: st.reduce((s, x) => s + x.n, 0),
    qty: st.reduce((s, x) => s + x.qty, 0),
    done: st.reduce((s, x) => s + x.done, 0),
    ai: st.reduce((s, x) => s + x.ai, 0),
  };
}

// ----------------------------------------------------------------- cảnh báo
export interface Warning {
  level: "error" | "warn" | "info";
  text: string;
}

export function computeWarnings(args: {
  members: Member[];
  tasks: Task[];
  aiUsages: AiUsage[];
  teamText: { key: string; kr: string; vn: string }[];
  imageKeys: Set<string>;
  imageIds: Set<string>;
}): Warning[] {
  const { members, tasks, aiUsages, teamText, imageKeys, imageIds } = args;
  const out: Warning[] = [];
  const act = activeMembers(members);
  for (const m of act) {
    const s = memberStats(m, tasks);
    if (s.util > 1) out.push({ level: "error", text: `${m.name_vn}: tỷ lệ tải ${(s.util * 100).toFixed(0)}% (> 100%)` });
    if (s.n === 0) out.push({ level: "info", text: `${m.name_vn}: chưa có công việc nào trong tuần` });
  }
  for (const t of tasks) {
    const has = (t.image_file_id && imageIds.has(t.image_file_id)) || imageKeys.has(normImageKey(t.image_path));
    if (!has) out.push({ level: "warn", text: `#${t.task_no} ${t.task_name}: chưa có ảnh sản phẩm` });
    if (t.ai_used && !t.ai_uses.trim()) out.push({ level: "info", text: `#${t.task_no} ${t.task_name}: có dùng AI nhưng chưa ghi cách dùng AI` });
  }
  for (const a of aiUsages) {
    const ok = tasks.some((t) => t.row_id === a.task_row_id || (t.member_id === a.member_id && t.task_no === a.task_no));
    if (!ok) out.push({ level: "warn", text: `AI Usage ${a.member_id} #${a.task_no} không khớp task nào` });
  }
  for (const r of teamText) {
    if ((r.kr && !r.vn) || (!r.kr && r.vn)) out.push({ level: "info", text: `Team Text "${r.key}": thiếu bản ${r.kr ? "VN" : "KR"}` });
  }
  return out;
}

/** AI Usage cho slide: mỗi task có dùng AI = 1 dòng, dựng từ Tasks (giống công thức sheet AI_Usage). aiUsages để tương thích, hiện luôn rỗng. */
export function effectiveAiRows(tasks: Task[], aiUsages: AiUsage[], aiToolNames: string[]) {
  const rows: { member_id: string; no: number; area: string; tool: string; usage: string; effect: string }[] = [];
  for (const a of aiUsages) {
    const t = tasks.find((x) => x.row_id === a.task_row_id) ?? tasks.find((x) => x.member_id === a.member_id && x.task_no === a.task_no);
    rows.push({ member_id: a.member_id, no: t ? t.task_no : a.task_no, area: a.area, tool: a.ai_tool, usage: a.usage, effect: a.effect });
  }
  for (const t of tasks) {
    if (!t.ai_used) continue;
    if (rows.some((r) => r.member_id === t.member_id && r.no === t.task_no)) continue;
    const tool = aiToolNames.filter((n) => t.tools.toLowerCase().includes(n.toLowerCase())).join(", ");
    const g = +t.ai_effect_md.toFixed(2); // công thức Sheet làm tròn 2 chữ số
    const eff = t.ai_effect_md ? `${g} MD 절감 / Tiết kiệm ${g} MD` : "";
    rows.push({ member_id: t.member_id, no: t.task_no, area: t.ai_area, tool, usage: t.ai_uses, effect: eff });
  }
  return rows;
}

// ----------------------------------------------------------------- tài khoản
/** Chuẩn hóa SĐT về E.164 (mặc định +84). */
export function normalizePhone(v: string): string {
  const s = String(v ?? "").replace(/[\s.\-()]/g, "");
  if (!s) return "";
  if (s.startsWith("+")) return s;
  if (s.startsWith("00")) return "+" + s.slice(2);
  if (s.startsWith("0")) return "+84" + s.slice(1);
  return "+" + s;
}
