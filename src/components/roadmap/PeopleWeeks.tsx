"use client";
import { useEffect, useState } from "react";
import { api, errMsg } from "@/lib/client";
import { PEOPLE, QUARTERS, QUARTER_NAME, ROADMAP_STATUS_VN, formatDue, type Quarter, type RoadmapData } from "@/lib/roadmap";
import { addDaysIso, currentQuarter, mondayOf, weekItems, weeksOfQuarter, type RoadmapWeeks, type WeekItem, type WeekTask } from "@/lib/roadmapWeeks";
import { Badge, ErrorBox, StatusBadge, cx } from "@/components/ui";

const dm = (iso: string) => `${iso.slice(8)}/${iso.slice(5, 7)}`;

function RoadmapLine({ w, today }: { w: WeekItem; today: string }) {
  const late = w.status !== "DONE" && w.item.due < today;
  return (
    <li>
      <p className={cx("break-words", w.status === "DONE" && "text-muted line-through")}>{w.item.title}</p>
      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted tabular">
        <span>{formatDue(w.item.due).slice(0, -5)}</span>
        <span className={cx(w.status === "DONE" && "text-st-done", w.status === "DOING" && "text-st-progress")}>{ROADMAP_STATUS_VN[w.status]}</span>
        {late && <Badge tone="bad">Quá hạn</Badge>}
        {w.group === "soon" && <Badge tone="warn">Sắp đến hạn</Badge>}
      </p>
    </li>
  );
}

function PersonCell({ items, tasks, today }: { items: WeekItem[]; tasks: WeekTask[]; today: string }) {
  if (!items.length && !tasks.length) return <span className="text-muted">—</span>;
  return (
    <div className="space-y-3">
      {items.length > 0 && (
        <div>
          <h4 className="mb-1 text-xs font-semibold text-navy-700">Lộ trình</h4>
          <ul className="space-y-2">
            {items.map((w) => (
              <RoadmapLine key={w.item.id} w={w} today={today} />
            ))}
          </ul>
        </div>
      )}
      {tasks.length > 0 && (
        <div>
          <h4 className="mb-1 text-xs font-semibold text-navy-700">Công việc</h4>
          <ul className="space-y-2">
            {tasks.map((t, i) => (
              <li key={i}>
                <p className="break-words">{t.task_name || "(chưa có tên)"}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                  {t.client && <span>{t.client}</span>}
                  <StatusBadge status={t.status} />
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** active: chỉ tải công việc khi tab đang mở, vì phải đọc nhiều file backup. */
export function PeopleWeeks({ data, today, active, reloadKey }: { data: RoadmapData; today: string; active: boolean; reloadKey: number }) {
  const [q, setQ] = useState<Quarter>(() => currentQuarter(today));
  const [retry, setRetry] = useState(0);
  const [loaded, setLoaded] = useState<{ q: Quarter; data: RoadmapWeeks } | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!active) return;
    let stale = false; // đổi quý nhanh thì bỏ kết quả của quý trước
    setErr("");
    api<RoadmapWeeks>(`/api/roadmap/weeks?q=${q}${reloadKey || retry ? "&fresh=1" : ""}`)
      .then((d) => !stale && setLoaded({ q, data: d }))
      .catch((e) => !stale && setErr(errMsg(e)));
    return () => {
      stale = true;
    };
  }, [active, q, reloadKey, retry]);

  const work = loaded?.q === q ? loaded.data : null;
  const thisWeek = mondayOf(today);
  return (
    <section className="mt-6" aria-labelledby="weeks-title">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="weeks-title" className="text-base font-semibold text-navy-800">
          Công việc theo tuần
        </h2>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Chọn quý">
          {QUARTERS.map((x) => (
            <button
              key={x}
              type="button"
              aria-pressed={q === x}
              onClick={() => setQ(x)}
              className={cx("rounded-full border px-3 py-1.5 text-xs font-medium", q === x ? "border-navy-800 bg-navy-800 text-white" : "border-line bg-white text-ink hover:bg-navy-50")}
            >
              {QUARTER_NAME[x]}
            </button>
          ))}
        </div>
      </div>
      <p className="mb-3 text-sm text-muted">
        Việc lộ trình nằm ở tuần có hạn chót. Riêng tuần này có thêm việc quá hạn và việc đến hạn trong 14 ngày tới. Công việc lấy từ trang Công việc, tuần cũ lấy từ file backup.
      </p>
      {err ? (
        <div className="mb-3">
          <ErrorBox error={`Không tải được công việc theo tuần: ${err}`} onRetry={() => setRetry((n) => n + 1)} />
        </div>
      ) : (
        !work && (
          <p role="status" className="mb-3 text-sm text-muted">
            Đang tải công việc của các tuần…
          </p>
        )
      )}
      {!!work?.unmatched.length && (
        <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
          Chưa hiện được công việc của {work.unmatched.join(", ")}: không tìm thấy đúng một người có tên gọi này trong trang Thành viên.
        </p>
      )}
      <div className="overflow-x-auto rounded-xl border border-line bg-white">
        <table className="w-full min-w-[860px] table-fixed text-left text-sm">
          <thead>
            <tr className="border-b border-line text-navy-800">
              <th scope="col" className="w-32 px-4 py-3 font-semibold">
                Tuần
              </th>
              {PEOPLE.map((p) => (
                <th key={p.key} scope="col" className="px-4 py-3 font-semibold">
                  <span className="mr-2 inline-block size-2.5 rounded-full" style={{ background: p.color }} />
                  {p.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {weeksOfQuarter(q).map((w) => (
              <tr key={w} className={cx("align-top", w === thisWeek && "bg-brand-50")}>
                <th scope="row" className="px-4 py-3 font-medium tabular">
                  {dm(w)} – {dm(addDaysIso(w, 6))}
                  {w === thisWeek && <span className="mt-1 block text-xs font-semibold text-brand-600">Tuần này</span>}
                  {work?.failed.includes(w) && <span className="mt-1 block text-xs font-normal text-red-700">Không đọc được file backup</span>}
                </th>
                {PEOPLE.map((p) => (
                  <td key={p.key} className="px-4 py-3">
                    <PersonCell items={weekItems(data, p.key, w, today)} tasks={work?.weeks[w]?.[p.key] ?? []} today={today} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
