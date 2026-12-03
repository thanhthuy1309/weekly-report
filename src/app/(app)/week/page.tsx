"use client";
import { useEffect, useState } from "react";
import { api, errMsg, useApp } from "@/lib/client";
import { deriveWeek } from "@/lib/calc";
import { Button, Card, Field, Input, PageHeader, Spinner } from "@/components/ui";
import { TranslateButton } from "@/components/TranslateButton";
import { useToast } from "@/components/toast";

export default function WeekConfigPage() {
  const { week, reload } = useApp();
  const toast = useToast();
  const [f, setF] = useState({ team_name_kr: "", team_name_vn: "", writer: "", write_date: "", standard_md: 5 });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (week) {
      const c = week.config;
      setF({ team_name_kr: c.team_name_kr, team_name_vn: c.team_name_vn, writer: c.writer, write_date: c.write_date, standard_md: c.standard_md || 5 });
    }
  }, [week]);
  if (!week) return <Spinner />;
  const der = deriveWeek(f.write_date);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  const save = async () => {
    setBusy(true);
    try {
      const r = await api<{ warning?: string }>("/api/config", { method: "PUT", body: f });
      toast("success", "Đã lưu thông tin tuần");
      if (r.warning) toast("warning", r.warning);
      await reload();
    } catch (e) {
      toast("error", errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Thông tin tuần" subtitle="Tương ứng sheet Config. Nhãn tuần và khoảng ngày tự tính từ ngày viết." />
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <Card title="Cấu hình">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tên team (VN)">
              <Input value={f.team_name_vn} onChange={(e) => set("team_name_vn", e.target.value)} />
            </Field>
            <Field label="Tên team (KR)">
              <div className="flex gap-2">
                <Input value={f.team_name_kr} onChange={(e) => set("team_name_kr", e.target.value)} />
                <TranslateButton label="Dịch" text={f.team_name_vn} onDone={(kr) => set("team_name_kr", kr)} />
              </div>
            </Field>
            <Field label="Người viết" hint="Hiện trên slide Team Summary">
              <Input value={f.writer} onChange={(e) => set("writer", e.target.value)} />
            </Field>
            <Field label="Ngày viết báo cáo" hint="Viết vào Thứ Hai → tính là tuần trước">
              <Input type="date" value={f.write_date} onChange={(e) => set("write_date", e.target.value)} />
            </Field>
            <Field label="Số MD chuẩn / tuần" hint="MD khả dụng = số này − ngày nghỉ">
              <Input type="number" min={0} max={7} step={0.5} value={f.standard_md} onChange={(e) => set("standard_md", Number(e.target.value))} />
            </Field>
          </div>
          <div className="mt-6 flex justify-end">
            <Button variant="primary" loading={busy} onClick={save} disabled={!der}>
              Lưu
            </Button>
          </div>
        </Card>
        <Card title="Xem trước (tự tính)">
          {der ? (
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-xs text-muted">Nhãn tuần (KR)</dt>
                <dd className="font-medium">{der.week_label_kr}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Nhãn tuần (VN)</dt>
                <dd className="font-medium">{der.week_label_vn}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Khoảng ngày</dt>
                <dd className="font-medium tabular">{der.period}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Tên file PPTX</dt>
                <dd className="font-mono text-xs">Weekly_Report_AEM_{f.write_date}.pptx</dd>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-muted">Chọn ngày viết để xem nhãn tuần.</p>
          )}
        </Card>
      </div>
    </>
  );
}
