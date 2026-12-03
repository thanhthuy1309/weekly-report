"use client";
import { useMemo } from "react";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { activeMembers, computeWarnings, fmtQty, memberStats, normImageKey, teamStats } from "@/lib/calc";
import { STATUSES, type WeekData } from "@/lib/types";
import { Card, STATUS_VN, cx } from "./ui";

const STATUS_BAR: Record<string, string> = {
  DONE: "bg-st-done",
  "IN PROGRESS": "bg-st-progress",
  "WAITING F/B": "bg-st-waiting",
  MODIFYING: "bg-st-modifying",
  HOLDING: "bg-st-holding",
};

function Kpi({ label, sub, value, foot, highlight }: { label: string; sub: string; value: string; foot: string; highlight?: boolean }) {
  return (
    <div className={cx("min-w-0 rounded-xl border p-3 sm:p-4", highlight ? "border-brand-600 bg-brand-600 text-white" : "border-line bg-white")}>
      <p className={cx("text-xs font-medium", highlight ? "text-white/90" : "text-muted")}>
        {label} <span className="opacity-70">· {sub}</span>
      </p>
      <p className={cx("mt-1.5 text-2xl font-semibold tabular sm:mt-2 sm:text-3xl", highlight ? "text-white" : "text-navy-800")}>{value}</p>
      <p className={cx("mt-1 text-xs tabular", highlight ? "text-white/80" : "text-muted")}>{foot}</p>
    </div>
  );
}

