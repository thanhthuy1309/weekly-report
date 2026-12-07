"use client";
import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, CheckCircle2, FileDown } from "lucide-react";
import { api, errMsg, useApp } from "@/lib/client";
import { deriveWeek, toIsoDate } from "@/lib/calc";
import { Button, Card, Field, Input, PageHeader, Spinner, cx } from "@/components/ui";
import { useToast } from "@/components/toast";

const STEPS = ["Kiểm tra", "Chọn tuần mới", "Xác nhận"];

function nextMonday(fromIso: string) {
  const d = fromIso ? new Date(`${fromIso}T00:00:00Z`) : new Date();
  const add = ((8 - d.getUTCDay()) % 7) || 7;
  return toIsoDate(new Date(d.getTime() + add * 864e5));
}

export default function NewWeekPage() {
  const { week, reload } = useApp();
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ url?: string; kept: number } | null>(null);
  const [exported, setExported] = useState(false);
  if (!week) return <Spinner />;

  const cur = deriveWeek(week.config.write_date);
  const writeDate = date || nextMonday(week.config.write_date);
  const next = deriveWeek(writeDate);
  const invalid = !next || !cur || next.week_start_iso <= cur.week_start_iso;
  const planned = week.members.filter((m) => m.active && m.leave_plan);
  const keptTasks = week.tasks.filter((t) => t.status !== "DONE");
  const removedTasks = week.tasks.length - keptTasks.length;

  const run = async () => {
    setBusy(true);
    try {
      const r = await api<{ backup: { url?: string }; warning?: string; kept: number }>("/api/weeks", { body: { write_date: writeDate } });
      setDone({ url: r.backup.url, kept: r.kept });
      toast("success", "Đã tạo tuần mới");
      if (r.warning) toast("warning", r.warning);
      await reload();
    } catch (e) {
      toast("error", errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  if (done)
    return (
      <>
        <PageHeader title="Tạo tuần mới" />
        <Card>
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <CheckCircle2 className="size-10 text-emerald-600" />
            <p className="text-base font-semibold">Đã chuyển sang {next?.week_label_vn}</p>
            <p className="text-sm text-muted">
              Dữ liệu tuần trước đã được sao lưu{done.url ? "" : " vào thư mục Backup"}. {done.kept} việc chưa hoàn thành được chuyển sang, không kèm ảnh.
            </p>
            {done.url && (
              <a href={done.url} target="_blank" rel="noreferrer" className="text-sm font-medium text-navy-700 underline">
                Mở file backup
              </a>
            )}
            <Link href="/tasks" className="mt-2">
              <Button variant="primary">Nhập công việc tuần mới</Button>
            </Link>
          </div>
        </Card>
      </>
    );

  return (
    <>
      <PageHeader title="Tạo tuần mới" subtitle="Thay cho skill reset-ai-lab: sao lưu tuần hiện tại rồi dọn dữ liệu để nhập tuần mới." />
      <ol className="mb-6 flex flex-wrap gap-2">
        {STEPS.map((s, i) => (
          <li key={s} className={cx("flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium", i === step ? "bg-navy-800 text-white" : i < step ? "bg-emerald-50 text-emerald-700" : "bg-navy-50 text-muted")}>
            <span className="tabular">{i + 1}</span> {s}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <Card title="1. Kiểm tra tuần hiện tại">
          <dl className="grid gap-4 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs text-muted">Tuần hiện tại</dt>
              <dd className="font-medium">{cur?.week_label_vn ?? "Chưa có ngày viết"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Số công việc</dt>
              <dd className="font-medium tabular">{week.tasks.length}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Ảnh trong thư mục</dt>
              <dd className="font-medium tabular">{week.images.length}</dd>
            </div>
          </dl>
          <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <p className="flex items-center gap-2 font-medium">
              <FileDown className="size-4" /> Đã xuất PPTX tuần này chưa?
            </p>
            <p className="mt-1 text-xs">Sau khi tạo tuần mới vẫn xuất lại được từ Lịch sử tuần, nhưng nên xuất và gửi trước.</p>
            <label className="mt-2 flex items-center gap-2 text-xs">
              <input type="checkbox" checked={exported} onChange={(e) => setExported(e.target.checked)} className="size-4 accent-brand-500" />
              Tôi đã xuất báo cáo tuần này (hoặc không cần)
            </label>
          </div>
          <div className="mt-6 flex justify-between">
            <Link href="/export">
              <Button>Đi tới Xuất báo cáo</Button>
            </Link>
            <Button variant="primary" disabled={!exported || !cur} onClick={() => setStep(1)} icon={<ArrowRight className="size-4" />}>
              Tiếp tục
            </Button>
          </div>
        </Card>
      )}

      {step === 1 && (
        <Card title="2. Chọn ngày viết báo cáo tuần mới">
          <div className="grid gap-6 sm:grid-cols-2">
            <Field label="Ngày viết" hint="Thường là Thứ Hai sau tuần làm việc" error={invalid ? "Tuần mới phải sau tuần hiện tại" : undefined}>
              <Input type="date" value={writeDate} onChange={(e) => setDate(e.target.value)} />
            </Field>
            {next && (
              <div className="text-sm">
                <p className="text-xs text-muted">Tuần mới</p>
                <p className="font-medium">{next.week_label_vn}</p>
                <p className="text-xs text-muted">{next.week_label_kr}</p>
                <p className="tabular text-muted">{next.period}</p>
              </div>
            )}
          </div>
          <div className="mt-6 flex justify-between">
            <Button onClick={() => setStep(0)}>Quay lại</Button>
            <Button variant="primary" disabled={invalid} onClick={() => setStep(2)} icon={<ArrowRight className="size-4" />}>
              Tiếp tục
            </Button>
          </div>
        </Card>
      )}

      {step === 2 && next && cur && (
        <Card title="3. Xác nhận">
          <ul className="space-y-2 text-sm">
            <li>
              • Sao lưu file thành <b>Weekly_Report_Data_{cur.week_start_iso}</b>, ảnh chuyển sang thư mục <b>img_{cur.week_start_iso}</b> trong Backup.
            </li>
            <li>
              • Giữ {keptTasks.length} việc chưa hoàn thành (khách, tên, thời gian, số lượng, MD, trạng thái, công cụ, AI, comment). Ảnh của các việc đó không sang tuần mới.
            </li>
            <li>• Xóa {removedTasks} việc đã hoàn thành.</li>
            <li>• Xóa Team Text, rồi ghi Nhận xét trưởng nhóm: một dòng «Hoàn thành [tên]» cho mỗi việc được giữ, và dịch tiếng Hàn.</li>
            <li>
              • Cập nhật Config sang <b>{next.week_label_vn}</b> ({next.period}).
            </li>
            <li>
              • Ngày nghỉ tuần mới lấy từ kế hoạch nghỉ:{" "}
              {planned.length ? planned.map((m) => `${m.name_vn} (${m.leave_plan})`).join(", ") : "không ai có kế hoạch nghỉ"}. Kế hoạch nghỉ được xóa.
            </li>
          </ul>
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            Không hoàn tác được trên web. Muốn khôi phục phải chép lại từ file backup trên Drive.
          </div>
          <div className="mt-6 flex justify-between">
            <Button onClick={() => setStep(1)} disabled={busy}>
              Quay lại
            </Button>
            <Button variant="accent" loading={busy} onClick={run}>
              Tạo tuần mới
            </Button>
          </div>
        </Card>
      )}
    </>
  );
}
