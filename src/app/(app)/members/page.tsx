"use client";
import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { api, errMsg, isManager, useApp } from "@/lib/client";
import { availableMd, leaveNoteText, parseLeaveDays } from "@/lib/calc";
import { DAY_CODES, type Member } from "@/lib/types";
import { Badge, Button, Card, Drawer, Field, Input, MultiChips, PageHeader, Spinner, Textarea } from "@/components/ui";
import { TranslateButton } from "@/components/TranslateButton";
import { useToast } from "@/components/toast";

type Form = Omit<Member, "member_id" | "available_md" | "leave_note">;
const empty = (order: number): Form => ({ name_kr: "", name_vn: "", role_kr: "", role_vn: "", leave_day: "", leave_plan: "", leave_plan_note: "", active: true, sort_order: order });

export default function MembersPage() {
  const { week, me, reload } = useApp();
  const toast = useToast();
  const [editing, setEditing] = useState<Member | "new" | null>(null);
  const [f, setF] = useState<Form>(empty(1));
  const [busy, setBusy] = useState(false);
  if (!week) return <Spinner />;
  const mgr = isManager(me);
  const std = week.config.standard_md || 5;
  const list = [...week.members].sort((a, b) => Number(b.active) - Number(a.active) || a.sort_order - b.sort_order);

  const open = (m: Member | "new") => {
    setEditing(m);
    setF(m === "new" ? empty(week.members.length + 1) : { ...m });
  };
  const self = editing !== "new" && editing && !mgr;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const dayStr = (v: string) => parseLeaveDays(v).join(",");

  const save = async () => {
    setBusy(true);
    try {
      let r: { warning?: string } = {};
      if (editing === "new") r = await api<{ warning?: string }>("/api/members", { body: f });
      else if (editing) {
        const body = mgr ? f : { leave_day: f.leave_day, leave_plan: f.leave_plan, leave_plan_note: f.leave_plan_note };
        r = await api<{ warning?: string }>(`/api/members/${editing.member_id}`, { method: "PUT", body });
      }
      toast("success", "Đã lưu thành viên");
      if (r.warning) toast("warning", r.warning);
      setEditing(null);
      await reload();
    } catch (e) {
      toast("error", errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const avail = availableMd(f.leave_day, std);

  return (
    <>
      <PageHeader
        title="Thành viên"
        subtitle={`MD khả dụng = ${std} − số ngày nghỉ trong tuần`}
        actions={
          mgr && (
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => open("new")}>
              Thêm thành viên
            </Button>
          )
        }
      />
      <Card padded={false}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="border-b border-line bg-surface text-left text-xs text-muted">
                <th className="px-5 py-2.5 font-medium">ID</th>
                <th className="px-3 py-2.5 font-medium">Họ tên (VN / KR)</th>
                <th className="px-3 py-2.5 font-medium">Vai trò</th>
                <th className="px-3 py-2.5 font-medium">Nghỉ tuần này</th>
                <th className="px-3 py-2.5 text-right font-medium">MD khả dụng</th>
                <th className="px-3 py-2.5 font-medium">Kế hoạch nghỉ tuần sau</th>
                <th className="px-5 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {list.map((m) => {
                const canEditRow = mgr || m.member_id === me.member_id;
                return (
                  <tr key={m.member_id} className="border-b border-line last:border-0">
                    <td className="px-5 py-3 text-muted tabular">{m.member_id}</td>
                    <td className="px-3 py-3">
                      <p className="font-medium text-ink">
                        {m.name_vn} {!m.active && <Badge>Ẩn</Badge>}
                      </p>
                      <p className="text-xs text-muted">{m.name_kr}</p>
                    </td>
                    <td className="px-3 py-3">
                      <p>{m.role_vn}</p>
                      <p className="text-xs text-muted">{m.role_kr}</p>
                    </td>
                    <td className="px-3 py-3">{m.leave_day ? <Badge tone="warn">{m.leave_day}</Badge> : <span className="text-muted">—</span>}</td>
                    <td className="px-3 py-3 text-right tabular">{m.available_md.toFixed(1)}</td>
                    <td className="px-3 py-3 text-xs">
                      {m.leave_plan && <Badge tone="neutral">{m.leave_plan}</Badge>} <span className="text-muted">{m.leave_plan_note}</span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      {canEditRow && (
                        <Button size="sm" variant="ghost" icon={<Pencil className="size-3.5" />} onClick={() => open(m)}>
                          {mgr ? "Sửa" : "Sửa ngày nghỉ"}
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Drawer
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "Thêm thành viên" : `Sửa ${editing ? editing.name_vn : ""}`}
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
        <div className="space-y-4">
          <fieldset disabled={!!self} className="grid gap-4 sm:grid-cols-2">
            <Field label="Họ tên tiếng Việt" required>
              <Input value={f.name_vn} onChange={(e) => set("name_vn", e.target.value)} />
            </Field>
            <Field label="Tên tiếng Hàn" required hint="VD: 튀_Thuy">
              <Input value={f.name_kr} onChange={(e) => set("name_kr", e.target.value)} />
            </Field>
            <Field label="Vai trò (VN)">
              <Input value={f.role_vn} onChange={(e) => set("role_vn", e.target.value)} />
            </Field>
            <Field label="Vai trò (KR)">
              <div className="flex gap-2">
                <Input value={f.role_kr} onChange={(e) => set("role_kr", e.target.value)} />
                {!self && <TranslateButton label="Dịch" text={f.role_vn} onDone={(kr) => set("role_kr", kr)} />}
              </div>
            </Field>
            <Field label="Thứ tự hiển thị">
              <Input type="number" min={0} value={f.sort_order} onChange={(e) => set("sort_order", Number(e.target.value))} />
            </Field>
            <label className="flex items-center gap-2 self-end pb-2 text-sm">
              <input type="checkbox" checked={f.active} onChange={(e) => set("active", e.target.checked)} className="size-4 accent-brand-500" />
              Đang hoạt động (hiện trong báo cáo)
            </label>
          </fieldset>
          <div className="rounded-lg border border-line p-4">
            <Field label="Ngày nghỉ tuần này" hint={leaveNoteText(f.leave_day, avail) || `Không nghỉ → khả dụng ${avail.toFixed(1)} MD`}>
              <MultiChips options={[...DAY_CODES]} value={f.leave_day} onChange={(v) => set("leave_day", dayStr(v))} />
            </Field>
          </div>
          <div className="space-y-3 rounded-lg border border-line p-4">
            <Field label="Kế hoạch nghỉ tuần sau" hint="Khi tạo tuần mới, ngày này tự chuyển thành ngày nghỉ của tuần đó">
              <MultiChips options={[...DAY_CODES]} value={f.leave_plan} onChange={(v) => set("leave_plan", dayStr(v))} />
            </Field>
            <Field label="Ghi chú kế hoạch nghỉ" hint="Dùng cho nút 'Gợi ý kế hoạch nghỉ' ở Team Text">
              <Textarea rows={2} value={f.leave_plan_note} onChange={(e) => set("leave_plan_note", e.target.value)} />
            </Field>
          </div>
        </div>
      </Drawer>
    </>
  );
}