export function WeekDashboard({ week }: { week: WeekData }) {
  const members = useMemo(() => activeMembers(week.members), [week]);
  const ts = useMemo(() => teamStats(members, week.tasks), [members, week]);
  const rows = useMemo(() => members.map((m) => ({ m, s: memberStats(m, week.tasks) })), [members, week]);
  const warnings = useMemo(
    () =>
      computeWarnings({
        members: week.members,
        tasks: week.tasks,
        aiUsages: week.aiUsages,
        teamText: week.teamText,
        imageKeys: new Set(week.images.map((i) => normImageKey(i.name))),
        imageIds: new Set(week.images.map((i) => i.id)),
      }),
    [week],
  );
  const byStatus = STATUSES.map((st) => ({ st, n: week.tasks.filter((t) => t.status === st).length }));
  const maxUtil = Math.max(1, ...rows.map((r) => r.s.util));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5 [&>*:last-child:nth-child(odd)]:col-span-2 md:[&>*:last-child:nth-child(odd)]:col-span-1">
        <Kpi label="Công việc" sub="업무" value={`${ts.n}`} foot={`${ts.done} hoàn thành`} />
        <Kpi label="Sản phẩm" sub="산출물" value={fmtQty(ts.qty)} foot="tổng số lượng" />
        <Kpi label="Tổng MD" sub="총 투입 MD" value={ts.md.toFixed(2)} foot={`${ts.members} thành viên`} highlight />
        <Kpi label="Tỷ lệ sử dụng" sub="가용 대비" value={`${(ts.util * 100).toFixed(0)}%`} foot={`${ts.md.toFixed(2)} / ${ts.avail.toFixed(2)} MD khả dụng`} />
        <Kpi label="Việc dùng AI" sub="AI 활용" value={`${ts.ai}`} foot={`/ ${ts.n} việc`} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card title="Nguồn lực theo thành viên" padded={false}>
          {/* Điện thoại: mỗi thành viên một thẻ */}
          <ul className="divide-y divide-line md:hidden">
            {rows.map(({ m, s }) => {
              const over = s.util > 1;
              return (
                <li key={m.member_id} className="px-4 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ink">{m.name_vn}</p>
                      <p className="truncate text-xs text-muted">
                        {m.name_kr} · {m.role_vn}
                      </p>
                    </div>
                    <span className={cx("shrink-0 text-sm tabular", over ? "font-semibold text-red-700" : "text-ink")}>
                      {over && <XCircle className="mr-1 inline size-4 text-red-600" aria-label="Quá tải" />}
                      {(s.util * 100).toFixed(0)}%
                    </span>
                  </div>
                  <div className="relative mt-2 h-2 overflow-hidden rounded-full bg-navy-100">
                    <div className={cx("h-full rounded-full", over ? "bg-red-600" : "bg-navy-800")} style={{ width: `${Math.min(100, (s.util / maxUtil) * 100)}%` }} />
                    {maxUtil > 1 && <div className="absolute inset-y-0 w-0.5 bg-white" style={{ left: `${100 / maxUtil}%` }} />}
                  </div>
                  <dl className="mt-2 grid grid-cols-4 gap-2 text-xs">
                    <div>
                      <dt className="text-muted">MD</dt>
                      <dd className="tabular text-ink">
                        {s.md.toFixed(2)}/{s.avail.toFixed(2)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">Việc</dt>
                      <dd className="tabular text-ink">
                        {s.done}/{s.n} xong
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">Sản phẩm</dt>
                      <dd className="tabular text-ink">{fmtQty(s.qty)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">Dùng AI</dt>
                      <dd className="tabular text-ink">
                        {s.ai}/{s.n}
                      </dd>
                    </div>
                  </dl>
                  {(m.leave_day || s.tools) && (
                    <p className="mt-1.5 truncate text-[11px] text-muted">
                      {m.leave_day && `Nghỉ ${m.leave_day}`}
                      {m.leave_day && s.tools && " · "}
                      {s.tools}
                    </p>
                  )}
                </li>
              );
            })}
            <li className="flex items-center justify-between bg-brand-50 px-4 py-3 text-sm font-semibold">
              <span>Tổng team</span>
              <span className="tabular">
                {(ts.util * 100).toFixed(0)}% · {ts.md.toFixed(2)}/{ts.avail.toFixed(2)} MD · {ts.done}/{ts.n} xong
              </span>
            </li>
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-line bg-surface text-left text-xs text-muted">
                  <th className="px-5 py-2.5 font-medium">Thành viên</th>
                  <th className="px-3 py-2.5 font-medium">Tải (Tổng MD / Khả dụng)</th>
                  <th className="px-3 py-2.5 text-right font-medium">Việc</th>
                  <th className="px-3 py-2.5 text-right font-medium">Sản phẩm</th>
                  <th className="px-3 py-2.5 text-right font-medium">Xong</th>
                  <th className="px-3 py-2.5 text-right font-medium">Dùng AI</th>
                  <th className="px-5 py-2.5 font-medium">Công cụ chính</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ m, s }) => {
                  const over = s.util > 1;
                  return (
                    <tr key={m.member_id} className="border-b border-line last:border-0">
                      <td className="px-5 py-3">
                        <p className="font-medium text-ink">{m.name_vn}</p>
                        <p className="text-xs text-muted">
                          {m.name_kr} · {m.role_vn}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-3" title={`${s.md.toFixed(2)} / ${s.avail.toFixed(2)} MD`}>
                          <div className="relative h-2.5 w-40 overflow-hidden rounded-full bg-navy-100">
                            <div
                              className={cx("h-full rounded-full", over ? "bg-red-600" : "bg-navy-800")}
                              style={{ width: `${Math.min(100, (s.util / maxUtil) * 100)}%` }}
                            />
                            {maxUtil > 1 && <div className="absolute inset-y-0 w-0.5 bg-white" style={{ left: `${100 / maxUtil}%` }} />}
                          </div>
                          <span className={cx("w-28 text-xs tabular", over ? "font-semibold text-red-700" : "text-ink")}>
                            {(s.util * 100).toFixed(0)}% · {s.md.toFixed(2)}/{s.avail.toFixed(2)}
                          </span>
                          {over && <XCircle className="size-4 text-red-600" aria-label="Quá tải" />}
                        </div>
                        {m.leave_day && <p className="mt-1 text-[11px] text-muted">Nghỉ {m.leave_day}</p>}
                      </td>
                      <td className="px-3 py-3 text-right tabular whitespace-nowrap">{s.n}</td>
                      <td className="px-3 py-3 text-right tabular whitespace-nowrap">{fmtQty(s.qty)}</td>
                      <td className="px-3 py-3 text-right tabular whitespace-nowrap">
                        {s.done} / {s.n}
                      </td>
                      <td className="px-3 py-3 text-right tabular whitespace-nowrap">
                        {s.ai} / {s.n}
                      </td>
                      <td className="px-5 py-3 text-xs text-muted">{s.tools || "—"}</td>
                    </tr>
                  );
                })}
                <tr className="bg-brand-50 font-semibold">
                  <td className="px-5 py-3">Tổng team</td>
                  <td className="px-3 py-3 text-xs tabular whitespace-nowrap">
                    {(ts.util * 100).toFixed(0)}% · {ts.md.toFixed(2)}/{ts.avail.toFixed(2)}
                  </td>
                  <td className="px-3 py-3 text-right tabular whitespace-nowrap">{ts.n}</td>
                  <td className="px-3 py-3 text-right tabular whitespace-nowrap">{fmtQty(ts.qty)}</td>
                  <td className="px-3 py-3 text-right tabular whitespace-nowrap">
                    {ts.done} / {ts.n}
                  </td>
                  <td className="px-3 py-3 text-right tabular whitespace-nowrap">
                    {ts.ai} / {ts.n}
                  </td>
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="Trạng thái công việc">
          {ts.n === 0 ? (
            <p className="text-sm text-muted">Chưa có công việc nào.</p>
          ) : (
            <>
              <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full" role="img" aria-label="Phân bố trạng thái">
                {byStatus
                  .filter((x) => x.n)
                  .map((x) => (
                    <div key={x.st} className={STATUS_BAR[x.st]} style={{ width: `${(x.n / ts.n) * 100}%` }} title={`${x.st}: ${x.n}`} />
                  ))}
              </div>
              <ul className="mt-4 space-y-2.5">
                {byStatus.map((x) => (
                  <li key={x.st} className="flex items-center gap-3 text-sm">
                    <span className={cx("size-2.5 shrink-0 rounded-sm", STATUS_BAR[x.st])} />
                    <span className="flex-1 text-ink">
                      {x.st} <span className="text-muted">· {STATUS_VN[x.st]}</span>
                    </span>
                    <span className="tabular font-medium text-ink">{x.n}</span>
                    <span className="w-10 text-right text-xs text-muted tabular">{((x.n / ts.n) * 100).toFixed(0)}%</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      </div>

      <Card title={`Cảnh báo (${warnings.length})`}>
        {warnings.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-emerald-700">
            <CheckCircle2 className="size-4" /> Không có cảnh báo. Dữ liệu tuần sẵn sàng để xuất báo cáo.
          </p>
        ) : (
          <ul className="grid gap-2 md:grid-cols-2">
            {warnings.map((w, i) => (
              <li key={i} className="flex items-start gap-2 text-sm">
                {w.level === "error" && <XCircle className="mt-0.5 size-4 shrink-0 text-red-600" aria-label="Lỗi" />}
                {w.level === "warn" && <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" aria-label="Cảnh báo" />}
                {w.level === "info" && <Info className="mt-0.5 size-4 shrink-0 text-st-progress" aria-label="Lưu ý" />}
                <span className="text-ink">{w.text}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
