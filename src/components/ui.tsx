"use client";
import clsx from "clsx";
import { forwardRef, useEffect } from "react";
import { Loader2, X } from "lucide-react";

export const cx = clsx;

type BtnVariant = "primary" | "secondary" | "ghost" | "danger" | "accent";
export const Button = forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: "sm" | "md"; loading?: boolean; icon?: React.ReactNode }
>(function Button({ variant = "secondary", size = "md", loading, icon, className, children, disabled, ...rest }, ref) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" ? "h-8 px-3 text-xs" : "h-10 px-4 text-sm sm:h-9",
        variant === "primary" && "bg-navy-800 text-white hover:bg-navy-700",
        variant === "accent" && "bg-brand-500 text-white hover:bg-brand-600",
        variant === "secondary" && "border border-line bg-white text-ink hover:bg-navy-50",
        variant === "ghost" && "text-muted hover:bg-navy-50 hover:text-ink",
        variant === "danger" && "border border-red-200 bg-white text-red-700 hover:bg-red-50",
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  );
});

const field = "w-full rounded-md border border-line bg-white px-3 text-base text-ink sm:text-sm placeholder:text-muted/70 focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-100 disabled:bg-surface disabled:text-muted";

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={cx(field, "h-10 sm:h-9", className)} {...rest} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...rest }, ref) {
  return <textarea ref={ref} className={cx(field, "min-h-[72px] py-2", className)} {...rest} />;
});

export function Select({ className, children, ...rest }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cx(field, "h-10 pr-8 sm:h-9", className)} {...rest}>
      {children}
    </select>
  );
}

export function Field({ label, hint, error, children, className, required }: { label: string; hint?: string; error?: string; children: React.ReactNode; className?: string; required?: boolean }) {
  return (
    <label className={cx("block", className)}>
      <span className="mb-1 block text-xs font-medium text-navy-700">
        {label}
        {required && <span className="text-red-600"> *</span>}
      </span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-muted">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-red-600">{error}</span>}
    </label>
  );
}

export function Card({ title, actions, children, className, padded = true }: { title?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string; padded?: boolean }) {
  return (
    <section className={cx("min-w-0 rounded-xl border border-line bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]", className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-5">
          {typeof title === "string" ? <h2 className="text-sm font-semibold text-navy-800">{title}</h2> : title}
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={padded ? "p-4 sm:p-5" : ""}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-lg font-semibold text-navy-800 sm:text-xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

const STATUS_STYLE: Record<string, string> = {
  DONE: "bg-st-done text-white",
  "IN PROGRESS": "bg-st-progress text-white",
  "WAITING F/B": "bg-st-waiting text-white",
  MODIFYING: "bg-st-modifying text-white",
  HOLDING: "bg-st-holding text-white",
};
export const STATUS_VN: Record<string, string> = {
  DONE: "Hoàn thành",
  "IN PROGRESS": "Đang làm",
  "WAITING F/B": "Chờ phản hồi",
  MODIFYING: "Đang sửa",
  HOLDING: "Tạm dừng",
};
export function StatusBadge({ status }: { status: string }) {
  return <span className={cx("inline-flex whitespace-nowrap rounded px-2 py-0.5 text-[11px] font-semibold", STATUS_STYLE[status] ?? "bg-navy-100 text-navy-700")}>{status || "—"}</span>;
}

export function Badge({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "brand" | "good" | "warn" | "bad" }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
        tone === "neutral" && "bg-navy-100 text-navy-700",
        tone === "brand" && "bg-brand-100 text-brand-600",
        tone === "good" && "bg-emerald-50 text-emerald-700",
        tone === "warn" && "bg-amber-50 text-amber-800",
        tone === "bad" && "bg-red-50 text-red-700",
      )}
    >
      {children}
    </span>
  );
}

export function Drawer({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-navy-900/40" onClick={onClose} />
      <div className={cx("relative flex h-dvh w-full flex-col bg-white shadow-2xl", wide ? "max-w-3xl" : "max-w-xl")}>
        <div className="flex items-center justify-between border-b border-line px-4 py-3 sm:px-5 sm:py-4">
          <h2 className="truncate text-base font-semibold text-navy-800">{title}</h2>
          <button onClick={onClose} aria-label="Đóng" className="rounded p-1 text-muted hover:bg-navy-50 hover:text-ink">
            <X className="size-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line bg-surface px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">{footer}</div>}
      </div>
    </div>
  );
}

export function Modal({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; footer?: React.ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-navy-900/40" onClick={onClose} />
      <div className="relative max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-xl bg-white shadow-2xl">
        <div className="border-b border-line px-5 py-4">
          <h2 className="text-base font-semibold text-navy-800">{title}</h2>
        </div>
        <div className="p-5 text-sm">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line bg-surface px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Spinner({ label = "Đang tải…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted">
      <Loader2 className="size-4 animate-spin" /> {label}
    </div>
  );
}

export function ErrorBox({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
      <p>{error}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-2 font-medium underline">
          Thử lại
        </button>
      )}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-lg border border-dashed border-line px-4 py-10 text-center text-sm text-muted">{children}</div>;
}

/** Chọn nhiều giá trị dạng chip, lưu thành chuỗi "a, b, c". */
export function MultiChips({ options, value, onChange, disabled }: { options: string[]; value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const sel = value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const extra = sel.filter((s) => !options.includes(s));
  const toggle = (o: string) => {
    const next = sel.includes(o) ? sel.filter((x) => x !== o) : [...sel, o];
    onChange(next.join(", "));
  };
  return (
    <div className="flex flex-wrap gap-1.5">
      {[...options, ...extra].map((o) => {
        const on = sel.includes(o);
        return (
          <button
            type="button"
            key={o}
            disabled={disabled}
            onClick={() => toggle(o)}
            aria-pressed={on}
            className={cx(
              "rounded-full border px-2.5 py-1 text-xs transition-colors",
              on ? "border-navy-800 bg-navy-800 text-white" : "border-line bg-white text-ink hover:bg-navy-50",
            )}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}
