// Kiểu dữ liệu dùng chung giữa server và trình duyệt.

export type Role = "admin" | "leader" | "member";

export const STATUSES = ["DONE", "IN PROGRESS", "WAITING F/B", "MODIFYING", "HOLDING"] as const;
export type Status = (typeof STATUSES)[number];

export const DAY_CODES = ["T2", "T3", "T4", "T5", "T6"] as const;
export type DayCode = (typeof DAY_CODES)[number];

/** 6 lĩnh vực AI cố định (khớp 6 ô trên slide). Giá trị lưu trong sheet: "KR / VN". */
export const AI_AREAS: { kr: string; vn: string }[] = [
  { kr: "컴포넌트 개발", vn: "Phát triển component" },
  { kr: "콘텐츠 작성·이관", vn: "Nhập · chuyển nội dung" },
  { kr: "디버깅", vn: "Debug" },
  { kr: "번역", vn: "Dịch" },
  { kr: "문서화", vn: "Tài liệu" },
  { kr: "기타", vn: "Khác" },
];
export const AI_AREA_VALUES = AI_AREAS.map((a) => `${a.kr} / ${a.vn}`);

export const TEAM_TEXT_GROUPS = [
  { prefix: "next_plan", kr: "다음 주 계획", vn: "Kế hoạch tuần sau" },
  { prefix: "ai_summary", kr: "AI 활용 요약", vn: "Tóm tắt sử dụng AI" },
  { prefix: "leader_comment", kr: "팀장 코멘트", vn: "Nhận xét trưởng nhóm" },
  { prefix: "resource_comment", kr: "리소스 코멘트", vn: "Nhận xét nguồn lực" },
] as const;
export type TeamTextPrefix = (typeof TEAM_TEXT_GROUPS)[number]["prefix"];

export interface Member {
  member_id: string;
  name_kr: string;
  name_vn: string;
  role_kr: string;
  role_vn: string;
  available_md: number;
  leave_day: string; // "T2,T5"
  leave_note: string;
  leave_plan: string;
  leave_plan_note: string;
  active: boolean;
  sort_order: number;
}

export interface Task {
  row_id: string;
  member_id: string;
  task_no: number;
  client: string;
  task_name: string;
  start: string;
  end: string;
  period: string;
  qty: number;
  md: number;
  ai_effect_md: number;
  status: string;
  tools: string; // "AEM, Claude"
  ai_area: string; // "디버깅 / Debug, 번역 / Dịch"
  ai_uses: string;
  ai_used: boolean;
  highlight: boolean;
  comment: string;
  image_path: string;
  image_file_id: string;
  roadmap_id: string; // việc trong Lộ trình AI (src/lib/roadmap.ts), trống = không thuộc lộ trình
  work_type: string; // loại việc của mẫu đo (src/lib/measure.ts) hoặc "Không đo", trống = việc cũ chưa chọn
  ai_allowed: string; // dự án cho phép AI: "Có" | "Không"
  rework: number; // số lần sửa lại
  updated_at: string;
  updated_by: string;
}

export interface AiUsage {
  row_id: string;
  task_row_id: string;
  member_id: string;
  task_no: number;
  area: string;
  ai_tool: string;
  usage: string;
  effect: string;
  updated_at: string;
}

export interface TeamTextRow {
  key: string;
  kr: string;
  vn: string;
}

export interface WeekConfig {
  team_name_kr: string;
  team_name_vn: string;
  writer: string;
  write_date: string; // YYYY-MM-DD
  week_start: string; // M/D
  week_end: string;
  week_label_kr: string;
  week_label_vn: string;
  period: string;
  standard_md: number;
  image_folder_id: string; // chỉ có trong file backup
}

export interface Lists {
  status: string[];
  ai_area: string[];
  client: string[];
  day: string[];
  aem_tools: string[];
  ai_tools: string[];
}

export interface DriveImage {
  id: string;
  name: string;
  mimeType: string;
}

export interface WeekData {
  fileId: string;
  readOnly: boolean;
  config: WeekConfig;
  members: Member[];
  tasks: Task[];
  aiUsages: AiUsage[];
  teamText: TeamTextRow[];
  lists: Lists;
  images: DriveImage[];
  imageFolderId: string;
}

export interface SessionUser {
  user_id: string;
  full_name: string;
  email: string;
  role: Role;
  member_id: string;
}

export interface UserRecord {
  user_id: string;
  full_name: string;
  email: string;
  phone: string;
  password_hash: string;
  role: Role;
  member_id: string;
  must_change_password: boolean;
  active: boolean;
  failed_attempts: number;
  locked_until: string;
  session_version: number;
  created_at: string;
  updated_at: string;
  last_login_at: string;
}

export type PublicUser = Omit<UserRecord, "password_hash" | "failed_attempts" | "session_version" | "must_change_password" | "locked_until">;

export interface BackupWeek {
  fileId: string;
  name: string;
  weekStart: string;
  createdTime: string;
}
