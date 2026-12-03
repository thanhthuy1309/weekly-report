"use client";
import { useEffect, useState } from "react";
import { KeyRound, PlugZap, Save, Trash2 } from "lucide-react";
import { api, errMsg, useApp } from "@/lib/client";
import { Badge, Button, Card, ErrorBox, Field, Input, Modal, PageHeader, Spinner } from "@/components/ui";
import { useToast } from "@/components/toast";

interface Info {
  configured: boolean;
  masked: string;
  model: string;
  defaultModel: string;
  updatedAt: string;
  updatedBy: string;
}

export default function AiSettingsPage() {
  const { me } = useApp();
  const toast = useToast();
  const [info, setInfo] = useState<Info | null>(null);
  const [err, setErr] = useState("");
  const [key, setKey] = useState("");
  const [model, setModel] = useState("");
  const [models, setModels] = useState<string[]>([]);
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<"" | "save" | "test" | "clear">("");
  const [confirmClear, setConfirmClear] = useState(false);

  const load = async () => {
    setErr("");
    try {
      const r = await api<Info>("/api/ai-settings");
      setInfo(r);
      setModel(r.model);
    } catch (e) {
      setErr(errMsg(e));
    }
  };
  useEffect(() => {
    load();
  }, []);

  if (me.role !== "admin") return <ErrorBox error="Chỉ Admin được xem trang này." />;
  if (err) return <ErrorBox error={err} onRetry={load} />;
  if (!info) return <Spinner />;

  const runTest = async () => {
    setBusy("test");
    setTest(null);
    try {
      const r = await api<{ models: string[]; sample: string }>("/api/ai-settings", { body: { model, apiKey: key } });
      setModels(r.models);
      setTest({ ok: true, text: `Kết nối được. Dịch thử "Hoàn thành component header" → ${r.sample}` });
    } catch (e) {
      setTest({ ok: false, text: errMsg(e) });
    } finally {
      setBusy("");
    }
  };

  const save = async (clearKey = false) => {
    setBusy(clearKey ? "clear" : "save");
    try {
      await api("/api/ai-settings", { method: "PUT", body: { model, apiKey: clearKey ? "" : key, clearKey } });
      toast("success", clearKey ? "Đã xóa API key" : "Đã lưu cấu hình Gemini");
      setKey("");
      setConfirmClear(false);
      await load();
    } catch (e) {
      toast("error", errMsg(e));
    } finally {
      setBusy("");
    }
  };

  const modelOptions = [...new Set([info.defaultModel, info.model, ...models])];

  return (
    <div className="space-y-6">
      <PageHeader title="Tài khoản AI" subtitle="Google Gemini dùng để tự dịch khi lưu: ô KR trống, tên công việc sang tiếng Anh, AI uses và Comment thành “KR / VN”." />

      <Card
        title={
          <span className="flex items-center gap-2">
            <KeyRound className="size-4" /> Google Gemini
          </span>
        }
        actions={info.configured ? <Badge tone="good">Đã cấu hình</Badge> : <Badge tone="warn">Chưa có key</Badge>}
      >
        <div className="grid max-w-2xl gap-4">
          {info.configured && (
            <p className="text-sm text-muted">
              Key hiện tại: <code className="rounded bg-surface px-1.5 py-0.5 text-ink">{info.masked}</code>
              {info.updatedAt && (
                <>
                  {" "}
                  · cập nhật {new Date(info.updatedAt).toLocaleString("vi-VN")}
                  {info.updatedBy && ` bởi ${info.updatedBy}`}
                </>
              )}
            </p>
          )}
          <Field
            label={info.configured ? "Đổi API key" : "API key"}
            hint="Lấy ở Google AI Studio › Get API key. Key được mã hóa trước khi lưu, không hiện lại đầy đủ."
          >
            <Input
              type="password"
              autoComplete="off"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder={info.configured ? "Để trống = giữ key hiện tại" : "AIza…"}
              maxLength={200}
            />
          </Field>
          <Field label="Model" hint={`Mặc định ${info.defaultModel} (luôn trỏ tới bản Flash mới nhất). Bấm "Kiểm tra kết nối" để tải danh sách model của key.`}>
            <Input list="gemini-models" value={model} onChange={(e) => setModel(e.target.value.trim())} maxLength={80} />
            <datalist id="gemini-models">
              {modelOptions.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </Field>

          {test && (
            <div className={`rounded-lg border p-3 text-sm ${test.ok ? "border-green-200 bg-green-50 text-green-800" : "border-red-200 bg-red-50 text-red-800"}`}>
              {test.text}
              {test.ok && models.length > 0 && <p className="mt-1 text-xs opacity-80">Tìm thấy {models.length} model Gemini, chọn ở ô Model.</p>}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" icon={<PlugZap className="size-4" />} loading={busy === "test"} disabled={!!busy || !model || (!key && !info.configured)} onClick={runTest}>
              Kiểm tra kết nối
            </Button>
            <Button icon={<Save className="size-4" />} loading={busy === "save"} disabled={!!busy || !model || (!key && !info.configured && model === info.model)} onClick={() => save()}>
              Lưu
            </Button>
            {info.configured && (
              <Button variant="danger" className="ml-auto" icon={<Trash2 className="size-4" />} disabled={!!busy} onClick={() => setConfirmClear(true)}>
                Xóa key
              </Button>
            )}
          </div>
        </div>
      </Card>

      <Modal
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        title="Xóa Gemini API key?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmClear(false)}>
              Hủy
            </Button>
            <Button variant="danger" loading={busy === "clear"} onClick={() => save(true)}>
              Xóa
            </Button>
          </>
        }
      >
        Sau khi xóa, web vẫn lưu dữ liệu bình thường nhưng không tự dịch nữa.
      </Modal>
    </div>
  );
}
