"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import imageCompression from "browser-image-compression";
import { ImageUp, Trash2 } from "lucide-react";
import { ApiError, api, canEdit, errMsg, isManager, uploadToAppsScript, useApp } from "@/lib/client";
import { activeMembers, isAiUsed, mdDays, periodText, resolveImageId } from "@/lib/calc";
import { QUARTERS, QUARTER_NAME, ROADMAP_ITEMS, ROADMAP_STATUS_VN, formatDue, isSubId, linkedItem, ownerName, quarterOf, type RoadmapData, type RoadmapStatus, type SubItem } from "@/lib/roadmap";
import { HOURS_PER_MD, WORK_TYPES, WORK_TYPE_INFO, NO_MEASURE, YES_NO, earlierMd, isWorkType, suggestAiAllowed, weekStartOf, type MeasureEntry } from "@/lib/measure";
import { DAY_CODES, STATUSES, type Task, type WeekData } from "@/lib/types";
import { Badge, Button, Drawer, Field, Input, Modal, MultiChips, STATUS_VN, Select, Textarea, cx } from "./ui";
import { useToast } from "./toast";

interface FormState {
  member_id: string;
  client: string;
  task_name: string;
  start: string;
  end: string;
  qty: number;
  md: number;
  ai_effect_md: number;
  status: string;
  tools: string;
  ai_area: string;
  ai_uses: string;
  highlight: boolean;
  comment: string;
  roadmap_id: string;
  work_type: string;
  ai_allowed: string;
  rework: number;
}

interface SaveResult {
  row_id?: string;
  warning?: string;
  roadmap?: { changed?: RoadmapStatus; warning?: string };
  measure_warning?: string;
}

function initial(task: Task | null, memberId: string): FormState {
  if (task)
    return {
      member_id: task.member_id,
      client: task.client,
      task_name: task.task_name,
      start: task.start || "T2",
      end: task.end || task.start || "T2",
      qty: task.qty,
      md: task.md,
      ai_effect_md: task.ai_effect_md,
      status: task.status || "IN PROGRESS",
      tools: task.tools,
      ai_area: task.ai_area,
      ai_uses: task.ai_uses,
      highlight: task.highlight,
      comment: task.comment,
      roadmap_id: linkedItem(task.roadmap_id) ? task.roadmap_id : "",
      work_type: task.work_type,
      ai_allowed: task.ai_allowed,
      rework: task.rework,
    };
  return { member_id: memberId, client: "", task_name: "", start: "T2", end: "T2", qty: 1, md: 1, ai_effect_md: 0, status: "IN PROGRESS", tools: "", ai_area: "", ai_uses: "", highlight: false, comment: "", roadmap_id: "", work_type: "", ai_allowed: "", rework: 0 };
}

