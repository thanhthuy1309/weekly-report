import "server-only";
import { z } from "zod";
import { loadWeek, readUsers } from "./repo";
import { normalizePhone } from "./calc";
import { HttpError } from "./errors";
import type { PublicUser, UserRecord } from "./types";

export function toPublic(u: UserRecord): PublicUser {
  // bỏ các cột mật khẩu cũ (không còn dùng) khỏi dữ liệu gửi xuống trình duyệt
  const { password_hash, failed_attempts, session_version, must_change_password, locked_until, ...rest } = u;
  void [password_hash, failed_attempts, session_version, must_change_password, locked_until];
  return rest;
}

export const userInput = z.object({
  full_name: z.string().trim().min(1, "Họ tên bắt buộc").max(100),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(200)
    .refine((v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Cần email Google hợp lệ để đăng nhập"),
  phone: z
    .string()
    .trim()
    .max(30)
    .transform((v) => normalizePhone(v))
    .refine((v) => !v || /^\+\d{8,15}$/.test(v), "Số điện thoại không hợp lệ"),
  role: z.enum(["admin", "leader", "member"]),
  member_id: z.string().trim().max(20),
});

export async function checkUnique(email: string, phone: string, exceptId?: string) {
  const { users } = await readUsers(true);
  for (const u of users) {
    if (u.user_id === exceptId) continue;
    if (email && u.email === email) throw new HttpError(409, "Email đã được dùng cho tài khoản khác");
    if (phone && u.phone === phone) throw new HttpError(409, "Số điện thoại đã được dùng cho tài khoản khác");
  }
}

export async function checkMember(memberId: string) {
  if (!memberId) return;
  const week = await loadWeek();
  if (!week.members.some((m) => m.member_id === memberId)) throw new HttpError(400, `Không có thành viên ${memberId}`);
}
