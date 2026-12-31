"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Bot,
  CalendarDays,
  ClipboardList,
  FileDown,
  Gauge,
  History,
  LayoutDashboard,
  Library,
  ListChecks,
  LogOut,
  Menu,
  MessageSquareText,
  RefreshCw,
  Route,
  Settings2,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { AppContext, ROLE_VN, api, useWeekLoader } from "@/lib/client";
import type { Role, SessionUser } from "@/lib/types";
import { RoadmapAlert } from "./RoadmapAlert";
import { cx } from "./ui";

const NAV: { href: string; label: string; icon: React.ElementType; roles?: Role[]; group?: string }[] = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/tasks", label: "Công việc", icon: ClipboardList },
  { href: "/roadmap", label: "Lộ trình AI", icon: Route },
  { href: "/library", label: "Prompt & Skills", icon: Library },
  { href: "/measure", label: "Số đo", icon: Gauge },
  { href: "/members", label: "Thành viên", icon: Users },
  { href: "/team-text", label: "Team Text", icon: MessageSquareText, roles: ["admin", "leader"] },
  { href: "/week", label: "Thông tin tuần", icon: CalendarDays, roles: ["admin", "leader"] },
  { href: "/export", label: "Xuất báo cáo", icon: FileDown, roles: ["admin", "leader"] },
  { href: "/history", label: "Lịch sử tuần", icon: History, group: "Quản lý" },
  { href: "/new-week", label: "Tạo tuần mới", icon: RefreshCw, roles: ["admin", "leader"], group: "Quản lý" },
  { href: "/lists", label: "Danh mục", icon: ListChecks, roles: ["admin"], group: "Quản lý" },
  { href: "/users", label: "Tài khoản", icon: UserCog, roles: ["admin"], group: "Quản lý" },
  { href: "/ai-settings", label: "Tài khoản AI", icon: Bot, roles: ["admin"], group: "Quản lý" },
];

export function AppShell({ me, children }: { me: SessionUser; children: React.ReactNode }) {
  const path = usePathname();
  const { week, weekError, loading, reload } = useWeekLoader();
  const [open, setOpen] = useState(false);
  const items = NAV.filter((n) => !n.roles || n.roles.includes(me.role));

  const logout = async () => {
    await api("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  };

  const nav = (
    <nav className="flex flex-1 flex-col gap-0.5 px-3 py-4">
      {items.map((n, i) => {
        const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
        const showGroup = n.group && items[i - 1]?.group !== n.group;
        const Icon = n.icon;
        return (
          <div key={n.href}>
            {showGroup && <p className="mt-5 mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-navy-200/60">{n.group}</p>}
            <Link
              href={n.href}
              onClick={() => setOpen(false)}
              className={cx(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                active ? "bg-white/10 font-medium text-white" : "text-navy-200 hover:bg-white/5 hover:text-white",
              )}
            >
              <Icon className={cx("size-4", active && "text-brand-500")} />
              {n.label}
            </Link>
          </div>
        );
      })}
    </nav>
  );

  const sidebar = (
    <div className="flex h-full flex-col bg-navy-800">
      <div className="flex items-center gap-3 px-6 py-5">
        <svg viewBox="0 0 64 64" className="size-8" aria-hidden>
          <rect width="64" height="64" rx="14" fill="#2b3757" />
          <rect x="14" y="34" width="8" height="16" rx="2" fill="#F28C28" />
          <rect x="28" y="24" width="8" height="26" rx="2" fill="#fff" />
          <rect x="42" y="14" width="8" height="36" rx="2" fill="#fff" opacity=".75" />
        </svg>
        <div>
          <p className="text-sm font-semibold text-white">Weekly Report</p>
          <p className="text-[11px] text-navy-200">{week?.config.team_name_vn || "Team AEM"}</p>
        </div>
      </div>
      {week && (
        <div className="mx-4 rounded-lg bg-white/5 px-3 py-2.5">
          <p className="text-[11px] text-navy-200">Tuần đang làm</p>
          <p className="text-sm font-medium text-white">{week.config.week_label_vn || "—"}</p>
          <p className="text-[11px] text-navy-200 tabular">{week.config.period}</p>
        </div>
      )}
      {nav}
      <div className="border-t border-white/10 px-4 py-4">
        <p className="truncate text-sm font-medium text-white">{me.full_name}</p>
        <p className="truncate text-[11px] text-navy-200">{me.email}</p>
        <p className="text-[11px] text-navy-200">
          {ROLE_VN[me.role]}
          {me.member_id && ` · ${me.member_id}`}
        </p>
        <div className="mt-3 flex gap-2">
          <button onClick={logout} className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-navy-200 hover:bg-white/5 hover:text-white">
            <LogOut className="size-3.5" /> Đăng xuất
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <AppContext.Provider value={{ me, week, weekError, reload, loading }}>
      <div className="min-h-screen overflow-x-clip lg:pl-64">
        <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 lg:block">{sidebar}</aside>
        {open && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div className="absolute inset-0 bg-navy-900/50" onClick={() => setOpen(false)} />
            <aside className="relative h-full w-72 max-w-[85vw] overflow-y-auto">{sidebar}</aside>
            <button onClick={() => setOpen(false)} aria-label="Đóng menu" className="absolute top-4 right-4 rounded bg-white p-1.5">
              <X className="size-5" />
            </button>
          </div>
        )}
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
          <button onClick={() => setOpen(true)} aria-label="Mở menu" className="rounded p-1.5 hover:bg-navy-50">
            <Menu className="size-5" />
          </button>
          <span className="text-sm font-semibold text-navy-800">Weekly Report</span>
          {loading && <Settings2 className="ml-auto size-4 animate-spin text-muted" />}
        </header>
        <main className="mx-auto max-w-[1400px] min-w-0 px-3 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
          <RoadmapAlert me={me} week={week} path={path} />
          {weekError && !week ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              Không tải được dữ liệu tuần: {weekError}
              <button className="ml-2 underline" onClick={() => reload()}>
                Thử lại
              </button>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </AppContext.Provider>
  );
}
