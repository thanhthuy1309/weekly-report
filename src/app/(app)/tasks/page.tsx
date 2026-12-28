"use client";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, Search } from "lucide-react";
import { api, canEdit, errMsg, useApp } from "@/lib/client";
import { activeMembers } from "@/lib/calc";
import { QUARTERS, QUARTER_NAME, quarterOf, roadmapItem } from "@/lib/roadmap";
import { STATUSES } from "@/lib/types";
import { TaskTable } from "@/components/TaskTable";
import { TaskDrawer } from "@/components/TaskDrawer";
import { Button, Input, PageHeader, STATUS_VN, Select, Spinner } from "@/components/ui";
import { useToast } from "@/components/toast";

const phaseOf = (roadmapId: string) => {
  const item = roadmapItem(roadmapId);
  return item ? String(quarterOf(item.due)) : "none";
};

function TasksInner() {
  const { week, me, reload } = useApp();
  const toast = useToast();
  const sp = useSearchParams();
  const router = useRouter();
  const [member, setMember] = useState<string>(me.role === "member" && me.member_id ? me.member_id : "");
  const [status, setStatus] = useState("");
  const [phase, setPhase] = useState(""); // "1".."4" | "none"
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [busyMember, setBusyMember] = useState("");

  useEffect(() => {
    if (sp.get("new")) {
      setCreating(true);
      router.replace("/tasks");
    }
  }, [sp, router]);

  const filtered = useMemo(() => {
    if (!week) return [];
    const s = q.trim().toLowerCase();
    return week.tasks.filter(
      (t) =>
        (!member || t.member_id === member) &&
        (!status || t.status === status) &&
        (!phase || phase === phaseOf(t.roadmap_id)) &&
        (!s || `${t.task_name} ${t.client} ${t.tools} ${t.comment}`.toLowerCase().includes(s)),
    );
  }, [week, member, status, phase, q]);

  if (!week) return <Spinner />;
  const members = activeMembers(week.members);
  const openTask = openId ? (week.tasks.find((t) => t.row_id === openId) ?? null) : null;
  const canAdd = me.role !== "member" || !!me.member_id;

  const move = async (memberId: string, rowId: string, dir: -1 | 1) => {
    const ids = week.tasks
      .filter((t) => t.member_id === memberId)
      .sort((a, b) => a.task_no - b.task_no)
      .map((t) => t.row_id);
    const i = ids.indexOf(rowId);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    setBusyMember(memberId);
    try {
      await api("/api/tasks/reorder", { body: { member_id: memberId, ids } });
      await reload();
    } catch (e) {
      toast("error", errMsg(e));
    } finally {
      setBusyMember("");
    }
  };

  return (
    <>
      <PageHeader
        title="Công việc"
        subtitle={`${week.config.week_label_vn} · ${week.tasks.length} công việc`}
        actions={
          canAdd && (
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
              Thêm công việc
            </Button>
          )
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:gap-3">
        <Select value={member} onChange={(e) => setMember(e.target.value)} className="min-w-0 sm:w-auto sm:min-w-48" aria-label="Lọc theo thành viên">
          <option value="">Tất cả thành viên</option>
          {members.map((m) => (
            <option key={m.member_id} value={m.member_id}>
              {m.name_vn}
            </option>
          ))}
        </Select>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="min-w-0 sm:w-auto sm:min-w-44" aria-label="Lọc theo trạng thái">
          <option value="">Mọi trạng thái</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_VN[s]}
            </option>
          ))}
        </Select>
        <Select value={phase} onChange={(e) => setPhase(e.target.value)} className="col-span-2 min-w-0 sm:w-auto sm:min-w-44" aria-label="Lọc theo giai đoạn lộ trình">
          <option value="">Mọi giai đoạn</option>
          {QUARTERS.map((n) => (
            <option key={n} value={n}>
              {QUARTER_NAME[n]}
            </option>
          ))}
          <option value="none">Không thuộc lộ trình</option>
        </Select>
        <div className="relative col-span-2 sm:min-w-56 sm:flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm công việc, khách hàng, công cụ…" className="pl-9" />
        </div>
      </div>
      <TaskTable
        week={week}
        tasks={filtered}
        onOpen={(t) => setOpenId(t.row_id)}
        onMove={move}
        canEditMember={(id) => canEdit(me, id)}
        busyMember={busyMember}
      />
      <TaskDrawer
        open={creating || !!openTask}
        task={creating ? null : openTask}
        week={week}
        onClose={() => {
          setCreating(false);
          setOpenId(null);
        }}
        onSaved={async (rowId) => {
          await reload();
          if (rowId) {
            setCreating(false);
            setOpenId(rowId);
          }
        }}
      />
    </>
  );
}

export default function TasksPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <TasksInner />
    </Suspense>
  );
}
