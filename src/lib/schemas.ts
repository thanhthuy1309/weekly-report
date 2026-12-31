import { z } from "zod";
import { linkedItem, normalizeLink } from "./roadmap";
import { WORK_TYPE_VALUES, YES_NO, isWorkType } from "./measure";
import { LIBRARY_KINDS, splitTags } from "./library";
import { DAY_CODES } from "./types";

const day = z.enum(DAY_CODES);
const text = (max = 2000) => z.string().max(max).transform((s) => s.trim());
const nonNeg = z.number().finite().min(0).max(1000);

export const taskSchema = z
  .object({
    member_id: z.string().min(1).max(20),
    client: text(100),
    task_name: text(300).pipe(z.string().min(1, "Tên công việc bắt buộc")),
    start: day,
    end: day,
    qty: nonNeg,
    md: nonNeg,
    ai_effect_md: nonNeg,
    status: z.enum(["DONE", "IN PROGRESS", "WAITING F/B", "MODIFYING", "HOLDING"]),
    tools: text(500),
    ai_area: text(500),
    ai_uses: text(2000),
    highlight: z.boolean(),
    // không gửi (trang cũ đang mở lúc deploy) thì giữ nguyên liên kết đã có
    roadmap_id: z
      .string()
      .max(60)
      .transform(normalizeLink)
      .refine((v) => !v || !!linkedItem(v), "Việc lộ trình không tồn tại")
      .optional(),
    // số đo giá trị cơ sở: cũng để trang cũ không gửi thì giữ nguyên
    work_type: z.enum(WORK_TYPE_VALUES, "Chọn loại việc").optional(),
    ai_allowed: z.enum(["", ...YES_NO]).optional(),
    rework: z.number().int().min(0).max(1000).optional(),
    comment: text(2000),
  })
  .refine((t) => DAY_CODES.indexOf(t.end) >= DAY_CODES.indexOf(t.start), { message: "Ngày kết thúc không được trước ngày bắt đầu", path: ["end"] })
  .refine((t) => !t.work_type || !isWorkType(t.work_type) || !!t.ai_allowed, { message: "Chọn dự án có cho phép AI hay không", path: ["ai_allowed"] });

export const memberSchema = z.object({
  name_kr: text(100).pipe(z.string().min(1, "Tên KR bắt buộc")),
  name_vn: text(100).pipe(z.string().min(1, "Tên VN bắt buộc")),
  role_kr: text(100),
  role_vn: text(100),
  leave_day: text(50),
  leave_plan: text(50),
  leave_plan_note: text(500),
  active: z.boolean(),
  sort_order: z.number().int().min(0).max(1000),
});

export const configSchema = z.object({
  team_name_kr: text(200),
  team_name_vn: text(200),
  writer: text(100),
  write_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày dạng YYYY-MM-DD"),
  standard_md: z.number().min(0).max(7),
});

export const teamTextSchema = z.object({
  rows: z
    .array(
      z.object({
        key: z.string().regex(/^(next_plan|ai_summary|leader_comment|resource_comment)(_\d+)?$/, "Key không hợp lệ"),
        kr: text(1000),
        vn: text(1000),
      }),
    )
    .max(100),
});

export const librarySchema = z.object({
  name: text(150).pipe(z.string().min(1, "Tên bắt buộc")),
  kind: z.enum(LIBRARY_KINDS),
  description: text(1000),
  tags: text(200).transform((v) => splitTags(v).join(", ")),
});
export const libraryFileId = z.string().regex(/^[\w-]{10,100}$/, "fileId không hợp lệ");

export const listsSchema = z.object({
  client: z.array(text(100)).max(200),
  aem_tools: z.array(text(100)).max(200),
  ai_tools: z.array(text(100)).max(200),
});
