"use client";
import { ArrowDown, ArrowUp, ImageIcon, ImageOff, Sparkles, Star } from "lucide-react";
import { activeMembers, fmtQty, resolveImageId } from "@/lib/calc";
import type { Task, WeekData } from "@/lib/types";
import { Empty, StatusBadge, cx } from "./ui";

export function TaskTable({
  week,
  tasks,
  onOpen,
  onMove,
  canEditMember,
  busyMember,
}: {
  week: WeekData;
  tasks: Task[];
  onOpen?: (t: Task) => void;
  onMove?: (memberId: string, rowId: string, dir: -1 | 1) => void;
  canEditMember?: (memberId: string) => boolean;
  busyMember?: string;
}) {
  const members = activeMembers(week.members);
  const groups = members.map((m) => ({ m, list: tasks.filter((t) => t.member_id === m.member_id).sort((a, b) => a.task_no - b.task_no) })).filter((g) => g.list.length);
  const orphan = tasks.filter((t) => !members.some((m) => m.member_id === t.member_id));
  if (!groups.length && !orphan.length) return <Empty>Không có công việc nào khớp bộ lọc.</Empty>;

  return (
    <div className="space-y-6">
      {groups.map(({ m, list }) => {
        const editable = !!onMove && !!canEditMember?.(m.member_id);
        return (
          <section key={m.member_id} className="overflow-hidden rounded-xl border border-line bg-white">
            <header className="flex items-center justify-between gap-2 border-b border-line bg-surface px-4 py-2.5">
              <div className="min-w-0 truncate">
                <span className="text-sm font-semibold text-navy-800">{m.name_vn}</span>
                <span className="ml-2 text-xs text-muted">
                  {m.name_kr} · {m.member_id}
                </span>
              </div>
              <span className="shrink-0 text-xs text-muted tabular">
                {list.length} việc · {list.reduce((s, t) => s + t.md, 0).toFixed(2)} MD
              </span>
            </header>
            {/* Điện thoại: danh sách thẻ, chạm để mở */}
            <ul className="divide-y divide-line md:hidden">
              {list.map((t, i) => {
                const img = resolveImageId(t, week);
                return (
                  <li key={t.row_id} className="flex items-start gap-2 px-4 py-3">
                    <button type="button" onClick={() => onOpen?.(t)} className="min-w-0 flex-1 text-left">
                      <p className="text-sm font-medium text-ink">
                        <span className="mr-1.5 text-muted tabular">{t.task_no}.</span>
                        {t.task_name}
                        {t.highlight && <Star className="ml-1.5 inline size-3.5 fill-brand-500 text-brand-500" aria-label="Highlight" />}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                        <StatusBadge status={t.status} />
                        <span className="tabular">{t.period}</span>
                        <span className="tabular">· {t.md.toFixed(2)} MD</span>
                        {t.client && <span>· {t.client}</span>}
                        {t.ai_used && <Sparkles className="size-3.5 text-brand-500" aria-label="Có dùng AI" />}
                        {img ? <ImageIcon className="size-3.5 text-st-done" aria-label="Có ảnh" /> : <ImageOff className="size-3.5 text-amber-600" aria-label="Thiếu ảnh" />}
                      </div>
                      {t.comment && <p className="mt-1 line-clamp-2 text-xs text-muted">{t.comment}</p>}
                    </button>
                    {editable && (
                      <div className="flex shrink-0 flex-col">
                        <button
                          aria-label="Lên"
                          disabled={i === 0 || busyMember === m.member_id}
                          onClick={() => onMove!(m.member_id, t.row_id, -1)}
                          className="rounded p-2 text-muted hover:bg-navy-100 hover:text-ink disabled:opacity-30"
                        >
                          <ArrowUp className="size-4" />
                        </button>
                        <button
                          aria-label="Xuống"
                          disabled={i === list.length - 1 || busyMember === m.member_id}
                          onClick={() => onMove!(m.member_id, t.row_id, 1)}
                          className="rounded p-2 text-muted hover:bg-navy-100 hover:text-ink disabled:opacity-30"
                        >
                          <ArrowDown className="size-4" />
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[860px] text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted">
                    <th className="w-12 px-4 py-2 font-medium">#</th>
                    <th className="px-2 py-2 font-medium">Tên công việc</th>
                    <th className="px-2 py-2 font-medium">Khách hàng</th>
                    <th className="px-2 py-2 font-medium">Thời gian</th>
                    <th className="px-2 py-2 text-right font-medium">SL</th>
                    <th className="px-2 py-2 text-right font-medium">MD</th>
                    <th className="px-2 py-2 font-medium">Trạng thái</th>
                    <th className="px-2 py-2 font-medium">Công cụ</th>
                    <th className="px-2 py-2 text-center font-medium">AI</th>
                    <th className="px-2 py-2 text-center font-medium">Ảnh</th>
                    {editable && <th className="w-16 px-2 py-2" />}
                  </tr>
                </thead>
                <tbody>
                  {list.map((t, i) => {
                    const img = resolveImageId(t, week);
                    return (
                      <tr key={t.row_id} onClick={() => onOpen?.(t)} className={cx("border-t border-line", onOpen && "cursor-pointer hover:bg-navy-50/60")}>
                        <td className="px-4 py-2.5 text-muted tabular">{t.task_no}</td>
                        <td className="px-2 py-2.5">
                          <span className="font-medium text-ink">{t.task_name}</span>
                          {t.highlight && <Star className="ml-1.5 inline size-3.5 fill-brand-500 text-brand-500" aria-label="Highlight" />}
                          {t.comment && <p className="mt-0.5 line-clamp-1 text-xs text-muted">{t.comment}</p>}
                        </td>
                        <td className="px-2 py-2.5 text-muted">{t.client || "—"}</td>
                        <td className="px-2 py-2.5 whitespace-nowrap text-muted">{t.period}</td>
                        <td className="px-2 py-2.5 text-right tabular">{fmtQty(t.qty)}</td>
                        <td className="px-2 py-2.5 text-right tabular">{t.md.toFixed(2)}</td>
                        <td className="px-2 py-2.5">
                          <StatusBadge status={t.status} />
                        </td>
                        <td className="max-w-[180px] truncate px-2 py-2.5 text-xs text-muted" title={t.tools}>
                          {t.tools || "—"}
                        </td>
                        <td className="px-2 py-2.5 text-center">{t.ai_used ? <Sparkles className="inline size-4 text-brand-500" aria-label="Có dùng AI" /> : <span className="text-muted">–</span>}</td>
                        <td className="px-2 py-2.5 text-center">
                          {img ? <ImageIcon className="inline size-4 text-st-done" aria-label="Có ảnh" /> : <ImageOff className="inline size-4 text-amber-600" aria-label="Thiếu ảnh" />}
                        </td>
                        {editable && (
                          <td className="px-2 py-2.5" onClick={(e) => e.stopPropagation()}>
                            <div className="flex gap-0.5">
                              <button
                                aria-label="Lên"
                                disabled={i === 0 || busyMember === m.member_id}
                                onClick={() => onMove!(m.member_id, t.row_id, -1)}
                                className="rounded p-1 text-muted hover:bg-navy-100 hover:text-ink disabled:opacity-30"
                              >
                                <ArrowUp className="size-3.5" />
                              </button>
                              <button
                                aria-label="Xuống"
                                disabled={i === list.length - 1 || busyMember === m.member_id}
                                onClick={() => onMove!(m.member_id, t.row_id, 1)}
                                className="rounded p-1 text-muted hover:bg-navy-100 hover:text-ink disabled:opacity-30"
                              >
                                <ArrowDown className="size-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
      {orphan.length > 0 && <p className="text-sm text-amber-700">{orphan.length} công việc có member_id không có trong danh sách thành viên đang hoạt động.</p>}
    </div>
  );
}
