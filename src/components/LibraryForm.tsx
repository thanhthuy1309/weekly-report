"use client";
import { useEffect, useState } from "react";
import { ApiError, api, errMsg, uploadToAppsScript } from "@/lib/client";
import { KIND_VN, LIBRARY_EXTS, LIBRARY_KINDS, LIBRARY_MAX_BYTES, LIBRARY_MIME, extOf, isTextFile, type LibraryExt, type LibraryItem, type LibraryKind } from "@/lib/library";
import { loadLibraryText } from "@/lib/libraryClient";
import { Button, Drawer, ErrorBox, Field, Input, Select, Textarea } from "@/components/ui";
import { useToast } from "@/components/toast";

type Source = "keep" | "paste" | "file";

export function LibraryForm({ item, onClose, onSaved, onConflict }: { item: LibraryItem | null; onClose: () => void; onSaved: () => void; onConflict: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(item?.name ?? "");
  const [kind, setKind] = useState<LibraryKind>(item?.kind ?? "prompt");
  const [description, setDescription] = useState(item?.description ?? "");
  const [tags, setTags] = useState(item?.tags ?? "");
  const [source, setSource] = useState<Source>(item ? "keep" : "paste");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");

  // sửa mục dạng chữ: nạp sẵn nội dung hiện tại để sửa tiếp
  const [prefill, setPrefill] = useState<"idle" | "loading" | "done">("idle");
  useEffect(() => {
    if (source !== "paste" || !item || !isTextFile(item.file_name) || prefill !== "idle") return;
    setPrefill("loading");
    loadLibraryText(item)
      .then((t) => setText((cur) => cur || t))
      .catch((e) => setErr(`Không tải được nội dung hiện tại: ${errMsg(e)}`))
      .finally(() => setPrefill("done"));
  }, [source, item, prefill]);

  const pickFile = (f: File | null) => {
    setErr("");
    if (f && !extOf(f.name)) return setErr("Chỉ nhận file .md, .txt, .zip hoặc .skill");
    if (f && f.size > LIBRARY_MAX_BYTES) return setErr("File lớn hơn 10 MB");
    setFile(f);
    if (f && !name.trim()) setName(f.name.replace(/\.[^.]+$/, ""));
  };

  /** Upload nội dung mới (nếu có), trả ID file trên Drive. */
  const upload = async (): Promise<string | undefined> => {
    if (source === "keep") return undefined;
    // nội dung dán vào: giữ .txt nếu mục cũ là .txt
    const ext: LibraryExt = source === "file" ? extOf(file!.name)! : item && extOf(item.file_name) === "txt" ? "txt" : "md";
    const blob = source === "file" ? file! : new Blob([text], { type: LIBRARY_MIME[ext] });
    if (blob.size > LIBRARY_MAX_BYTES) throw new Error("Nội dung lớn hơn 10 MB");
    setBusy("Đang upload lên Drive…");
    const t = await api<{ url: string; ticket: string }>("/api/library/ticket", { body: { name: name.trim(), ext } });
    const { fileId } = await uploadToAppsScript(t.url, t.ticket, blob, LIBRARY_MIME[ext]);
    if (!fileId) throw new Error("Upload thất bại: Drive không trả về file");
    return fileId;
  };

  const submit = async () => {
    setErr("");
    setBusy("Đang lưu…");
    try {
      const file_id = await upload();
      setBusy("Đang lưu…");
      const input = { name, kind, description, tags, file_id };
      const { warning } = item
        ? await api<{ warning?: string }>(`/api/library/${item.id}`, { method: "PUT", body: { ...input, updated_at: item.updated_at } })
        : await api<{ warning?: string }>("/api/library", { body: input });
      toast(warning ? "error" : "success", warning ?? (item ? "Đã lưu thay đổi" : "Đã thêm vào thư viện"));
      onSaved();
    } catch (e) {
      setBusy("");
      if (e instanceof ApiError && (e.status === 409 || e.status === 404)) {
        toast("error", errMsg(e));
        return onConflict();
      }
      setErr(errMsg(e));
    }
  };

  const ready = !!name.trim() && prefill !== "loading" && (source === "keep" || (source === "paste" ? !!text.trim() : !!file));
  const sources: [Source, string][] = [...(item ? ([["keep", "Giữ file hiện tại"]] as [Source, string][]) : []), ["paste", item ? "Sửa nội dung" : "Dán nội dung"], ["file", "Upload file"]];
  return (
    <Drawer
      open
      wide
      onClose={() => !busy && onClose()}
      title={item ? "Sửa mục" : "Thêm prompt hoặc skill"}
      footer={
        <>
          <Button disabled={!!busy} onClick={onClose}>
            Hủy
          </Button>
          <Button variant="primary" loading={!!busy} disabled={!ready} onClick={() => void submit()}>
            {busy || "Lưu"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">Mọi tài khoản đăng nhập đều xem được. Không đưa code hoặc thông tin khách hàng vào đây.</p>
        {err && <ErrorBox error={err} />}
        <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
          <Field label="Tên" required>
            <Input value={name} maxLength={150} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Loại">
            <Select value={kind} onChange={(e) => setKind(e.target.value as LibraryKind)}>
              {LIBRARY_KINDS.map((k) => (
                <option key={k} value={k}>
                  {KIND_VN[k]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Mô tả" hint="Dùng khi nào, cần đầu vào gì">
          <Textarea value={description} maxLength={1000} onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <Field label="Tag" hint="Cách nhau bằng dấu phẩy, ví dụ: aem, review code">
          <Input value={tags} maxLength={200} onChange={(e) => setTags(e.target.value)} />
        </Field>
        <fieldset>
          <legend className="mb-1 text-xs font-medium text-navy-700">Nội dung</legend>
          <div className="mb-3 flex flex-wrap gap-x-5 gap-y-2">
            {sources.map(([v, label]) => (
              <label key={v} className="flex items-center gap-2 text-sm">
                <input type="radio" name="library-source" checked={source === v} onChange={() => setSource(v)} className="size-4 accent-brand-500" />
                {label}
              </label>
            ))}
          </div>
          {source === "keep" && <p className="text-sm text-muted">{item?.file_name}</p>}
          {source === "paste" && (
            <Textarea
              aria-label="Nội dung"
              value={text}
              disabled={prefill === "loading"}
              placeholder={prefill === "loading" ? "Đang tải nội dung hiện tại…" : "Dán prompt hoặc nội dung SKILL.md"}
              onChange={(e) => setText(e.target.value)}
              rows={14}
              className="font-mono"
            />
          )}
          {source === "paste" && item && !isTextFile(item.file_name) && <p className="mt-1 text-xs text-amber-800">Nội dung này sẽ thay cả gói {item.file_name} bằng một file .md.</p>}
          {source === "file" && (
            <>
              <input type="file" aria-label="Chọn file" accept={LIBRARY_EXTS.map((e) => `.${e}`).join(",")} onChange={(e) => pickFile(e.target.files?.[0] ?? null)} className="block w-full text-sm" />
              <p className="mt-1 text-xs text-muted">File .md, .txt, .zip hoặc .skill, tối đa 10 MB. Với gói skill, trang hiện nội dung SKILL.md.</p>
            </>
          )}
        </fieldset>
      </div>
    </Drawer>
  );
}
