"use client";
import { useEffect, useState } from "react";
import { ChevronDown, ExternalLink, Pause, Play, Plus, RefreshCw, Repeat, Sparkles, Star, Trash2 } from "lucide-react";
import { api, errMsg, useApp } from "@/lib/client";
import { Badge, Button, Card, ErrorBox, Field, Input, Modal, PageHeader, Select, Spinner, cx } from "@/components/ui";
import { useToast } from "@/components/toast";

type Status = "ok" | "quota" | "invalid" | "off";
interface KeyInfo {
  id: string;
  label: string;
  masked: string;
  enabled: boolean;
  primary: boolean;
  current: boolean;
  status: Status;
  cooldownUntil: string;
  lastError: string;
  lastErrorAt: string;
  lastOkAt: string;
}
interface State {
  model: string;
  defaultModel: string;
  autoRotate: boolean;
  keys: KeyInfo[];
}

const STATUS: Record<Status, { label: string; tone: "good" | "warn" | "bad" | "neutral" }> = {
  ok: { label: "Sẵn sàng", tone: "good" },
  quota: { label: "Hết lượt", tone: "warn" },
  invalid: { label: "Lỗi khóa", tone: "bad" },
  off: { label: "Đã tắt", tone: "neutral" },
};
const fmt = (iso: string) => (iso ? new Date(iso).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" }) : "");

function KeyCard({ k, busy, onAction, onDelete }: { k: KeyInfo; busy: string; onAction: (a: "test" | "enable" | "disable" | "primary") => void; onDelete: () => void }) {
  const [showErr, setShowErr] = useState(false);
  const st = STATUS[k.status];
  return (
    <div className={cx("flex min-w-0 flex-col rounded-xl border bg-white p-4", k.current && k.status === "ok" ? "border-brand-500 ring-1 ring-brand-500/30" : "border-line")}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 truncate font-semibold text-navy-800">
            <span className="truncate">{k.label}</span>
            {k.primary && <Star className="size-4 shrink-0 fill-amber-400 text-amber-400" aria-label="Khóa chính" />}
          </p>
          <code className="mt-0.5 block truncate text-xs text-muted">{k.masked}</code>
        </div>
        <Badge tone={st.tone}>● {st.label}</Badge>
      </div>

      <div className="mt-3 space-y-1 text-xs text-muted">
        {k.current && k.status === "ok" && <p className="font-medium text-brand-600">Đang dùng</p>}
        {k.status === "quota" && k.cooldownUntil && <p>Dùng lại từ {fmt(k.cooldownUntil)}</p>}
        {k.lastOkAt && <p>Chạy tốt lần cuối: {fmt(k.lastOkAt)}</p>}
        {k.lastError && !(k.lastOkAt && k.lastErrorAt && k.lastOkAt > k.lastErrorAt) && (
          <div>
            <button type="button" onClick={() => setShowErr((x) => !x)} className="inline-flex items-center gap-1 text-left hover:text-ink">
              Lỗi cuối ({fmt(k.lastErrorAt)}) <ChevronDown className={cx("size-3 transition-transform", showErr && "rotate-180")} />
            </button>
            <p className={cx("mt-0.5 break-words text-red-700", !showErr && "line-clamp-2")}>{k.lastError}</p>
          </div>
        )}
      </div>

      <div className="mt-auto grid grid-cols-2 gap-2 pt-4 [&>button]:whitespace-nowrap [&>button]:px-2">
        <Button size="sm" icon={<RefreshCw className="size-3.5" />} loading={busy === "test"} disabled={!!busy} onClick={() => onAction("test")}>
          Kiểm tra
        </Button>
        {k.enabled ? (
          <Button size="sm" icon={<Pause className="size-3.5" />} loading={busy === "disable"} disabled={!!busy} onClick={() => onAction("disable")}>
            Tắt
          </Button>
        ) : (
          <Button size="sm" icon={<Play className="size-3.5" />} loading={busy === "enable"} disabled={!!busy} onClick={() => onAction("enable")}>
            Bật
          </Button>
        )}
        <Button size="sm" icon={<Star className="size-3.5" />} loading={busy === "primary"} disabled={!!busy || k.primary} onClick={() => onAction("primary")} title="Đặt làm khóa chính">
          Chính
        </Button>
        <Button size="sm" variant="danger" icon={<Trash2 className="size-3.5" />} disabled={!!busy} onClick={onDelete}>
          Xóa
        </Button>
      </div>
    </div>
  );
}

export default function AiSettingsPage() {
  const { me } = useApp();
  const toast = useToast();
  const [s, setS] = useState<State | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState<Record<string, string>>({});
  const [models, setModels] = useState<string[]>([]);
  const [customModel, setCustomModel] = useState<string | null>(null); // đang gõ tên model khác
  const [modelsErr, setModelsErr] = useState("");
  const [label, setLabel] = useState("");
  const [key, setKey] = useState("");
  const [adding, setAdding] = useState(false);
  const [del, setDel] = useState<KeyInfo | null>(null);

  const load = async () => {
    setErr("");
    try {
      const r = await api<State>("/api/ai-settings");
      setS(r);
    } catch (e) {
      setErr(errMsg(e));
    }
  };
  const loadModels = async () => {
    try {
      const r = await api<{ models: string[]; error?: string }>("/api/ai-settings/models");
      setModels(r.models);
      setModelsErr(r.models.length ? "" : (r.error ?? ""));
    } catch (e) {
      setModelsErr(errMsg(e));
    }
  };
  useEffect(() => {
    load();
    loadModels();
  }, []);

  if (me.role !== "admin") return <ErrorBox error="Chỉ Admin được xem trang này." />;
  if (err) return <ErrorBox error={err} onRetry={load} />;
  if (!s) return <Spinner />;

  const ready = s.keys.filter((k) => k.status === "ok").length;
  const setBusyKey = (id: string, v: string) => setBusy((b) => ({ ...b, [id]: v }));

  const saveConfig = async (body: { model?: string; autoRotate?: boolean }, msg: string) => {
    setBusyKey("_cfg", "1");
    try {
      await api("/api/ai-settings", { method: "PUT", body });
      toast("success", msg);
      await load();
    } catch (e) {
      toast("error", errMsg(e));
    } finally {
      setBusyKey("_cfg", "");
    }
  };

  const action = async (k: KeyInfo, a: "test" | "enable" | "disable" | "primary") => {
    setBusyKey(k.id, a);
    try {
      const r = await api<{ sample?: string; models?: string[] }>(`/api/ai-settings/keys/${k.id}`, { method: "PATCH", body: { action: a } });
      if (a === "test") {
        if (r.models?.length) setModels(r.models);
        toast("success", `${k.label}: kết nối được. Dịch thử → ${r.sample}`);
      }
    } catch (e) {
      toast("error", `${k.label}: ${errMsg(e)}`);
    } finally {
      setBusyKey(k.id, "");
      await load();
    }
  };

  const add = async () => {
    setAdding(true);
    try {
      const r = await api<{ warning?: string; sample?: string; models?: string[] }>("/api/ai-settings/keys", { body: { label, apiKey: key } });
      if (r.models?.length) setModels(r.models);
      if (r.warning) toast("warning", r.warning);
      else toast("success", `Đã thêm khóa "${label}". Dịch thử → ${r.sample}`);
      setLabel("");
      setKey("");
      await load();
    } catch (e) {
      toast("error", errMsg(e));
    } finally {
      setAdding(false);
    }
  };

  const remove = async () => {
    if (!del) return;
    setBusyKey(del.id, "delete");
    try {
      await api(`/api/ai-settings/keys/${del.id}`, { method: "DELETE" });
      toast("success", `Đã xóa khóa "${del.label}"`);
      setDel(null);
      await load();
    } catch (e) {
      toast("error", errMsg(e));
    } finally {
      setBusyKey(del.id, "");
    }
  };

  const modelOptions = [...new Set([s.defaultModel, s.model, ...models])];
  const chooseModel = (m: string) => {
    if (m && m !== s.model) void saveConfig({ model: m }, `Đã chuyển sang model ${m}. Bấm Kiểm tra ở một khóa để thử.`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tài khoản AI"
        subtitle="Google Gemini dùng để tự dịch khi lưu: ô KR trống, tên công việc sang tiếng Anh, AI uses và Comment thành “KR / VN”."
      />

      <Card
        title={
          <span className="flex items-center gap-2 text-sm font-semibold text-navy-800">
            <Sparkles className="size-4 text-brand-500" /> Gemini: nhiều khóa
          </span>
        }
      >
        <p className="text-sm text-muted">
          Mỗi tài khoản Google miễn phí có hạn mức riêng mỗi phút / mỗi ngày. Khi bật <b>Tự xoay vòng</b>, web dùng khóa hiện tại tới khi hết lượt rồi tự chuyển sang khóa kế
          tiếp; khóa hết lượt nghỉ tới 0h giờ Mỹ (giờ Google reset). Tắt thì chỉ dùng khóa chính ★.{" "}
          <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-navy-700 underline">
            Lấy khóa tại aistudio.google.com/apikey <ExternalLink className="size-3" />
          </a>
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Badge tone={ready ? "good" : "warn"}>
            {ready}/{s.keys.length} khóa sẵn sàng
          </Badge>
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              className="size-4 accent-brand-500"
              checked={s.autoRotate}
              disabled={!!busy._cfg}
              onChange={(e) => saveConfig({ autoRotate: e.target.checked }, e.target.checked ? "Đã bật tự xoay vòng" : "Đã tắt tự xoay vòng")}
            />
            <Repeat className="size-4 text-muted" /> Tự xoay vòng
          </label>
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:ml-auto sm:max-w-md sm:flex-none">
            <span className="shrink-0 text-sm text-muted">Model</span>
            {customModel === null ? (
              <Select
                value={s.model}
                disabled={!!busy._cfg}
                onChange={(e) => (e.target.value === "__custom" ? setCustomModel("") : chooseModel(e.target.value))}
                className="min-w-0"
                aria-label="Chọn model Gemini"
              >
                {modelOptions.map((m) => (
                  <option key={m} value={m}>
                    {m}
                    {m === s.defaultModel ? " (mặc định)" : ""}
                  </option>
                ))}
                <option value="__custom">Nhập tên khác…</option>
              </Select>
            ) : (
              <>
                <Input autoFocus value={customModel} onChange={(e) => setCustomModel(e.target.value.trim())} placeholder="vd gemini-3.5-flash-lite" maxLength={80} className="min-w-0" />
                <Button
                  size="sm"
                  disabled={!customModel || !!busy._cfg}
                  onClick={() => {
                    chooseModel(customModel);
                    setCustomModel(null);
                  }}
                >
                  Lưu
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setCustomModel(null)}>
                  Hủy
                </Button>
              </>
            )}
          </div>
        </div>
        <p className="mt-1 text-xs text-muted">
          Chọn là lưu luôn. Mặc định <code>{s.defaultModel}</code> (luôn trỏ tới bản Flash mới nhất); model đó quá tải thì thử bản <code>…flash-lite…</code>.
          {models.length > 0 && ` Khóa của bạn dùng được ${models.length} model.`}
          {modelsErr && <span className="text-amber-700"> Chưa tải được danh sách model: {modelsErr}</span>}
        </p>

        {s.keys.length > 0 ? (
          <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {s.keys.map((k) => (
              <KeyCard key={k.id} k={k} busy={busy[k.id] ?? ""} onAction={(a) => action(k, a)} onDelete={() => setDel(k)} />
            ))}
          </div>
        ) : (
          <p className="mt-5 rounded-lg border border-dashed border-line bg-surface p-6 text-center text-sm text-muted">Chưa có khóa nào. Thêm khóa đầu tiên ở dưới.</p>
        )}

        <form
          className="mt-6 grid gap-3 border-t border-line pt-5 sm:grid-cols-[1fr_2fr_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            if (label.trim() && key.trim()) void add();
          }}
        >
          <Field label="Tên gợi nhớ">
            <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="VD: Gmail thứ 2" maxLength={60} />
          </Field>
          <Field label="Khóa Gemini">
            <Input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value.trim())} placeholder="Dán khóa AIza… hoặc AQ.…" maxLength={300} />
          </Field>
          <Button type="submit" variant="accent" icon={<Plus className="size-4" />} loading={adding} disabled={!label.trim() || !key.trim()}>
            Thêm khóa
          </Button>
        </form>
        <p className="mt-2 text-xs text-muted">Khóa được gọi thử trước khi lưu, rồi mã hóa (AES-256-GCM) trong sheet ẩn. Web không hiện lại khóa đầy đủ.</p>
      </Card>

      <Modal
        open={!!del}
        onClose={() => setDel(null)}
        title={`Xóa khóa "${del?.label ?? ""}"?`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDel(null)}>
              Hủy
            </Button>
            <Button variant="danger" loading={!!del && busy[del.id] === "delete"} onClick={remove}>
              Xóa
            </Button>
          </>
        }
      >
        Khóa bị xóa khỏi web. Khóa vẫn còn hiệu lực trên Google: muốn vô hiệu hẳn thì xóa thêm ở aistudio.google.com/apikey.
        {del?.primary && " Đây là khóa chính, khóa đầu tiên còn lại sẽ thành khóa chính."}
      </Modal>
    </div>
  );
}
