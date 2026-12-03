"use client";
import { useState } from "react";
import { Languages } from "lucide-react";
import { api, errMsg } from "@/lib/client";
import { useToast } from "./toast";
import { Button } from "./ui";

export async function translate(texts: string[]): Promise<string[]> {
  const r = await api<{ texts: string[] }>("/api/translate", { body: { texts } });
  return r.texts;
}

/** Nút "Dịch sang KR": dịch text VN rồi gọi onDone để điền vào ô KR (người dùng sửa lại được). */
export function TranslateButton({ text, onDone, label = "Dịch sang KR", disabled }: { text: string; onDone: (kr: string) => void; label?: string; disabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      loading={busy}
      disabled={disabled || !text.trim()}
      icon={<Languages className="size-3.5" />}
      onClick={async () => {
        setBusy(true);
        try {
          const [kr] = await translate([text]);
          onDone(kr);
        } catch (e) {
          toast("error", errMsg(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      {label}
    </Button>
  );
}
