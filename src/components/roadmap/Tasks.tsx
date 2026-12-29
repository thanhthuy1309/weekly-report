"use client";
import { useState } from "react";
import { Loader2, MessageSquarePlus, Pencil } from "lucide-react";
import {
  PEOPLE,
  QUARTERS,
  QUARTER_NAME,
  ROADMAP_ITEMS,
  ROADMAP_STATUSES,
  ROADMAP_STATUS_VN,
  daysBetween,
  formatDue,
  itemsOf,
  parentOf,
  quarterOf,
  roadmapItem,
  statusOf,
  subItems,
  urgency,
  type PersonKey,
  type Quarter,
  type RoadmapEntry,
  type RoadmapItem,
  type RoadmapProgress,
  type RoadmapStatus,
  type SubItem,
} from "@/lib/roadmap";
import { Badge, Button, Empty, Textarea, cx } from "@/components/ui";

export type RoadmapPatch = { status?: RoadmapStatus; note?: string };
type OnSave = (id: string, patch: RoadmapPatch) => Promise<boolean>;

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

function TaskRow({ item, entry, today, onSave }: { item: RoadmapItem; entry?: RoadmapEntry; today: string; onSave: OnSave }) {
  const status = entry?.status ?? "TODO";
  const [busy, setBusy] = useState(false);
  const person = PEOPLE.find((p) => p.key === item.owner);

  const save = async (patch: RoadmapPatch) => {
    setBusy(true);
    const ok = await onSave(item.id, patch);
    setBusy(false);
    return ok;
  };

  return (
    <li className="px-4 py-3 sm:px-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-4">
        <div className="min-w-0 flex-1">
          <p className={cx("text-sm", status === "DONE" ? "text-muted line-through" : "text-ink")}>{item.title}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5 font-medium text-ink">
              <span className="size-2 rounded-full" style={{ background: person?.color ?? "var(--color-muted)" }} />
              {person?.name ?? "Cả nhóm"}
            </span>
            <span className="tabular">{formatDue(item.due)}</span>
            <DueBadge item={item} status={status} today={today} />
            <span>V9 {item.src}</span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {busy && <Loader2 className="size-4 animate-spin text-muted" aria-label="Đang lưu" />}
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
        </div>
      </div>

      <TaskNote item={item} entry={entry} busy={busy} save={save} />
    </li>
  );
}

function SubRow({ sub, progress, onSave }: { sub: SubItem; progress: RoadmapProgress; onSave: OnSave }) {
  const [busy, setBusy] = useState(false);
  const status = statusOf(progress, sub.id);
  const entry = progress[sub.id];
  const person = PEOPLE.find((p) => p.key === sub.owner);
  const toggle = async (on: boolean) => {
    setBusy(true);
    await onSave(sub.id, { status: on ? "DONE" : "TODO" });
    setBusy(false);
  };
  return (
    <li>
      <label className="flex min-h-11 cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm hover:bg-navy-50 sm:px-5">
        <input type="checkbox" checked={status === "DONE"} disabled={busy} onChange={(e) => void toggle(e.target.checked)} className="size-4 accent-brand-500" />
        <span className="inline-flex w-20 items-center gap-1.5 font-medium">
          <span className="size-2 rounded-full" style={{ background: person?.color }} />
          {person?.name}
        </span>
        <span className="min-w-0 flex-1">{sub.label}</span>
        {busy && <Loader2 className="size-4 animate-spin text-muted" aria-label="Đang lưu" />}
        {status !== "TODO" && (
          <span className="w-full pl-7 text-xs text-muted sm:w-auto sm:pl-0">
            {ROADMAP_STATUS_VN[status]}
            {entry?.updated_at && ` · ${entry.updated_by_name || "một thành viên"} · ${new Date(entry.updated_at).toLocaleDateString("vi-VN")}`}
          </span>
        )}
      </label>
    </li>
  );
}

/** Việc cả nhóm đã tách: trạng thái tự tính từ 3 mục con, mỗi người tích phần của mình. */
function SplitRow({ item, subs, progress, today, onSave }: { item: RoadmapItem; subs: SubItem[]; progress: RoadmapProgress; today: string; onSave: OnSave }) {
  const [busy, setBusy] = useState(false);
  const status = statusOf(progress, item.id);
  const done = subs.filter((s) => statusOf(progress, s.id) === "DONE").length;
  const save = async (patch: RoadmapPatch) => {
    setBusy(true);
    const ok = await onSave(item.id, patch);
    setBusy(false);
    return ok;
  };
  return (
    <li>
      <div className="px-4 py-3 sm:px-5">
        <div className="flex items-start gap-4">
          <p className={cx("min-w-0 flex-1 text-sm", status === "DONE" ? "text-muted line-through" : "text-ink")}>{item.title}</p>
          {status === "DONE" && <Badge tone="good">Xong</Badge>}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5 font-medium text-ink">
            <span className="size-2 rounded-full bg-muted" />
            Cả nhóm
          </span>
          <span className="tabular">{formatDue(item.due)}</span>
          <DueBadge item={item} status={status} today={today} />
          <span>V9 {item.src}</span>
          <span className="tabular">
            {done} / {subs.length} người xong
          </span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-navy-100">
          <div className="h-full bg-brand-500" style={{ width: `${(done / subs.length) * 100}%` }} />
        </div>
        <TaskNote item={item} entry={progress[item.id]} busy={busy} save={save} />
      </div>
      <ul className="divide-y divide-line border-t border-line">
        {subs.map((s) => (
          <SubRow key={s.id} sub={s} progress={progress} onSave={onSave} />
        ))}
      </ul>
    </li>
  );
}

export function RoadmapTasks({ progress, today, onSave }: { progress: RoadmapProgress; today: string; onSave: OnSave }) {
  const [owner, setOwner] = useState<PersonKey | "">("");
  const [quarter, setQuarter] = useState<Quarter | 0>(0);
  const [hideDone, setHideDone] = useState(false);

  const groups = QUARTERS.filter((q) => !quarter || q === quarter).map((q) => {
    const all = (owner ? itemsOf(owner) : ROADMAP_ITEMS).filter((i) => quarterOf(i.due) === q);
    const open = all.filter((i) => statusOf(progress, i.id) !== "DONE");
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
              {g.items.map((own) => {
                // lọc theo người trả về mục con: vẫn hiện cả việc cha để thấy phần của hai người còn lại
                const i = roadmapItem(parentOf(own.id) ?? own.id) ?? own;
                const subs = subItems(i.id);
                return subs.length ? (
                  <SplitRow key={i.id} item={i} subs={subs} progress={progress} today={today} onSave={onSave} />
                ) : (
                  <TaskRow key={i.id} item={i} entry={progress[i.id]} today={today} onSave={onSave} />
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
