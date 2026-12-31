// Lộ trình AI-Native 2027 của nhóm AEM (nguồn: bản chốt V9). Kế hoạch cố định ở đây, tiến độ lưu trong sheet Roadmap.
// Không đổi `id` của việc đã có: tiến độ trong sheet gắn theo id.

export const ROADMAP_STATUSES = ["TODO", "DOING", "DONE"] as const;
export type RoadmapStatus = (typeof ROADMAP_STATUSES)[number];
export const ROADMAP_STATUS_VN: Record<RoadmapStatus, string> = { TODO: "Chưa làm", DOING: "Đang làm", DONE: "Xong" };

export type PersonKey = "m1" | "m2" | "m3";
export const OWNERS = ["m1", "m2", "m3", "all"] as const;
export type Owner = (typeof OWNERS)[number];
export type Quarter = 1 | 2 | 3 | 4;

export interface Person {
  key: PersonKey;
  name: string;
  role: string;
  color: string;
  lv3Month: number;
  lv3Note: string;
  focus: string[];
}

export interface RoadmapItem {
  id: string;
  due: string; // YYYY-MM-DD
  owner: Owner;
  title: string;
  src: string;
  cert: boolean;
}

export interface RoadmapEntry {
  status: RoadmapStatus;
  note: string;
  updated_at: string;
  updated_by_name: string;
}
export type RoadmapProgress = Record<string, RoadmapEntry>;

/** Mục con do thành viên tự thêm, lưu trong sheet Roadmap_Subitems. */
export interface SubItem {
  id: string; // "<id việc cha>.<ngẫu nhiên>"
  item_id: string;
  title: string;
  owner: Owner;
  status: RoadmapStatus;
  updated_at: string;
  updated_by_name: string;
}
export const SUB_TITLE_MAX = 300;
export interface RoadmapData {
  progress: RoadmapProgress;
  subs: SubItem[];
}

/** Sự kiện trên window, phát khi trang Lộ trình AI vừa lưu thay đổi. */
export const ROADMAP_CHANGED = "roadmap:changed";

export const KICKOFF = "2027-01-04";

export const PEOPLE: Person[] = [
  {
    key: "m1",
    name: "Thùy",
    role: "Team Lead",
    color: "#2443a6",
    lv3Month: 6,
    lv3Note: "mốc 25% của cả nhóm",
    focus: [
      "Điều phối nhóm, làm việc với GĐ GCC, PM và nhóm AEM frontend Hàn Quốc",
      "Dẫn đầu Lv.3: pipeline tự động hóa migration (Q2)",
      "Giữ thư viện tài sản chung GCC",
      "Workflow ②: AI review code PR lần 1",
    ],
  },
  {
    key: "m2",
    name: "Thanh",
    role: "Senior",
    color: "#0e7c86",
    lv3Month: 9,
    lv3Note: "cùng với Thùy thành 50%",
    focus: [
      "Lv.3 tháng 9: agent cho patch · upgrade",
      "Workflow ③: bắt buộc phân tích ảnh hưởng upgrade · patch",
      "Tài liệu hóa code legacy theo repository phụ trách",
    ],
  },
  {
    key: "m3",
    name: "Nhã",
    role: "Senior",
    color: "#8a4fb0",
    lv3Month: 12,
    lv3Note: "đủ 100%",
    focus: [
      "Lv.3 tháng 12: agent thiết kế → component",
      "Workflow ①: template tạo component",
      "Thí điểm agent thiết kế → component từ Q3, phạm vi theo thỏa thuận với FE Hàn Quốc",
    ],
  },
];

