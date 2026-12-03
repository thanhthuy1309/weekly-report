import { z } from "zod";
import { body, route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { readUsers, updateUser } from "@/lib/repo";
import { HttpError } from "@/lib/errors";
import { checkMember, checkUnique, userInput } from "@/lib/users";

type Ctx = { params: Promise<{ id: string }> };

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("update"), user: userInput }),
  z.object({ action: z.literal("set_active"), active: z.boolean() }),
  z.object({ action: z.literal("logout_all") }),
]);

export const PUT = route<Ctx>(async (req, { params }) => {
  const me = await requireUser({ roles: ["admin"] });
  const { id } = await params;
  const b = await body(req, actionSchema);
  const { users } = await readUsers(true);
  const u = users.find((x) => x.user_id === id);
  if (!u) throw new HttpError(404, "Không tìm thấy tài khoản");
  const otherActiveAdmins = users.filter((x) => x.role === "admin" && x.active && x.user_id !== id).length;

  switch (b.action) {
    case "update": {
      if (u.role === "admin" && b.user.role !== "admin" && otherActiveAdmins === 0)
        throw new HttpError(400, "Phải luôn còn ít nhất một Admin đang hoạt động");
      await checkUnique(b.user.email, b.user.phone, id);
      await checkMember(b.user.member_id);
      // đổi email hoặc vai trò thì đăng xuất các phiên cũ
      const bump = b.user.role !== u.role || b.user.email !== u.email;
      await updateUser(id, { ...b.user, ...(bump ? { session_version: u.session_version + 1 } : {}) });
      break;
    }
    case "set_active": {
      if (!b.active && u.role === "admin" && otherActiveAdmins === 0) throw new HttpError(400, "Không thể khóa Admin cuối cùng");
      if (!b.active && id === me.user_id) throw new HttpError(400, "Không thể tự khóa tài khoản của mình");
      await updateUser(id, { active: b.active, session_version: u.session_version + 1 });
      break;
    }
    case "logout_all":
      await updateUser(id, { session_version: u.session_version + 1 });
      break;
  }
  return { ok: true };
});
