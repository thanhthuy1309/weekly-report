import { randomUUID } from "crypto";
import { route, body } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { addUser, readUsers } from "@/lib/repo";
import { checkMember, checkUnique, toPublic, userInput } from "@/lib/users";

export const GET = route(async () => {
  await requireUser({ roles: ["admin"] });
  const { users } = await readUsers(true);
  return { users: users.map(toPublic) };
});

/** Tạo tài khoản: người dùng đăng nhập bằng Google với đúng email này. */
export const POST = route(async (req) => {
  await requireUser({ roles: ["admin"] });
  const b = await body(req, userInput);
  await checkUnique(b.email, b.phone);
  await checkMember(b.member_id);
  await addUser({
    user_id: randomUUID(),
    full_name: b.full_name,
    email: b.email,
    phone: b.phone,
    password_hash: "",
    role: b.role,
    member_id: b.member_id,
    must_change_password: false,
    active: true,
    failed_attempts: 0,
    locked_until: "",
    session_version: 1,
  });
  return { ok: true };
});
