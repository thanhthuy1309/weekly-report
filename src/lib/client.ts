"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { SessionUser, WeekData } from "./types";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function api<T = { ok: boolean }>(url: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(url, {
    method: opts.method ?? (opts.body ? "POST" : "GET"),
    headers: opts.body ? { "Content-Type": "application/json" } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    cache: "no-store",
  });
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* không phải JSON */
  }
  if (res.status === 401 && typeof window !== "undefined" && !url.startsWith("/api/auth/")) {
    window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
  }
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string })?.error ?? `Lỗi ${res.status}`);
  return data as T;
}

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Gửi file lên Apps Script bằng vé do server cấp. */
export async function uploadToAppsScript(url: string, ticket: string, blob: Blob, mimeType: string) {
  const data = await new Promise<string>((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result).replace(/^data:[^,]*,/, ""));
    fr.onerror = reject;
    fr.readAsDataURL(blob);
  });
  // text/plain -> "simple request", không cần preflight CORS
  const res = await fetch(url, { method: "POST", body: JSON.stringify({ ticket, mimeType, data }), redirect: "follow" });
  const json = (await res.json()) as { ok: boolean; error?: string; fileId?: string; url?: string; name?: string };
  if (!json.ok && json.error?.includes("act không hỗ trợ")) throw new Error("Apps Script đang chạy bản cũ. Cần deploy lại drive_upload.gs (xem README mục 1.3).");
  if (!json.ok) throw new Error(`Upload thất bại: ${json.error ?? "không rõ"}`);
  return json;
}

// --------------------------------------------------------------------------- context
interface AppCtx {
  me: SessionUser;
  week: WeekData | null;
  weekError: string;
  /** Tải lại dữ liệu tuần; mặc định lấy bản mới nhất từ sheet (bỏ qua bộ nhớ đệm máy chủ). */
  reload: (fresh?: boolean) => Promise<void>;
  loading: boolean;
}
export const AppContext = createContext<AppCtx | null>(null);
export function useApp() {
  const c = useContext(AppContext);
  if (!c) throw new Error("useApp phải nằm trong AppShell");
  return c;
}

export function useWeekLoader() {
  const [week, setWeek] = useState<WeekData | null>(null);
  const [weekError, setErr] = useState("");
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async (fresh = true) => {
    setLoading(true);
    try {
      setWeek(await api<WeekData>(fresh ? "/api/week?fresh=1" : "/api/week"));
      setErr("");
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void reload(false); // lần mở trang đầu: cho phép dùng bộ nhớ đệm cho nhanh
  }, [reload]);
  return { week, weekError, loading, reload };
}

export const isManager = (u: SessionUser) => u.role === "admin" || u.role === "leader";
export const canEdit = (u: SessionUser, memberId: string) => isManager(u) || (!!u.member_id && u.member_id === memberId);
export const ROLE_VN: Record<string, string> = { admin: "Admin", leader: "Leader", member: "Member" };
