import { PEOPLE, itemsOf, personStatus, summarize, type RoadmapData } from "@/lib/roadmap";
import { PeopleWeeks } from "./PeopleWeeks";

export function RoadmapPeople({ data, today, active, reloadKey }: { data: RoadmapData; today: string; active: boolean; reloadKey: number }) {
  return (
    <>
      <p className="mb-4 text-sm text-muted">Phân công theo bản chốt V9 và các trao đổi trước. Số việc của mỗi người gồm cả việc chung của nhóm; việc chung có mục con thì chỉ tính mục giao cho người đó và mục của cả nhóm.</p>
      <div className="grid gap-4 lg:grid-cols-3">
        {PEOPLE.map((p) => {
          const mine = itemsOf(data, p.key);
          const s = summarize(mine, (i) => personStatus(data, i, p.key), today);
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
            </section>
          );
        })}
      </div>
      <PeopleWeeks data={data} today={today} active={active} reloadKey={reloadKey} />
    </>
  );
}
