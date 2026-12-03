"use client";
import { useCallback, useEffect, useState } from "react";
import { LogOut, Pencil, Plus, UserCheck, UserX } from "lucide-react";
import { ROLE_VN, api, errMsg, useApp } from "@/lib/client";
import type { PublicUser, Role } from "@/lib/types";
import { Badge, Button, Card, Drawer, ErrorBox, Field, Input, PageHeader, Select, Spinner } from "@/components/ui";
import { useToast } from "@/components/toast";

interface Form {
  full_name: string;
  email: string;
  phone: string;
  role: Role;
  member_id: string;
}
const EMPTY: Form = { full_name: "", email: "", phone: "", role: "member", member_id: "" };

export default function UsersPage() {
  const { me, week } = useApp();
  const toast = useToast();
  const [users, setUsers] = useState<PublicUser[] | null>(null);
  const [err, setErr] = useState("");
  const [editing, setEditing] = useState<PublicUser | "new" | null>(null);
  const [f, setF] = useState<Form>(EMPTY);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setErr("");
    api<{ users: PublicUser[] }>("/api/users")
      .then((r) => setUsers(r.users))
      .catch((e) => setErr(errMsg(e)));
  }, []);
  useEffect(load, [load]);

  const open = (u: PublicUser | "new") => {
    setEditing(u);
    setF(u === "new" ? EMPTY : { full_name: u.full_name, email: u.email, phone: u.phone, role: u.role, member_id: u.member_id });
  };
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));

  const act = async (u: PublicUser, body: object, msg: string) => {
    try {
      await api(`/api/users/${u.user_id}`, { method: "PUT", body });
      toast("success", msg);
      load();
    } catch (e) {
      toast("error", errMsg(e));
    }
  };

  const save = async () => {
    setBusy(true);
    try {
      if (editing === "new") {
        await api("/api/users", { body: f });
        toast("success", `Đã tạo tài khoản. ${f.full_name} đăng nhập bằng Google với ${f.email}.`);
      } else if (editing) {
        await api(`/api/users/${editing.user_id}`, { method: "PUT", body: { action: "update", user: f } });
        toast("success", "Đã lưu tài khoản");
      }
      setEditing(null);
      load();
    } catch (e) {
      toast("error", errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Tài khoản"
        subtitle="Chỉ Admin tạo tài khoản. Người dùng đăng nhập bằng Google với đúng email đã khai báo."
        actions={
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => open("new")}>
            Tạo tài khoản
          </Button>
        }
      />
      {err ? (
        <ErrorBox error={err} onRetry={load} />
      ) : !users ? (
        <Spinner />
      ) : (
        <Card padded={false}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead>
                <tr className="border-b border-line bg-surface text-left text-xs text-muted">
                  <th className="px-5 py-2.5 font-medium">Họ tên</th>
                  <th className="px-3 py-2.5 font-medium">Email Google</th>
                  <th className="px-3 py-2.5 font-medium">Vai trò</th>
                  <th className="px-3 py-2.5 font-medium">Thành viên</th>
                  <th className="px-3 py-2.5 font-medium">Trạng thái</th>
                  <th className="px-3 py-2.5 font-medium">Đăng nhập gần nhất</th>
                  <th className="px-5 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.user_id} className="border-b border-line last:border-0">
                    <td className="px-5 py-3 font-medium">
                      {u.full_name} {u.user_id === me.user_id && <Badge tone="brand">Bạn</Badge>}
                    </td>
                    <td className="px-3 py-3 text-xs">
                      <p>{u.email || <span className="text-red-700">Chưa có email: không đăng nhập được</span>}</p>
                      {u.phone && <p className="text-muted tabular">{u.phone}</p>}
                    </td>
                    <td className="px-3 py-3">{ROLE_VN[u.role]}</td>
                    <td className="px-3 py-3 text-xs">{u.member_id ? `${u.member_id} · ${week?.members.find((m) => m.member_id === u.member_id)?.name_vn ?? "?"}` : "—"}</td>
                    <td className="px-3 py-3">{u.active ? <Badge tone="good">Hoạt động</Badge> : <Badge tone="bad">Đã khóa</Badge>}</td>
                    <td className="px-3 py-3 text-xs text-muted tabular">{u.last_login_at ? u.last_login_at.replace("T", " ").slice(0, 16) : "Chưa đăng nhập"}</td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="ghost" icon={<Pencil className="size-3.5" />} onClick={() => open(u)} title="Sửa" aria-label="Sửa" />
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={<LogOut className="size-3.5" />}
                          onClick={() => act(u, { action: "logout_all" }, `Đã đăng xuất ${u.full_name} khỏi mọi thiết bị`)}
                          title="Đăng xuất khỏi mọi thiết bị"
                          aria-label="Đăng xuất khỏi mọi thiết bị"
                        />
                        {u.user_id !== me.user_id && (
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={u.active ? <UserX className="size-3.5" /> : <UserCheck className="size-3.5" />}
                            onClick={() => act(u, { action: "set_active", active: !u.active }, u.active ? "Đã khóa tài khoản" : "Đã kích hoạt tài khoản")}
                            title={u.active ? "Khóa tài khoản" : "Kích hoạt"}
                            aria-label={u.active ? "Khóa tài khoản" : "Kích hoạt"}
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Drawer
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "Tạo tài khoản" : "Sửa tài khoản"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(null)}>
              Hủy
            </Button>
            <Button variant="primary" loading={busy} onClick={save}>
              Lưu
            </Button>
          </>
        }
      >
        <div className="grid gap-4">
          <Field label="Họ tên" required>
            <Input value={f.full_name} onChange={(e) => set("full_name", e.target.value)} />
          </Field>
          <Field label="Email Google" required hint="Người dùng bấm 'Đăng nhập bằng Google' với đúng email này. Đổi email sẽ đăng xuất phiên cũ.">
            <Input type="email" value={f.email} onChange={(e) => set("email", e.target.value)} placeholder="ten@gmail.com" />
          </Field>
          <Field label="Số điện thoại" hint="Chỉ để liên hệ, không dùng đăng nhập">
            <Input type="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Vai trò">
              <Select value={f.role} onChange={(e) => set("role", e.target.value as Role)}>
                <option value="member">Member: nhập việc của mình</option>
                <option value="leader">Leader: sửa toàn team, xuất báo cáo</option>
                <option value="admin">Admin: thêm quản lý tài khoản, danh mục</option>
              </Select>
            </Field>
            <Field label="Gắn với thành viên" hint="Member bắt buộc gắn để nhập việc">
              <Select value={f.member_id} onChange={(e) => set("member_id", e.target.value)}>
                <option value="">— Không gắn —</option>
                {week?.members.map((m) => (
                  <option key={m.member_id} value={m.member_id}>
                    {m.member_id} · {m.name_vn}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </div>
      </Drawer>
    </>
  );
}