const it = (id: string, due: string, owner: Owner, title: string, src: string, cert = false): RoadmapItem => ({ id, due, owner, title, src, cert });
const MONTH_END = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export const ROADMAP_ITEMS: RoadmapItem[] = [
  // Q1
  it("a01", "2027-01-03", "m1", "Xác nhận cả 3 người đã có tài khoản Claude Code và hạn mức dùng (GĐ GCC cấp trước kick-off)", "Tr.15"),
  it("a02", "2027-01-04", "all", "Kick-off Phase 1: thống nhất lịch tuần và nơi ghi tiến độ của nhóm", "Tr.18"),
  it("a03", "2027-01-08", "m1", "Lập mẫu đo giá trị cơ sở theo loại việc (migration, upgrade, patch, component, bug) và gửi cả nhóm", "Tr.11, 16"),
  it("a04", "2027-01-15", "m1", "Mời nhóm AEM frontend Hàn Quốc họp về phạm vi hỗ trợ ui.frontend · clientlib", "Tr.11, 17"),
  it("a05", "2027-01-22", "m1", "Gửi yêu cầu cấp AEM sandbox 6.5 cho nhóm DEV, nêu rõ hạn cuối tháng 3", "Tr.15"),
  it("a06", "2027-01-22", "all", "Chốt bộ công cụ chuẩn: Claude Code và prompt dùng chung, thay cho 7 công cụ đang dùng", "Tr.11"),
  it("a07", "2027-01-29", "all", "Hoàn tất 4 tuần đo giá trị cơ sở và nộp số liệu theo mẫu chung", "Tr.16"),
  it("a08", "2027-01-31", "m1", "Gửi danh sách khách hàng AEM theo cấp A·B·C cho PM và tổng hợp; khách chưa chốt coi là cấp C", "Tr.15"),
  it("a09", "2027-02-19", "m1", "Đề xuất dự án nội bộ làm minh chứng thay thế cho người phụ trách khách hàng cấp C (GĐ GCC chốt cuối tháng 2)", "Tr.15, 16"),
  it("a10", "2027-02-26", "m3", "Workflow ①: hoàn thiện template tạo component và dùng trong việc thực", "Tr.11"),
  it("a11", "2027-02-26", "m1", "Workflow ②: đưa AI review code PR lần 1 vào quy trình PR của nhóm", "Tr.11"),
  it("a12", "2027-02-26", "m2", "Workflow ③: áp dụng bắt buộc phân tích ảnh hưởng khi upgrade · patch", "Tr.11"),
  it("a13", "2027-03-05", "all", "Tài liệu hóa code legacy theo repository mình phụ trách", "Tr.11"),
  it("a14", "2027-03-12", "m1", "Họp với nhóm AEM frontend Hàn Quốc và chốt phạm vi hỗ trợ ui.frontend · clientlib", "Tr.17"),
  it("a15a", "2027-03-15", "m1", "Nộp hồ sơ Lv.2: áp dụng ≥3 workflow và portfolio", "Tr.2, 16"),
  it("a15b", "2027-03-15", "m2", "Nộp hồ sơ Lv.2: áp dụng ≥3 workflow và portfolio", "Tr.2, 16"),
  it("a15c", "2027-03-15", "m3", "Nộp hồ sơ Lv.2: áp dụng ≥3 workflow và portfolio", "Tr.2, 16"),
  it("a16", "2027-03-19", "m1", "Chuẩn bị bản chia sẻ đầu tiên của tài sản chung GCC (prompt, template component, tài liệu legacy)", "Tr.11"),
  it("a17", "2027-03-20", "m1", "Xem xét hồ sơ Lv.2 của 2 Senior", "Tr.16"),
  it("a18", "2027-03-31", "m1", "Xác nhận có AEM sandbox; nếu chưa có thì Q3 chuyển sang phạm vi migration · upgrade · patch", "Tr.15"),
  it("a19", "2027-03-31", "m1", "Chia sẻ tài sản chung GCC tháng 3", "Tr.11"),
  it("a20", "2027-03-31", "all", "Chứng nhận Q1: toàn bộ Lv.2 (GĐ GCC chốt cuối tháng)", "Tr.16", true),
  // Q2
  it("b01", "2027-04-16", "m1", "Xin GĐ GCC công nhận pipeline migration nội bộ (dữ liệu ẩn danh) là minh chứng Lv.3", "Tr.16"),
  it("b02", "2027-04-30", "m1", "Thiết kế pipeline tự động hóa migration: đầu vào, bước kiểm tra, người duyệt", "Tr.11"),
  it("b03", "2027-05-28", "m1", "Chạy pipeline migration trên dự án được phép hoặc dự án nội bộ được công nhận, ghi chỉ số", "Tr.11"),
  it("b04", "2027-06-11", "m1", "Hoàn thiện hồ sơ Lv.3: pipeline tự thiết kế, chỉ số dự án thực, đóng góp tài sản chung", "Tr.2, 16"),
  it("b05", "2027-06-15", "m1", "Nộp hồ sơ Lv.3 (mốc 25%) cho GĐ GCC, người đánh giá trực tiếp trưởng nhóm", "Tr.16"),
  it("b09", "2027-06-30", "m2", "Dựng bản đầu agent patch · upgrade để chuẩn bị Lv.3 tháng 9", "Tr.11"),
  it("b10", "2027-06-30", "m3", "Lập kế hoạch thí điểm agent thiết kế → component, phạm vi theo thỏa thuận với FE Hàn Quốc", "Tr.11"),
  it("b06", "2027-06-30", "m1", "Chốt mục tiêu năng suất theo số đo thực (đang tạm tính +25~30%); sau tháng 6 muốn đổi phải được GĐ duyệt", "Tr.11, 16"),
  it("b07", "2027-06-30", "m1", "Cập nhật tài sản chung GCC tháng 6", "Tr.11"),
  it("b08", "2027-06-30", "all", "Chứng nhận Q2: Lv.3 25%", "Tr.16", true),
  // Q3
  it("c01", "2027-07-30", "m2", "Vận hành agent patch · upgrade trên dự án được phép, ghi chỉ số so với giá trị cơ sở", "Tr.11"),
  it("c02", "2027-08-31", "m3", "Thí điểm agent thiết kế → component trên dự án được phép", "Tr.11"),
  it("c03", "2027-08-31", "m1", "Review thiết kế pipeline component và xác nhận phạm vi AI theo từng khách hàng", "Tr.11, 15"),
  it("c04", "2027-09-15", "m2", "Nộp hồ sơ Lv.3 (mốc 50%)", "Tr.16"),
  it("c05", "2027-09-20", "m1", "Xem xét hồ sơ Lv.3 của Senior nộp tháng 9", "Tr.16"),
  it("c07", "2027-09-30", "m1", "Kiểm tra phạm vi mở rộng nửa cuối năm; lập kế hoạch bổ sung nếu chuyên môn chưa đạt", "Tr.16"),
  it("c06", "2027-09-30", "all", "Chứng nhận Q3: Lv.3 50%", "Tr.16", true),
  // Q4
  it("d01", "2027-10-29", "m3", "Đưa agent thiết kế → component vào dự án được phép và ghi chỉ số", "Tr.11"),
  it("d02", "2027-11-30", "m3", "Hoàn thiện pipeline tự thiết kế và chuẩn bị hồ sơ Lv.3", "Tr.2"),
  it("d03", "2027-12-15", "m3", "Nộp hồ sơ Lv.3 (mốc 100%)", "Tr.16"),
  it("d04", "2027-12-15", "m1", "Đo năng suất dự án được phép AI so với Q1 (mục tiêu +25~30%)", "Tr.11"),
  it("d05", "2027-12-15", "all", "Nộp đóng góp tài sản chung GCC cuối năm và cập nhật tháng 12", "Tr.11"),
  it("d06", "2027-12-20", "m1", "Xem xét hồ sơ Lv.3 của Senior nộp tháng 12", "Tr.16"),
  it("d08", "2027-12-31", "m1", "Báo cáo kết quả năm của nhóm AEM và lập kế hoạch 2028", "Tr.16"),
  it("d07", "2027-12-31", "all", "Chứng nhận Q4: toàn bộ Lv.3", "Tr.16", true),
  // Chỉ số hằng tháng (tháng 2 → 12)
  ...Array.from({ length: 11 }, (_, i) => {
    const m = i + 2;
    const mm = String(m).padStart(2, "0");
    return it(`mt${mm}`, `2027-${mm}-${MONTH_END[m - 1]}`, "all", `Ghi chỉ số tháng ${m} theo mẫu đo chung`, "Tr.16");
  }),
].sort((a, b) => a.due.localeCompare(b.due) || Number(a.cert) - Number(b.cert));