export function TaskDrawer({ open, task, week, onClose, onSaved }: { open: boolean; task: Task | null; week: WeekData; onClose: () => void; onSaved: (rowId?: string) => Promise<void> }) {
  const { me } = useApp();
  const toast = useToast();
  const members = activeMembers(week.members);
  const defaultMember = me.member_id && members.some((m) => m.member_id === me.member_id) ? me.member_id : (members[0]?.member_id ?? "");
  const [f, setF] = useState<FormState>(() => initial(task, defaultMember));
  const [mdTouched, setMdTouched] = useState(!!task);
  const [tab, setTab] = useState<"info" | "image">("info");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [confirmDel, setConfirmDel] = useState(false);
  const [uploading, setUploading] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  // Thả file lệch ra ngoài vùng ảnh thì trình duyệt sẽ mở file và rời trang: chặn khi đang ở tab Ảnh
  useEffect(() => {
    if (!open || tab !== "image") return;
    const stop = (e: DragEvent) => e.preventDefault();
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    return () => {
      window.removeEventListener("dragover", stop);
      window.removeEventListener("drop", stop);
    };
  }, [open, tab]);

  const justCreated = useRef(false);
  const keepForm = useRef(false); // xung đột: tải bản mới nhưng giữ nội dung đang nhập
  useEffect(() => {
    if (!open) {
      keepForm.current = false;
      return;
    }
    if (keepForm.current) {
      keepForm.current = false;
      return;
    }
    setF(initial(task, defaultMember));
    setMdTouched(!!task);
    if (justCreated.current) {
      justCreated.current = false;
      setTab("image"); // vừa thêm xong -> chuyển sang upload ảnh
    } else setTab("info");
    setErr("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, task?.row_id, task?.updated_at]);

  // Mục con của lộ trình do thành viên tự thêm nên phải tải. Lỗi thì vẫn chọn được việc cha.
  const [subs, setSubs] = useState<SubItem[] | null>(null);
  const [measures, setMeasures] = useState<MeasureEntry[]>([]); // để gợi ý và cộng dồn MD các tuần trước
  useEffect(() => {
    if (!open) return;
    let live = true;
    api<{ entries: MeasureEntry[] }>("/api/measure")
      .then((d) => live && setMeasures(d.entries))
      .catch(() => {});
    api<RoadmapData>("/api/roadmap")
      .then((d) => live && setSubs(d.subs))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [open]);
  const linkedSub = subs?.find((s) => s.id === f.roadmap_id);
  const parentHasSubs = !!subs?.some((s) => s.item_id === f.roadmap_id);

  const workType = isWorkType(f.work_type) ? f.work_type : null;
  const mdBefore = task ? earlierMd(measures.find((m) => m.task_row_id === task.row_id)?.md_weeks ?? {}, weekStartOf(week)) : 0;
  const aiAllowed = f.ai_allowed || suggestAiAllowed(measures, f.client);

  const editable = task ? canEdit(me, task.member_id) : true;
  const memberOptions = isManager(me) ? members : members.filter((m) => m.member_id === me.member_id);
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((x) => ({ ...x, [k]: v }));
  const setDay = (k: "start" | "end", v: string) => {
    setF((x) => {
      const n = { ...x, [k]: v };
      if (k === "start" && DAY_CODES.indexOf(n.end as never) < DAY_CODES.indexOf(v as never)) n.end = v;
      if (!mdTouched) n.md = mdDays(n.start, n.end);
      return n;
    });
  };
  const aiUsed = isAiUsed(f.tools, week.lists.ai_tools);
  const imageId = task ? resolveImageId(task, week) : null;
  const toolOptions = useMemo(() => [...week.lists.aem_tools, ...week.lists.ai_tools], [week]);

  const notify = (r: SaveResult) => {
    if (r.warning) toast("warning", r.warning);
    if (r.roadmap?.warning) toast("warning", r.roadmap.warning);
    if (r.measure_warning) toast("warning", r.measure_warning);
    if (r.roadmap?.changed) toast("info", `Lộ trình AI: «${linkedSub?.title ?? linkedItem(f.roadmap_id)?.title}» chuyển sang ${ROADMAP_STATUS_VN[r.roadmap.changed]}`);
  };

  const save = async () => {
    setErr("");
    if (!f.task_name.trim()) {
      setTab("info");
      return setErr("Tên công việc bắt buộc");
    }
    if (!f.member_id) return setErr("Chọn thành viên");
    const invalid = !f.work_type
      ? "Chọn Loại việc ở nhóm Số đo (việc không thuộc 5 loại thì chọn Không đo)"
      : !workType
        ? ""
        : !aiAllowed
          ? "Chọn dự án có cho phép AI hay không ở nhóm Số đo"
          : f.status === "DONE" && !(f.qty > 0 && f.md + mdBefore > 0)
            ? "Việc có đo khi DONE cần Số lượng và MD lớn hơn 0"
            : "";
    if (invalid) {
      setTab("info");
      return setErr(invalid);
    }
    setBusy(true);
    try {
      const payload = { task: { ...f, task_name: f.task_name.trim(), ai_allowed: workType ? aiAllowed : "" } };
      if (task) {
        const r = await api<SaveResult>(`/api/tasks/${task.row_id}`, { method: "PUT", body: { ...payload, updated_at: task.updated_at } });
        toast("success", "Đã lưu công việc");
        notify(r);
        onClose(); // sửa xong thì đóng form
        await onSaved(); // không truyền rowId: chỉ tải lại dữ liệu, không mở lại form
      } else {
        const r = await api<SaveResult>("/api/tasks", { body: payload });
        toast("success", "Đã thêm công việc. Bạn có thể upload ảnh sản phẩm ở tab Ảnh.");
        notify(r);
        justCreated.current = true;
        await onSaved(r.row_id);
      }
    } catch (e) {
      if (task && e instanceof ApiError && e.status === 409) {
        // Công việc vừa được sửa ở nơi khác: tải bản mới (để lần lưu sau không bị từ chối), giữ nội dung đang nhập
        keepForm.current = true;
        await onSaved(task.row_id);
        setErr("Công việc vừa được sửa ở nơi khác nên chưa lưu. Đã tải dữ liệu mới; nội dung bạn đang nhập vẫn giữ nguyên. Bấm Lưu lần nữa để ghi đè.");
      } else setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!task) return;
    setBusy(true);
    try {
      const r = await api<SaveResult>(`/api/tasks/${task.row_id}`, { method: "DELETE" });
      toast("success", "Đã xóa công việc");
      if (r.warning) toast("warning", r.warning);
      setConfirmDel(false);
      onClose();
      await onSaved();
    } catch (e) {
      toast("error", errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const upload = async (file: File) => {
    if (!task) return;
    setUploading("Đang nén ảnh…");
    try {
      if (!/^image\//.test(file.type)) throw new Error("File không phải ảnh");
      const keepPng = file.type === "image/png";
      const out = await imageCompression(file, {
        maxSizeMB: 1.5,
        maxWidthOrHeight: 1920,
        useWebWorker: true,
        fileType: keepPng ? "image/png" : "image/jpeg",
        initialQuality: 0.85,
      });
      const ext = keepPng ? "png" : "jpg";
      setUploading("Đang upload lên Drive…");
      const t = await api<{ url: string; ticket: string }>(`/api/tasks/${task.row_id}/image`, { body: { ext } });
      const r = await uploadToAppsScript(t.url, t.ticket, out, keepPng ? "image/png" : "image/jpeg");
      await api(`/api/tasks/${task.row_id}/image`, { method: "PUT", body: { fileId: r.fileId } });
      toast("success", "Đã upload ảnh");
      await onSaved(task.row_id);
    } catch (e) {
      toast("error", `Upload ảnh thất bại: ${errMsg(e)}`);
    } finally {
      setUploading("");
    }
  };

  const removeImage = async () => {
    if (!task) return;
    setUploading("Đang xóa ảnh…");
    try {
      await api(`/api/tasks/${task.row_id}/image`, { method: "DELETE" });
      toast("success", "Đã chuyển ảnh vào thùng rác Drive");
      await onSaved(task.row_id);
    } catch (e) {
      toast("error", errMsg(e));
    } finally {
      setUploading("");
    }
  };

  const tabs: [typeof tab, string][] = [
    ["info", "Thông tin"],
    ["image", "Ảnh"],
  ];

  return (
    <>
      <Drawer
        open={open}
        onClose={onClose}
        wide
        title={task ? `Công việc #${task.task_no}` : "Thêm công việc"}
        footer={
          editable ? (
            <>
              {task && (
                <Button variant="danger" className="mr-auto" icon={<Trash2 className="size-4" />} onClick={() => setConfirmDel(true)} disabled={busy}>
                  Xóa
                </Button>
              )}
              <Button variant="ghost" onClick={onClose}>
                Đóng
              </Button>
              <Button variant="primary" loading={busy} onClick={save}>
                {task ? "Lưu thay đổi" : "Thêm công việc"}
              </Button>
            </>
          ) : (
            <Button onClick={onClose}>Đóng</Button>
          )
        }
      >
        <div className="mb-5 flex gap-1 border-b border-line">
          {tabs.map(([k, label]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              disabled={k === "image" && !task}
              title={k === "image" && !task ? "Lưu công việc trước rồi mới upload ảnh" : undefined}
              className={cx(
                "-mb-px border-b-2 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-40",
                tab === k ? "border-brand-500 font-medium text-navy-800" : "border-transparent text-muted hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {!editable && <p className="mb-4 rounded-md bg-navy-50 px-3 py-2 text-xs text-navy-700">Bạn chỉ được xem công việc của người khác.</p>}

        {tab === "info" && (
          <fieldset disabled={!editable} className="grid gap-4 sm:grid-cols-2">
            <Field label="Thành viên" required>
              <Select value={f.member_id} onChange={(e) => set("member_id", e.target.value)}>
                {memberOptions.map((m) => (
                  <option key={m.member_id} value={m.member_id}>
                    {m.member_id} · {m.name_vn}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Khách hàng (client)">
              <Select value={f.client} onChange={(e) => set("client", e.target.value)}>
                <option value="">—</option>
                {[...new Set([...week.lists.client, f.client].filter(Boolean))].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            </Field>
            <Field label="Tên công việc" required className="sm:col-span-2" hint="Gõ tiếng Việt được: khi lưu, tự dịch sang tiếng Anh">
              <Input value={f.task_name} onChange={(e) => set("task_name", e.target.value)} maxLength={300} placeholder="VD: Hero Banner component từ ảnh thiết kế" />
            </Field>
            <Field label="Thuộc lộ trình" className="sm:col-span-2" hint={parentHasSubs ? "Việc này có mục con nên trạng thái tính theo mục con. Chọn mục con để tự cập nhật tiến độ" : f.roadmap_id ? "Khi gắn hoặc đổi trạng thái công việc, việc lộ trình tự chuyển Đang làm / Xong" : "Chọn việc trong Lộ trình AI mà công việc này phục vụ (không bắt buộc)"}>
              <Select value={f.roadmap_id} onChange={(e) => set("roadmap_id", e.target.value)}>
                <option value="">Không thuộc lộ trình</option>
                {isSubId(f.roadmap_id) && !linkedSub && (
                  <option value={f.roadmap_id}>
                    {subs ? "Mục con đã xóa" : "Mục con"} · {linkedItem(f.roadmap_id)?.title}
                  </option>
                )}
                {QUARTERS.map((q) => (
                  <optgroup key={q} label={QUARTER_NAME[q]}>
                    {ROADMAP_ITEMS.filter((i) => quarterOf(i.due) === q).flatMap((i) => [
                      <option key={i.id} value={i.id}>
                        {formatDue(i.due).slice(3, 8)} · {ownerName(i.owner)} · {i.title}
                      </option>,
                      ...(subs ?? [])
                        .filter((s) => s.item_id === i.id)
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {"\u00a0\u00a0\u00a0↳ "}
                            {ownerName(s.owner)} · {s.title}
                          </option>
                        )),
                    ])}
                  </optgroup>
                ))}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Bắt đầu">
                <Select value={f.start} onChange={(e) => setDay("start", e.target.value)}>
                  {DAY_CODES.map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Kết thúc">
                <Select value={f.end} onChange={(e) => setDay("end", e.target.value)}>
                  {DAY_CODES.filter((d) => DAY_CODES.indexOf(d) >= DAY_CODES.indexOf(f.start as never)).map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Trạng thái" required>
              <Select value={f.status} onChange={(e) => set("status", e.target.value)}>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s} · {STATUS_VN[s]}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid grid-cols-3 gap-3 sm:col-span-2">
              <Field label="MD" hint={`Thời gian: ${periodText(f.start, f.end)}`}>
                <Input
                  type="number"
                  step="0.25"
                  min="0"
                  value={f.md}
                  onChange={(e) => {
                    setMdTouched(true);
                    set("md", Number(e.target.value));
                  }}
                />
              </Field>
              <Field label="Số lượng (SL)" hint={workType ? `Đơn vị: ${WORK_TYPE_INFO[workType].unit}` : undefined}>
                <Input type="number" step="1" min="0" value={f.qty} onChange={(e) => set("qty", Number(e.target.value))} />
              </Field>
              <Field label="MD tiết kiệm nhờ AI">
                <Input type="number" step="0.25" min="0" value={f.ai_effect_md} onChange={(e) => set("ai_effect_md", Number(e.target.value))} />
              </Field>
            </div>
            <div role="group" aria-label="Số đo" className="grid gap-3 rounded-lg border border-line bg-surface p-3 sm:col-span-2 sm:grid-cols-3">
              <Field label="Loại việc" required className={workType ? "" : "sm:col-span-3"} hint={workType ? undefined : "Để đo giá trị cơ sở. Họp, tài liệu hoặc việc không thuộc 5 loại thì chọn Không đo"}>
                <Select value={f.work_type} onChange={(e) => set("work_type", e.target.value)}>
                  <option value="" disabled>
                    Chọn loại việc
                  </option>
                  {[...WORK_TYPES, NO_MEASURE].map((w) => (
                    <option key={w}>{w}</option>
                  ))}
                </Select>
              </Field>
              {workType && (
                <>
                  <Field label="Dự án cho phép AI" required hint={!f.ai_allowed && aiAllowed ? `Theo lần trước của ${f.client}` : undefined}>
                    <Select value={aiAllowed} onChange={(e) => set("ai_allowed", e.target.value)}>
                      <option value="" disabled>
                        Chọn
                      </option>
                      {YES_NO.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Số lần sửa lại" hint={WORK_TYPE_INFO[workType].rework}>
                    <Input type="number" step="1" min="0" value={f.rework} onChange={(e) => set("rework", Math.max(0, Math.trunc(Number(e.target.value))))} />
                  </Field>
                  <p className="text-xs text-muted sm:col-span-3">
                    Giờ thực tế: <b className="text-ink">{(f.md + mdBefore) * HOURS_PER_MD} giờ</b> ({f.md} MD tuần này{mdBefore > 0 && ` + ${mdBefore} MD các tuần trước`}, 1 MD = {HOURS_PER_MD} giờ). Tính từ lúc:{" "}
                    {WORK_TYPE_INFO[workType].start.toLowerCase()}, đến khi: {WORK_TYPE_INFO[workType].stop.toLowerCase()}.
                  </p>
                </>
              )}
            </div>
            <Field label="Công cụ (tools)" className="sm:col-span-2" hint={aiUsed ? "Có công cụ AI → tự đánh dấu 'Dùng AI'" : "Chọn công cụ AI (Claude, Gemini…) nếu có dùng"}>
              <MultiChips options={toolOptions} value={f.tools} onChange={(v) => set("tools", v)} disabled={!editable} />
            </Field>
            <Field label="Lĩnh vực AI" className="sm:col-span-2">
              <MultiChips options={week.lists.ai_area} value={f.ai_area} onChange={(v) => set("ai_area", v)} disabled={!editable} />
            </Field>
            <Field label="Cách dùng AI (AI uses)" className="sm:col-span-2" hint="Gõ tiếng Việt: khi lưu tự thành “KR / VN”. Sheet AI_Usage tự lấy từ đây">
              <Textarea value={f.ai_uses} onChange={(e) => set("ai_uses", e.target.value)} maxLength={2000} rows={2} />
            </Field>
            <Field label="Nhận xét / vấn đề" className="sm:col-span-2" hint="Gõ tiếng Việt: khi lưu tự thành “KR / VN”. Hiện ở mục ③ trên slide thành viên">
              <Textarea value={f.comment} onChange={(e) => set("comment", e.target.value)} maxLength={2000} rows={2} />
            </Field>
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" checked={f.highlight} onChange={(e) => set("highlight", e.target.checked)} className="size-4 accent-brand-500" />
              Highlight: ưu tiên đưa vào &quot;Kết quả chính&quot; trên slide Team Summary (khi DONE)
            </label>
          </fieldset>
        )}

        {tab === "image" && task && (
          <div className="space-y-4">
            <p className="text-xs text-muted">
              Một công việc một ảnh. Tên file trên Drive: <code className="rounded bg-surface px-1">{task.image_path.replace(/^img\//, "")}</code>. Ảnh được nén còn tối đa 1920px, khoảng 1.5 MB. Trên máy tính có thể kéo thả ảnh vào khung bên dưới.
            </p>
            <div
              role={editable ? "button" : undefined}
              tabIndex={editable ? 0 : undefined}
              aria-label={editable ? "Kéo thả ảnh vào đây hoặc bấm để chọn ảnh" : undefined}
              onClick={() => editable && !uploading && fileInput.current?.click()}
              onKeyDown={(e) => editable && !uploading && (e.key === "Enter" || e.key === " ") && (e.preventDefault(), fileInput.current?.click())}
              onDragEnter={(e) => {
                if (!editable || uploading || !e.dataTransfer.types.includes("Files")) return;
                e.preventDefault();
                setDragOver(true);
              }}
              onDragOver={(e) => {
                if (!editable || uploading) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "copy";
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOver(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                if (!editable || uploading) return;
                const files = [...e.dataTransfer.files];
                const file = files.find((f) => f.type.startsWith("image/"));
                if (!file) return toast("error", "Chỉ nhận file ảnh (PNG, JPG, WEBP…)");
                if (files.length > 1) toast("info", "Mỗi công việc một ảnh: chỉ lấy ảnh đầu tiên");
                void upload(file);
              }}
              className={cx(
                "relative flex aspect-video items-center justify-center overflow-hidden rounded-lg border-2 border-dashed bg-surface transition-colors",
                editable && !uploading && "cursor-pointer hover:border-navy-200",
                dragOver ? "border-brand-500 bg-brand-50" : "border-line",
              )}
            >
              {imageId ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/image/${imageId}`} alt={`Ảnh sản phẩm #${task.task_no}`} className="pointer-events-none max-h-full max-w-full object-contain" />
              ) : (
                <span className="flex flex-col items-center gap-2 px-4 text-center text-sm text-muted">
                  <ImageUp className="size-8 text-navy-200" />
                  {editable ? (
                    <>
                      <span className="hidden sm:inline">Kéo thả ảnh vào đây hoặc bấm để chọn</span>
                      <span className="sm:hidden">Chạm để chọn / chụp ảnh</span>
                    </>
                  ) : (
                    "Chưa có ảnh"
                  )}
                </span>
              )}
              {(dragOver || uploading) && (
                <span className="absolute inset-0 flex items-center justify-center bg-white/80 text-sm font-medium text-navy-800">
                  {uploading || "Thả ảnh để upload"}
                </span>
              )}
            </div>
            {editable && (
              <div className="flex flex-wrap items-center gap-2">
                <label className={cx("inline-flex h-9 cursor-pointer items-center gap-2 rounded-md bg-navy-800 px-4 text-sm font-medium text-white hover:bg-navy-700", uploading && "pointer-events-none opacity-50")}>
                  <ImageUp className="size-4" />
                  {imageId ? "Thay ảnh" : "Chọn / chụp ảnh"}
                  <input
                    ref={fileInput}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/heic,image/heif"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (file) void upload(file);
                    }}
                  />
                </label>
                {imageId && (
                  <Button variant="danger" icon={<Trash2 className="size-4" />} onClick={removeImage} disabled={!!uploading}>
                    Xóa ảnh
                  </Button>
                )}
                {uploading && <Badge tone="brand">{uploading}</Badge>}
              </div>
            )}
          </div>
        )}

        {err && (
          <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {err}
          </p>
        )}
      </Drawer>

      <Modal
        open={confirmDel}
        onClose={() => setConfirmDel(false)}
        title="Xóa công việc?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDel(false)}>
              Hủy
            </Button>
            <Button variant="danger" loading={busy} onClick={remove}>
              Xóa
            </Button>
          </>
        }
      >
        Xóa <b>{task?.task_name}</b> Ảnh trên Drive được chuyển vào thùng rác (khôi phục được trong 30 ngày).
      </Modal>
    </>
  );
}
