"use client";
import Link from "next/link";
import { FileDown, Plus } from "lucide-react";
import { useApp, isManager } from "@/lib/client";
import { WeekDashboard } from "@/components/WeekDashboard";
import { Button, PageHeader, Spinner } from "@/components/ui";

export default function DashboardPage() {
  const { week, me } = useApp();
  if (!week) return <Spinner />;
  return (
    <>
      <PageHeader
        title={`Dashboard · ${week.config.week_label_vn || "Tuần hiện tại"}`}
        subtitle={
          <>
            {week.config.week_label_kr} · {week.config.period}
            {week.config.writer && ` · Người viết: ${week.config.writer}`}
          </>
        }
        actions={
          <>
            <Link href="/tasks?new=1">
              <Button variant="secondary" icon={<Plus className="size-4" />}>
                Thêm công việc
              </Button>
            </Link>
            {isManager(me) && (
              <Link href="/export">
                <Button variant="accent" icon={<FileDown className="size-4" />}>
                  Xuất PPTX
                </Button>
              </Link>
            )}
          </>
        }
      />
      <WeekDashboard week={week} />
    </>
  );
}
