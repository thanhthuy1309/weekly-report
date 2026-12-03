"use client";
import { useState } from "react";
import { CloudUpload, Download, FileDown } from "lucide-react";
import { api, errMsg, uploadToAppsScript } from "@/lib/client";
import type { WeekData } from "@/lib/types";
import { Button } from "./ui";
import { useToast } from "./toast";

const PPTX_MIME = "application/vnd.openxmlformats-officedocument.presentationml.presentation";

function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Dựng PPTX trong trình duyệt, tải xuống và (tùy chọn) upload lên Drive. */
export function ExportPanel({ week, allowUpload, onDone }: { week: WeekData; allowUpload: boolean; onDone?: () => void }) {
  const toast = useToast();
  const [progress, setProgress] = useState("");
  const [busy, setBusy] = useState(false);
  const [upload, setUpload] = useState(allowUpload);
  const [result, setResult] = useState<{ url?: string; fileName: string } | null>(null);

  const run = async () => {
    setBusy(true);
    setResult(null);
    try {
      setProgress("Đang tải thư viện PPTX…");
      const { buildPptx } = await import("@/lib/pptx"); // tách bundle: chỉ tải khi bấm
      const { blob, fileName, slideCount } = await buildPptx(week, setProgress);
      download(blob, fileName);
      let url: string | undefined;
      if (upload && allowUpload) {
        setProgress("Đang upload lên Drive…");
        const t = await api<{ url: string; ticket: string }>("/api/export", { body: { stage: "ticket", fileName } });
        const up = await uploadToAppsScript(t.url, t.ticket, blob, PPTX_MIME);
        url = up.url;
        await api("/api/export", { body: { stage: "log", fileName, fileId: up.fileId ?? "", url: up.url ?? "", slideCount } });
      }
      setResult({ url, fileName });
      toast("success", `Đã tạo ${fileName} (${slideCount} slide)`);
      onDone?.();
    } catch (e) {
      toast("error", errMsg(e));
    } finally {
      setBusy(false);
      setProgress("");
    }
  };

  return (
    <div className="space-y-4">
      {allowUpload && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={upload} onChange={(e) => setUpload(e.target.checked)} className="size-4 accent-brand-500" />
          <CloudUpload className="size-4 text-muted" /> Upload lên thư mục báo cáo trên Drive (ghi đè file cùng tên)
        </label>
      )}
      <Button variant="accent" icon={<FileDown className="size-4" />} loading={busy} onClick={run}>
        Xuất PPTX
      </Button>
      {progress && <p className="text-sm text-muted">{progress}</p>}
      {result && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          <p className="flex items-center gap-2">
            <Download className="size-4" /> Đã tải xuống {result.fileName}
          </p>
          {result.url && (
            <a href={result.url} target="_blank" rel="noreferrer" className="mt-1 block font-medium underline">
              Mở file trên Google Drive
            </a>
          )}
        </div>
      )}
    </div>
  );
}
