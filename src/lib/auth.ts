import "server-only";
import { cookies } from "next/headers";
import { readUsers } from "./repo";
import { HttpError } from "./errors";
import { SESSION_COOKIE, verifySession } from "./session";
import type { Role, SessionUser, Task } from "./types";

/** Người dùng hiện tại, kiểm tra lại với sheet Users (khóa tài khoản / đổi vai trò làm mất hiệu lực phiên). */
export async function currentUser(): Promise<SessionUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const c = await verifySession(token);
  if (!c) return null;
  const { users } = await readUsers();
  const u = users.find((x) => x.user_id === c.sub);
  if (!u || !u.active || u.session_version !== c.sv) return null;
  return { user_id: u.user_id, full_name: u.full_name, email: u.email, role: u.role, member_id: u.member_id };
}

export async function requireUser(opts: { roles?: Role[] } = {}): Promise<SessionUser> {
  const u = await currentUser();
  if (!u) throw new HttpError(401, "Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại");
  if (opts.roles && !opts.roles.includes(u.role)) throw new HttpError(403, "Bạn không có quyền thực hiện thao tác này");
  return u;
}

export const isManager = (u: SessionUser) => u.role === "admin" || u.role === "leader";

export function canEditTask(u: SessionUser, t: Pick<Task, "member_id">) {
  return isManager(u) || (!!u.member_id && u.member_id === t.member_id);
}