export const QUARTERS: Quarter[] = [1, 2, 3, 4];
export const QUARTER_NAME: Record<Quarter, string> = { 1: "Q1 · Nền tảng", 2: "Q2 · Thí điểm", 3: "Q3 · Mở rộng", 4: "Q4 · Native" };

const ITEM_BY_ID = new Map(ROADMAP_ITEMS.map((i) => [i.id, i]));
export const roadmapItem = (id: string) => ITEM_BY_ID.get(id);
export const isSubId = (id: string) => id.includes(".");
/** Việc lộ trình mà một liên kết trỏ tới: id việc, hoặc id mục con thì lấy việc cha. */
export const linkedItem = (id: string) => roadmapItem(id.split(".")[0]);
/** Mục con viết cứng của bản trước (vd "a07-m1") không còn: đưa liên kết về việc cha. */
export const normalizeLink = (id: string) => id.replace(/^(\w+)-m[123]$/, "$1");
export const ownerName = (o: Owner) => PEOPLE.find((p) => p.key === o)?.name ?? "Cả nhóm";

/** Hồ sơ phải nộp để tính số người đạt ở từng mốc quý. */
export const COVERAGE = [
  { month: "Tháng 3", level: "Lv.2", goal: "toàn bộ Lv.2", ids: ["a15a", "a15b", "a15c"] },
  { month: "Tháng 6", level: "Lv.3 25%", goal: "mục tiêu 25%", ids: ["b05"] },
  { month: "Tháng 9", level: "Lv.3 50%", goal: "mục tiêu 50%", ids: ["b05", "c04"] },
  { month: "Tháng 12", level: "Lv.3 100%", goal: "mục tiêu 100%", ids: ["b05", "c04", "d03"] },
];

