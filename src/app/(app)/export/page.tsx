"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, ExternalLink } from "lucide-react";
import { api, useApp } from "@/lib/client";
import { computeWarnings, normImageKey } from "@/lib/calc";
import { planSlides } from "@/lib/pptx";
import { Card, PageHeader, Spinner } from "@/components/ui";
import { ExportPanel } from "@/components/ExportPanel";

interface LogRow {
  exported_at: string;
  user_id: string;
  file_name: string;
  drive_url: string;
  slide_count: number;
}

export default function ExportPage() {
  const { week } = useApp();
  const [log, setLog] = useState<LogRow[] | null>(null);
  const loadLog = useCallback(() => {
    api<{ log: LogRow[] }>("/api/export")
      .then((r) => setLog(r.log))
      .catch(() => setLog([]));
  }, []);
  useEffect(loadLog, [loadLog]);

  const slides = useMemo(() => (week ? planSlides(week) : []), [week]);
  const warnings = useMemo(
    () =>
      week
        ? computeWarnings({
            members: week.members,
            tasks: week.tasks,
            aiUsages: week.aiUsages,
            teamText: week.teamText,
            imageKeys: new Set(week.images.map((i) => normImageKey(i.name))),
            imageIds: new Set(week.images.map((i) => i.id)),
          }).filter((w) => w.level !== "info")
        : [],
    [week],
  );
  if (!week) return <Spinner />;

  return (
    <>
      <PageHeader title="Xuất báo cáo" subtitle="Tạo file PowerPoint cùng bố cục với generate_report.py. File được dựng ngay trên trình duyệt." />
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Card title="Xuất PPTX">
            {warnings.length > 0 && (
              <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                <p className="flex items-center gap-2 font-medium">
                  <AlertTriangle className="size-4" /> {warnings.length} cảnh báo. Vẫn xuất được, nhưng nên xử lý trước:
                </p>
                <ul className="mt-2 list-disc space-y-0.5 pl-6 text-xs">
                  {warnings.slice(0, 8).map((w, i) => (
                    <li key={i}>{w.text}</li>
                  ))}
                  {warnings.length > 8 && <li>… và {warnings.length - 8} cảnh báo khác (xem Dashboard)</li>}
                </ul>
              </div>
            )}
            <ExportPanel week={week} allowUpload onDone={loadLog} />
          </Card>
          <Card title="Lịch sử xuất" padded={false}>
            {!log ? (
              <Spinner />
            ) : log.length === 0 ? (
              <p className="p-5 text-sm text-muted">Chưa có lần upload nào.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line bg-surface text-left text-xs text-muted">
                    <th className="px-5 py-2 font-medium">Thời gian</th>
                    <th className="px-3 py-2 font-medium">File</th>
                    <th className="px-3 py-2 text-right font-medium">Slide</th>
                    <th className="px-5 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {log.map((l, i) => (
                    <tr key={i} className="border-b border-line last:border-0">
                      <td className="px-5 py-2.5 text-muted tabular">{l.exported_at.replace("T", " ").slice(0, 16)}</td>
                      <td className="px-3 py-2.5">{l.file_name}</td>
                      <td className="px-3 py-2.5 text-right tabular">{l.slide_count}</td>
                      <td className="px-5 py-2.5 text-right">
                        {l.drive_url && (
                          <a href={l.drive_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-navy-700 hover:underline">
                            Mở <ExternalLink className="size-3" />
                          </a>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
        <Card title={`Cấu trúc file (${slides.length} slide)`}>
          <ol className="space-y-1.5 text-sm">
            {slides.map((s, i) => (
              <li key={i} className="flex gap-3">
                <span className="w-6 shrink-0 text-right text-muted tabular">{i + 1}</span>
                <span>{s}</span>
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </>
  );
}
