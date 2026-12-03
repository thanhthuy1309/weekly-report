"use client";
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Lock } from "lucide-react";
import { api, errMsg, isManager, useApp } from "@/lib/client";
import type { WeekData } from "@/lib/types";
import { Badge, Card, ErrorBox, PageHeader, Spinner } from "@/components/ui";
import { WeekDashboard } from "@/components/WeekDashboard";
import { TaskTable } from "@/components/TaskTable";
import { ExportPanel } from "@/components/ExportPanel";

export default function HistoryWeekPage({ params }: { params: Promise<{ fileId: string }> }) {
  const { fileId } = use(params);
  const { me } = useApp();
  const [week, setWeek] = useState<WeekData | null>(null);
  const [err, setErr] = useState("");
  const load = () => {
    setErr("");
    api<WeekData>(`/api/week?file=${encodeURIComponent(fileId)}`)
      .then(setWeek)
      .catch((e) => setErr(errMsg(e)));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(load, [fileId]);

  return (
    <>
      <Link href="/history" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> Lịch sử tuần
      </Link>
      {err ? (
        <ErrorBox error={err} onRetry={load} />
      ) : !week ? (
        <Spinner />
      ) : (
        <>
          <PageHeader
            title={week.config.week_label_vn || "Tuần đã lưu"}
            subtitle={
              <span className="inline-flex items-center gap-2">
                <span className="tabular">{week.config.period}</span>
                <Badge>
                  <Lock className="size-3" /> Chỉ xem
                </Badge>
              </span>
            }
          />
          <div className="space-y-6">
            <WeekDashboard week={week} />
            {isManager(me) && (
              <Card title="Xuất lại PPTX tuần này">
                <ExportPanel week={week} allowUpload={false} />
              </Card>
            )}
            <Card title="Công việc">
              <TaskTable week={week} tasks={week.tasks} />
            </Card>
          </div>
        </>
      )}
    </>
  );
}
