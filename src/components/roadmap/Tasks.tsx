"use client";
import { useState } from "react";
import { Loader2, MessageSquarePlus, Pencil, Plus, Trash2 } from "lucide-react";
import {
  OWNERS,
  PEOPLE,
  QUARTERS,
  QUARTER_NAME,
  ROADMAP_ITEMS,
  ROADMAP_STATUSES,
  ROADMAP_STATUS_VN,
  SUB_TITLE_MAX,
  daysBetween,
  formatDue,
  itemsOf,
  ownerName,
  personStatus,
  quarterOf,
  statusOf,
  subsOf,
  urgency,
  type Owner,
  type PersonKey,
  type Quarter,
  type RoadmapData,
  type RoadmapEntry,
  type RoadmapItem,
  type RoadmapStatus,
  type SubItem,
} from "@/lib/roadmap";
import { Badge, Button, Empty, Input, Modal, Select, Textarea, cx } from "@/components/ui";

export type RoadmapPatch = { status?: RoadmapStatus; note?: string };
type SubInput = { title: string; owner: Owner };
/** Mỗi thao tác trả true khi lưu được. */
export interface RoadmapActions {
  save: (id: string, patch: RoadmapPatch) => Promise<boolean>;
  addSub: (itemId: string, input: SubInput) => Promise<boolean>;
  saveSub: (sub: SubItem, patch: Partial<SubInput> & { status?: RoadmapStatus }) => Promise<boolean>;
  deleteSub: (id: string) => Promise<boolean>;
}

const STATUS_ON: Record<RoadmapStatus, string> = { TODO: "bg-navy-500 text-white", DOING: "bg-st-progress text-white", DONE: "bg-st-done text-white" };

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cx("rounded-full border px-3 py-1.5 text-xs transition-colors", on ? "border-navy-800 bg-navy-800 text-white" : "border-line bg-white text-ink hover:bg-navy-50")}
    >
      {children}
    </button>
  );
}

function DueBadge({ item, status, today }: { item: RoadmapItem; status: RoadmapStatus; today: string }) {
  const u = urgency(item, status, today);
  const n = daysBetween(today, item.due);
  if (u === "late") return <Badge tone="bad">Quá hạn {-n} ngày</Badge>;
  if (u === "soon") return <Badge tone="warn">{n === 0 ? "Hạn hôm nay" : `Còn ${n} ngày`}</Badge>;
  if (item.cert && u !== "done") return <Badge>Chứng nhận</Badge>;
  return null;
}

/** Ghi chú của một việc: xem, sửa, và ai cập nhật gần nhất. */
function TaskNote({ item, entry, busy, save }: { item: RoadmapItem; entry?: RoadmapEntry; busy: boolean; save: (patch: RoadmapPatch) => Promise<boolean> }) {
  const note = entry?.note ?? "";
  const [draft, setDraft] = useState<string | null>(null); // null: không mở ô ghi chú
  const [base, setBase] = useState(""); // ghi chú lúc bắt đầu sửa

  return draft === null ? (
    <div className="mt-1.5 flex flex-wrap items-start gap-x-3 gap-y-1 text-xs">
      {note && <p className="min-w-0 max-w-full rounded bg-surface px-2 py-1 break-words whitespace-pre-wrap text-ink">{note}</p>}
      <button
        type="button"
        disabled={busy}
        aria-label={`${note ? "Sửa ghi chú" : "Thêm ghi chú"}: ${item.title}`}
        onClick={() => {
          setBase(note);
          setDraft(note);
        }}
        className="inline-flex items-center gap-1 py-1 font-medium text-navy-500 hover:text-navy-800"
      >
        {note ? <Pencil className="size-3.5" /> : <MessageSquarePlus className="size-3.5" />}
        {note ? "Sửa ghi chú" : "Thêm ghi chú"}
      </button>
      {entry?.updated_at && (
        <span className="py-1 text-muted">
          Cập nhật bởi {entry.updated_by_name || "một thành viên"} · {new Date(entry.updated_at).toLocaleDateString("vi-VN")}
        </span>
      )}
    </div>
  ) : (
    <div className="mt-2">
      {note !== base && (
        <p className="mb-2 rounded border border-amber-200 bg-amber-50 px-2 py-1 text-xs whitespace-pre-wrap text-amber-800">
          Ghi chú vừa được người khác đổi thành: {note || "(trống)"}. Bấm Lưu sẽ thay bằng nội dung bên dưới.
        </p>
      )}
      <Textarea autoFocus value={draft} maxLength={1000} onChange={(e) => setDraft(e.target.value)} aria-label={`Ghi chú: ${item.title}`} placeholder="Đã làm tới đâu, đang vướng gì…" />
      <div className="mt-2 flex justify-end gap-2">
        <Button size="sm" disabled={busy} onClick={() => setDraft(null)}>
          Hủy
        </Button>
        <Button size="sm" variant="primary" loading={busy} disabled={draft.trim() === note} onClick={async () => (await save({ note: draft })) && setDraft(null)}>
          Lưu ghi chú
        </Button>
      </div>
    </div>
  );
}

