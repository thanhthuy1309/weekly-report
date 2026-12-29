import { PEOPLE, formatDue, itemsOf, personStatus, summarize, type RoadmapData } from "@/lib/roadmap";

export function RoadmapPeople({ data, today }: { data: RoadmapData; today: string }) {
  return (
    <>
      <p className="mb-4 text-sm text-muted">Phân công theo bản chốt V9 và các trao đổi trước. Số việc của mỗi người gồm cả việc chung của nhóm; việc chung có mục con thì chỉ tính mục giao cho người đó và mục của cả nhóm.</p>
      <div className="grid gap-4 lg:grid-cols-3">
        {PEOPLE.map((p) => {
          const mine = itemsOf(data, p.key);
          const s = summarize(mine, (i) => personStatus(data, i, p.key), today);
          const next = mine.filter((i) => personStatus(data, i, p.key) !== "DONE").slice(0, 4);
          return (
            <section key={p.key} className="rounded-xl border border-line bg-white p-4 sm:p-5">
              <h2 className="flex items-center gap-2 text-base font-semibold text-navy-800">
                <span className="size-2.5 rounded-full" style={{ background: p.color }} />
                {p.name}
              </h2>
              <p className="text-xs text-muted">
                {p.role} · đích Lv.3 vào tháng {p.lv3Month}
              </p>
              <p className="mt-3 text-sm tabular">
                {s.done} / {s.total} việc xong · {s.doing} đang làm
                {s.late > 0 && <span className="text-red-700"> · {s.late} quá hạn</span>}
              </p>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-navy-100">
                <div className="h-full" style={{ width: `${(s.done / s.total) * 100}%`, background: p.color }} />
              </div>
              <h3 className="mt-4 text-xs font-semibold text-navy-700">Mốc chứng nhận</h3>
              <p className="mt-1 text-sm">
                Lv.2 tháng 3 · Lv.3 tháng {p.lv3Month} ({p.lv3Note})
              </p>
              <h3 className="mt-4 text-xs font-semibold text-navy-700">Phụ trách chính</h3>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-sm">
                {p.focus.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              <h3 className="mt-4 border-t border-line pt-3 text-xs font-semibold text-navy-700">Việc kế tiếp</h3>
              {next.length ? (
                <ul className="mt-1 space-y-1.5 text-sm">
                  {next.map((i) => (
                    <li key={i.id} className="flex justify-between gap-3">
                      <span className="line-clamp-2">{i.title}</span>
                      <span className="shrink-0 text-xs leading-5 text-muted tabular">{formatDue(i.due).slice(3)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-sm text-muted">Không còn việc nào.</p>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
