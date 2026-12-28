"use client";
import { useState } from "react";
import { Loader2, MessageSquarePlus, Pencil } from "lucide-react";
import {
  PEOPLE,
  QUARTER_NAME,
  ROADMAP_ITEMS,
  ROADMAP_STATUSES,
  ROADMAP_STATUS_VN,
  belongsTo,
  daysBetween,
  formatDue,
  quarterOf,
  statusOf,
  urgency,
  type PersonKey,
  type Quarter,
  type RoadmapEntry,
  type RoadmapItem,
  type RoadmapProgress,
  type RoadmapStatus,
} from "@/lib/roadmap";
import { Badge, Button, Empty, Textarea, cx } from "@/components/ui";

export type RoadmapPatch = { status?: RoadmapStatus; note?: string };
type OnSave = (id: string, patch: RoadmapPatch) => Promise<boolean>;

const QUARTERS: Quarter[] = [1, 2, 3, 4];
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

function TaskRow({ item, entry, today, onSave }: { item: RoadmapItem; entry?: RoadmapEntry; today: string; onSave: OnSave }) {
  const status = entry?.status ?? "TODO";
  const note = entry?.note ?? "";
  const [draft, setDraft] = useState<string | null>(null); // null: không mở ô ghi chú
  const [base, setBase] = useState(""); // ghi chú lúc bắt đầu sửa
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

      {draft === null ? (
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
      )}
    </li>
  );
}

export function RoadmapTasks({ progress, today, onSave }: { progress: RoadmapProgress; today: string; onSave: OnSave }) {
  const [owner, setOwner] = useState<PersonKey | "">("");
  const [quarter, setQuarter] = useState<Quarter | 0>(0);
  const [hideDone, setHideDone] = useState(false);

  const groups = QUARTERS.filter((q) => !quarter || q === quarter).map((q) => {
    const all = ROADMAP_ITEMS.filter((i) => quarterOf(i.due) === q && (!owner || belongsTo(i, owner)));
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
              {g.items.map((i) => (
                <TaskRow key={i.id} item={i} entry={progress[i.id]} today={today} onSave={onSave} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
