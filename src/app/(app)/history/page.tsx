"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, FolderClock } from "lucide-react";
import { api, errMsg } from "@/lib/client";
import { deriveWeek } from "@/lib/calc";
import type { BackupWeek } from "@/lib/types";
import { Card, Empty, ErrorBox, PageHeader, Spinner } from "@/components/ui";

export default function HistoryPage() {
  const [weeks, setWeeks] = useState<BackupWeek[] | null>(null);
  const [err, setErr] = useState("");
  const load = () => {
    setErr("");
    api<{ weeks: BackupWeek[] }>("/api/weeks")
      .then((r) => setWeeks(r.weeks))
      .catch((e) => setErr(errMsg(e)));
  };
  useEffect(load, []);

  return (
    <>
      <PageHeader title="Lịch sử tuần" subtitle="Mỗi tuần là một file backup Weekly_Report_Data_<ngày đầu tuần> trên Drive. Chỉ xem, không sửa." />
      {err ? (
        <ErrorBox error={err} onRetry={load} />
      ) : !weeks ? (
        <Spinner />
      ) : weeks.length === 0 ? (
        <Empty>Chưa có tuần nào được sao lưu. Backup được tạo khi bấm &quot;Tạo tuần mới&quot;.</Empty>
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-line">
            {weeks.map((w) => {
              // weekStart là Thứ Hai -> ngày viết giả định là Thứ Hai tuần sau để lấy nhãn tuần
              const d = w.weekStart ? new Date(`${w.weekStart}T00:00:00Z`) : null;
              const der = d ? deriveWeek(new Date(d.getTime() + 7 * 864e5).toISOString().slice(0, 10)) : null;
              return (
                <li key={w.fileId}>
                  <Link href={`/history/${w.fileId}`} className="flex items-center gap-4 px-5 py-3.5 hover:bg-surface">
                    <FolderClock className="size-5 text-navy-500" />
                    <div className="flex-1">
                      <p className="text-sm font-medium text-ink">{der?.week_label_vn ?? w.name}</p>
                      <p className="text-xs text-muted tabular">
                        {der?.period ?? ""} · {w.name}
                      </p>
                    </div>
                    <ChevronRight className="size-4 text-muted" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </>
  );
}
