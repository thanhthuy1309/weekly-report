"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ChevronDown, TriangleAlert, X } from "lucide-react";
import { api } from "@/lib/client";
import { ROADMAP_CHANGED, formatDue, localToday, type RoadmapData } from "@/lib/roadmap";
import { dueAlerts, memberKeys } from "@/lib/roadmapWeeks";
import type { SessionUser, WeekData } from "@/lib/types";
import { cx } from "./ui";

/** Nhắc việc lộ trình đến hạn hôm nay và quá hạn của người đang đăng nhập. path: đổi trang thì tải lại. */
export function RoadmapAlert({ me, week, path }: { me: SessionUser; week: WeekData | null; path: string }) {
  const key = week && me.member_id ? memberKeys(week.members).get(me.member_id) : undefined;
  const [state, setState] = useState<{ data: RoadmapData; today: string } | null>(null);
  const [open, setOpen] = useState(false);
  const [hiddenOn, setHiddenOn] = useState("");
  const storageKey = `roadmap-alert-hidden:${me.user_id}`;

  const load = useCallback(async () => {
    try {
      const data = await api<RoadmapData>("/api/roadmap");
      setState({ data, today: localToday() });
    } catch (e) {
      console.error("Không tải được cảnh báo lộ trình", e); // giữ cảnh báo đang có, không chặn trang
    }
  }, []);

  useEffect(() => {
    try {
      setHiddenOn(localStorage.getItem(storageKey) ?? "");
    } catch {
      /* trình duyệt chặn localStorage: chỉ ẩn đến khi tải lại trang */
    }
  }, [storageKey]);

  // week đổi khi lưu công việc, có thể kéo theo trạng thái lộ trình
  useEffect(() => {
    if (!key) return;
    void load();
    const onVisible = () => document.visibilityState === "visible" && void load(); // mở lại tab vào hôm sau
    window.addEventListener(ROADMAP_CHANGED, load);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener(ROADMAP_CHANGED, load);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [key, path, week, load]);

  if (!key || !state || hiddenOn === state.today) return null;
  const alerts = dueAlerts(state.data, key, state.today);
  if (!alerts.length) return null;
  const late = alerts.filter((a) => a.daysLate > 0).length;
  const due = alerts.length - late;
  const hide = () => {
    setHiddenOn(state.today);
    try {
      localStorage.setItem(storageKey, state.today);
    } catch {
      /* như trên */
    }
  };
  return (
    <section aria-label="Cảnh báo việc lộ trình" className={cx("mb-5 rounded-lg border text-sm", late ? "border-red-200 bg-red-50 text-red-900" : "border-amber-200 bg-amber-50 text-amber-900")}>
      <div className="flex items-center gap-1 pr-2">
        <button type="button" aria-expanded={open} aria-controls="roadmap-alert-list" onClick={() => setOpen((v) => !v)} className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 px-4 py-2 text-left font-medium">
          <TriangleAlert className="size-4 shrink-0" />
          <span>{[due && `Hôm nay cần xong ${due} việc`, late && `${late} việc quá hạn`].filter(Boolean).join(" · ")}</span>
          <ChevronDown className={cx("size-4 shrink-0 transition-transform", open && "rotate-180")} />
        </button>
        <button type="button" onClick={hide} aria-label="Ẩn cảnh báo đến hết hôm nay" title="Ẩn đến hết hôm nay" className="inline-flex size-9 shrink-0 items-center justify-center rounded hover:bg-black/5">
          <X className="size-4" />
        </button>
      </div>
      <div id="roadmap-alert-list" hidden={!open} className="px-4 pb-3">
        <ul className="space-y-2 border-t border-current/15 pt-3 text-ink">
          {alerts.map(({ item, daysLate }) => (
            <li key={item.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
              <span className="min-w-0 flex-1 basis-64 break-words">{item.title}</span>
              <span className={cx("text-xs tabular", daysLate ? "font-medium text-red-700" : "text-amber-800")}>
                {formatDue(item.due)} · {daysLate ? `trễ ${daysLate} ngày` : "hôm nay"}
              </span>
            </li>
          ))}
        </ul>
        <Link href="/roadmap" className="mt-3 inline-block font-medium underline underline-offset-2">
          Mở Lộ trình AI
        </Link>
      </div>
    </section>
  );
}
