"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";

const ERR: Record<string, string> = {
  google_unknown: "Email Google này chưa được cấp tài khoản hoặc đã bị khóa. Liên hệ Admin của team.",
  google_unverified: "Email Google chưa được xác minh.",
  google_cancel: "Bạn đã hủy đăng nhập Google.",
  google_state: "Phiên đăng nhập Google đã hết hạn, vui lòng thử lại.",
  google_failed: "Không xác minh được tài khoản Google, vui lòng thử lại.",
  google_config: "Đăng nhập Google chưa được cấu hình (thiếu GOOGLE_OAUTH_CLIENT_ID/SECRET).",
};

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="size-5" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function LoginBox() {
  const sp = useSearchParams();
  const next = sp.get("next");
  const err = sp.get("expired") ? "Phiên đăng nhập đã hết hiệu lực, vui lòng đăng nhập lại." : ERR[sp.get("error") ?? ""];
  return (
    <div className="space-y-4">
      {err && (
        <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {err}
        </p>
      )}
      <a
        href={`/api/auth/google${next ? `?next=${encodeURIComponent(next)}` : ""}`}
        className="flex h-11 w-full items-center justify-center gap-3 rounded-md border border-line bg-white text-sm font-medium text-ink shadow-sm transition-colors hover:bg-navy-50"
      >
        <GoogleIcon /> Đăng nhập bằng Google
      </a>
      <p className="text-center text-xs text-muted">Chưa có quyền truy cập? Gửi email Google của bạn cho Admin của team để được cấp tài khoản.</p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden overflow-hidden bg-navy-800 lg:block">
        <div className="absolute -right-24 -bottom-24 size-[28rem] rounded-full bg-brand-500/10" />
        <div className="absolute -top-16 -left-16 size-72 rounded-full bg-white/5" />
        <div className="relative flex h-full flex-col justify-between p-12">
          <div className="flex items-center gap-3">
            <svg viewBox="0 0 64 64" className="size-10" aria-hidden>
              <rect width="64" height="64" rx="14" fill="#2b3757" />
              <rect x="14" y="34" width="8" height="16" rx="2" fill="#F28C28" />
              <rect x="28" y="24" width="8" height="26" rx="2" fill="#fff" />
              <rect x="42" y="14" width="8" height="36" rx="2" fill="#fff" opacity=".75" />
            </svg>
            <span className="text-lg font-semibold text-white">Weekly Report</span>
          </div>
          <div className="max-w-md">
            <h1 className="text-3xl leading-tight font-semibold text-white">Báo cáo tuần của team, gọn trong một nơi.</h1>
            <p className="mt-4 text-navy-200">Nhập công việc, theo dõi nguồn lực và mức dùng AI, xuất file PPTX song ngữ Hàn – Việt chỉ với một nút bấm.</p>
          </div>
          <p className="text-xs text-navy-200/70">주간 보고 · Báo cáo tuần</p>
        </div>
      </div>
      <div className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <span className="text-lg font-semibold text-navy-800">Weekly Report</span>
          </div>
          <h2 className="text-2xl font-semibold text-navy-800">Đăng nhập</h2>
          <p className="mt-1 mb-8 text-sm text-muted">Dùng tài khoản Google có email đã được Admin cấp quyền.</p>
          <Suspense>
            <LoginBox />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