// --------------------------------------------------------------------------- tính toán
const utc = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
const WEEKDAY = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

/** Ngày hôm nay theo giờ máy người dùng, dạng YYYY-MM-DD. */
export function localToday(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
export const daysBetween = (from: string, to: string) => Math.round((utc(to) - utc(from)) / 86400000);
export const quarterOf = (due: string) => (Math.floor((Number(due.slice(5, 7)) - 1) / 3) + 1) as Quarter;
export const formatDue = (iso: string) => `${WEEKDAY[new Date(utc(iso)).getUTCDay()]} ${iso.slice(8)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
export const subsOf = (d: RoadmapData, id: string) => d.subs.filter((s) => s.item_id === id);

function combine(subs: SubItem[]): RoadmapStatus {
  if (subs.every((s) => s.status === "DONE")) return "DONE";
  return subs.every((s) => s.status === "TODO") ? "TODO" : "DOING";
}
/** Có mục con thì tính từ mục con, chưa có thì theo trạng thái đã lưu của việc. */
export function statusOf(d: RoadmapData, id: string): RoadmapStatus {
  const subs = subsOf(d, id);
  return subs.length ? combine(subs) : (d.progress[id]?.status ?? "TODO");
}
const isFor = (owner: Owner, key: PersonKey) => owner === key || owner === "all";
/** Việc của một người: mình phụ trách, việc cả nhóm, hoặc có mục con giao cho mình. */
export const itemsOf = (d: RoadmapData, key: PersonKey) => ROADMAP_ITEMS.filter((i) => isFor(i.owner, key) || subsOf(d, i.id).some((s) => isFor(s.owner, key)));
/** Trạng thái tính riêng cho một người. Người phụ trách việc thì phải đợi mọi mục con, người khác chỉ tính mục của mình. */
export function personStatus(d: RoadmapData, i: RoadmapItem, key: PersonKey): RoadmapStatus {
  const mine = i.owner === key ? [] : subsOf(d, i.id).filter((s) => isFor(s.owner, key));
  return mine.length ? combine(mine) : statusOf(d, i.id);
}

/** Trạng thái việc lộ trình suy từ các công việc đang gắn với nó. Không còn công việc nào gắn thì null (giữ nguyên). */
export function statusFromTasks(tasks: { roadmap_id: string; status: string }[], id: string): RoadmapStatus | null {
  const linked = tasks.filter((t) => t.roadmap_id === id);
  if (!linked.length) return null;
  return linked.every((t) => t.status === "DONE") ? "DONE" : "DOING";
}

export type Urgency = "done" | "late" | "soon" | "none";
export function urgency(i: RoadmapItem, status: RoadmapStatus, today: string): Urgency {
  if (status === "DONE") return "done";
  const n = daysBetween(today, i.due);
  return n < 0 ? "late" : n <= 14 ? "soon" : "none";
}

export function summarize(items: RoadmapItem[], statusFor: (i: RoadmapItem) => RoadmapStatus, today: string) {
  const s = { total: items.length, done: 0, doing: 0, late: 0, soon: 0 };
  for (const i of items) {
    const st = statusFor(i);
    if (st === "DONE") s.done++;
    if (st === "DOING") s.doing++;
    const u = urgency(i, st, today);
    if (u === "late") s.late++;
    if (u === "soon") s.soon++;
  }
  return s;
}