function OwnerTag({ owner }: { owner: Owner }) {
  return (
    <span className="inline-flex items-center gap-1.5 font-medium text-ink">
      <span className="size-2 shrink-0 rounded-full" style={{ background: PEOPLE.find((p) => p.key === owner)?.color ?? "var(--color-muted)" }} />
      {ownerName(owner)}
    </span>
  );
}

function SubForm({ initial, submitLabel, onSubmit, onClose }: { initial: SubInput; submitLabel: string; onSubmit: (v: SubInput) => Promise<boolean>; onClose: () => void }) {
  const [title, setTitle] = useState(initial.title);
  const [owner, setOwner] = useState(initial.owner);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="flex flex-wrap items-center gap-2 px-4 py-2.5 sm:px-5"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || !title.trim()) return;
        setBusy(true);
        const ok = await onSubmit({ title: title.trim(), owner });
        setBusy(false);
        if (ok) setTitle("");
      }}
    >
      <div className="w-full sm:w-auto sm:min-w-0 sm:flex-1">
        <Input autoFocus value={title} readOnly={busy} maxLength={SUB_TITLE_MAX} onChange={(e) => setTitle(e.target.value)} aria-label="Nội dung mục con" placeholder="Nội dung mục con" />
      </div>
      <div className="w-32">
        <Select value={owner} disabled={busy} onChange={(e) => setOwner(e.target.value as Owner)} aria-label="Người làm">
          {OWNERS.map((o) => (
            <option key={o} value={o}>
              {ownerName(o)}
            </option>
          ))}
        </Select>
      </div>
      <Button type="submit" variant="primary" loading={busy} disabled={!title.trim()}>
        {submitLabel}
      </Button>
      <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>
        Đóng
      </Button>
    </form>
  );
}

const ICON_BTN = "inline-flex size-9 items-center justify-center rounded text-muted hover:bg-navy-100 hover:text-ink disabled:opacity-50 sm:size-8";

function SubRow({ sub, actions }: { sub: SubItem; actions: RoadmapActions }) {
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const wrap = async (p: Promise<boolean>) => {
    setBusy(true);
    const ok = await p;
    setBusy(false);
    return ok;
  };
  if (editing)
    return (
      <li>
        <SubForm
          initial={sub}
          submitLabel="Lưu"
          onClose={() => setEditing(false)}
          onSubmit={async (v) => {
            const ok = await actions.saveSub(sub, v);
            if (ok) setEditing(false);
            return ok;
          }}
        />
      </li>
    );
  return (
    <li className="flex items-center gap-1 pr-2 hover:bg-navy-50 sm:pr-3">
      <label className="flex min-h-11 min-w-0 flex-1 cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 py-2 pl-4 text-sm sm:pl-5">
        <input
          type="checkbox"
          checked={sub.status === "DONE"}
          disabled={busy}
          onChange={(e) => void wrap(actions.saveSub(sub, { status: e.target.checked ? "DONE" : "TODO" }))}
          className="size-4 shrink-0 accent-brand-500"
        />
        <span className="w-20 shrink-0">
          <OwnerTag owner={sub.owner} />
        </span>
        <span className={cx("min-w-0 flex-1 break-words", sub.status === "DONE" && "text-muted line-through")}>{sub.title}</span>
        {sub.status !== "TODO" && (
          <span className="w-full pl-7 text-xs text-muted sm:w-auto sm:pl-0">
            {ROADMAP_STATUS_VN[sub.status]} · {sub.updated_by_name || "một thành viên"} · {new Date(sub.updated_at).toLocaleDateString("vi-VN")}
          </span>
        )}
      </label>
      {busy && <Loader2 className="size-4 animate-spin text-muted" aria-label="Đang lưu" />}
      <button type="button" disabled={busy} aria-label={`Sửa mục con: ${sub.title}`} className={ICON_BTN} onClick={() => setEditing(true)}>
        <Pencil className="size-3.5" />
      </button>
      <button type="button" disabled={busy} aria-label={`Xóa mục con: ${sub.title}`} className={ICON_BTN} onClick={() => setConfirm(true)}>
        <Trash2 className="size-3.5" />
      </button>
      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Xóa mục con?"
        footer={
          <>
            <Button disabled={busy} onClick={() => setConfirm(false)}>
              Hủy
            </Button>
            <Button variant="danger" loading={busy} onClick={async () => !(await wrap(actions.deleteSub(sub.id))) && setConfirm(false)}>
              Xóa
            </Button>
          </>
        }
      >
        <p className="break-words">«{sub.title}» sẽ bị xóa khỏi lộ trình của cả nhóm.</p>
      </Modal>
    </li>
  );
}

/** Một việc trong lộ trình. Có mục con thì trạng thái tự tính, chưa có thì chọn bằng nút. */
function TaskRow({ item, data, today, actions }: { item: RoadmapItem; data: RoadmapData; today: string; actions: RoadmapActions }) {
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const status = statusOf(data, item.id);
  const subs = subsOf(data, item.id);
  const done = subs.filter((s) => s.status === "DONE").length;

  const save = async (patch: RoadmapPatch) => {
    setBusy(true);
    const ok = await actions.save(item.id, patch);
    setBusy(false);
    return ok;
  };

  return (
    <li>
      <div className="px-4 py-3 sm:px-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-4">
          <div className="min-w-0 flex-1">
            <p className={cx("text-sm", status === "DONE" ? "text-muted line-through" : "text-ink")}>{item.title}</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
              <OwnerTag owner={item.owner} />
              <span className="tabular">{formatDue(item.due)}</span>
              <DueBadge item={item} status={status} today={today} />
              <span>V9 {item.src}</span>
              {subs.length > 0 && (
                <span className="tabular">
                  {done} / {subs.length} mục xong
                </span>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {busy && <Loader2 className="size-4 animate-spin text-muted" aria-label="Đang lưu" />}
            {subs.length ? (
              <Badge tone={status === "DONE" ? "good" : status === "DOING" ? "brand" : "neutral"}>{ROADMAP_STATUS_VN[status]}</Badge>
            ) : (
              <div role="group" aria-label={`Trạng thái: ${item.title}`} className="inline-flex overflow-hidden rounded-md border border-line">
                {ROADMAP_STATUSES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={busy}
                    aria-pressed={status === s}
                    onClick={() => s !== status && void save({ status: s })}
                    className={cx(
                      "h-9 border-l border-line px-3 text-xs font-medium -outline-offset-2 first:border-l-0 disabled:cursor-wait sm:h-8",
                      status === s ? STATUS_ON[s] : "bg-white text-muted hover:bg-navy-50 hover:text-ink",
                    )}
                  >
                    {ROADMAP_STATUS_VN[s]}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        {subs.length > 0 && (
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-navy-100">
            <div className="h-full bg-brand-500" style={{ width: `${(done / subs.length) * 100}%` }} />
          </div>
        )}
        <TaskNote item={item} entry={data.progress[item.id]} busy={busy} save={save} />
        {!adding && (
          <button
            type="button"
            aria-label={`Thêm mục con: ${item.title}`}
            onClick={() => setAdding(true)}
            className="inline-flex items-center gap-1 py-1 text-xs font-medium text-navy-500 hover:text-navy-800"
          >
            <Plus className="size-3.5" />
            Thêm mục con
          </button>
        )}
      </div>
      {(subs.length > 0 || adding) && (
        <ul className="divide-y divide-line border-t border-line">
          {subs.map((s) => (
            <SubRow key={s.id} sub={s} actions={actions} />
          ))}
          {adding && (
            <li>
              <SubForm initial={{ title: "", owner: item.owner }} submitLabel="Thêm" onSubmit={(v) => actions.addSub(item.id, v)} onClose={() => setAdding(false)} />
            </li>
          )}
        </ul>
      )}
    </li>
  );
}

export function RoadmapTasks({ data, today, actions }: { data: RoadmapData; today: string; actions: RoadmapActions }) {
  const [owner, setOwner] = useState<PersonKey | "">("");
  const [quarter, setQuarter] = useState<Quarter | 0>(0);
  const [hideDone, setHideDone] = useState(false);

  const groups = QUARTERS.filter((q) => !quarter || q === quarter).map((q) => {
    const all = (owner ? itemsOf(data, owner) : ROADMAP_ITEMS).filter((i) => quarterOf(i.due) === q);
    const open = all.filter((i) => (owner ? personStatus(data, i, owner) : statusOf(data, i.id)) !== "DONE");
    return { q, total: all.length, done: all.length - open.length, items: hideDone ? open : all };
  });
  const shown = groups.filter((g) => g.items.length);

  return (
    <>
      <div className="mb-5 flex flex-wrap gap-x-6 gap-y-3">
        <div role="group" aria-label="Lọc theo người" className="flex flex-wrap gap-1.5">
          <Chip on={!owner} onClick={() => setOwner("")}>
            Tất cả
          </Chip>
          {PEOPLE.map((p) => (
            <Chip key={p.key} on={owner === p.key} onClick={() => setOwner(p.key)}>
              {p.name}
            </Chip>
          ))}
        </div>
        <div role="group" aria-label="Lọc theo quý" className="flex flex-wrap gap-1.5">
          <Chip on={!quarter} onClick={() => setQuarter(0)}>
            Cả năm
          </Chip>
          {QUARTERS.map((q) => (
            <Chip key={q} on={quarter === q} onClick={() => setQuarter(q)}>
              Q{q}
            </Chip>
          ))}
        </div>
        <Chip on={hideDone} onClick={() => setHideDone(!hideDone)}>
          Ẩn việc đã xong
        </Chip>
      </div>
      {!shown.length && <Empty>Không còn việc nào khớp bộ lọc.</Empty>}
      <div className="space-y-6">
        {shown.map((g) => (
          <section key={g.q}>
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="text-base font-semibold text-navy-800">{QUARTER_NAME[g.q]}</h2>
              <span className="text-xs text-muted tabular">
                {g.done} / {g.total} xong
              </span>
            </div>
            <ul className="divide-y divide-line rounded-xl border border-line bg-white">
              {g.items.map((i) => (
                <TaskRow key={i.id} item={i} data={data} today={today} actions={actions} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
