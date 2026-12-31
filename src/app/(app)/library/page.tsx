"use client";
import { useCallback, useEffect, useState } from "react";
import { Copy, Download, Eye, Pencil, Plus, Trash2 } from "lucide-react";
import { api, errMsg, useApp } from "@/lib/client";
import { KIND_VN, LIBRARY_KINDS, canEditLibrary, filterLibrary, splitTags, type LibraryData, type LibraryItem, type LibraryKind } from "@/lib/library";
import { copyText, loadLibraryText } from "@/lib/libraryClient";
import { Badge, Button, Drawer, Empty, ErrorBox, Input, Modal, PageHeader, Spinner, cx } from "@/components/ui";
import { useToast } from "@/components/toast";
import { LibraryForm } from "@/components/LibraryForm";

const fileUrl = (id: string) => `/api/library/${id}/file`;
const sizeText = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} MB`);

/** Nút tải về: dùng thẻ a để trình duyệt tự lưu file. */
function DownloadLink({ item }: { item: LibraryItem }) {
  return (
    <a href={fileUrl(item.id)} download={item.file_name} className="inline-flex h-8 items-center gap-2 rounded-md border border-line bg-white px-3 text-xs font-medium text-ink hover:bg-navy-50">
      <Download className="size-3.5" /> Download
    </a>
  );
}

function Viewer({ item, onClose }: { item: LibraryItem; onClose: () => void }) {
  const toast = useToast();
  const [text, setText] = useState<string | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let stale = false;
    loadLibraryText(item)
      .then((t) => !stale && setText(t))
      .catch((e) => !stale && setErr(errMsg(e)));
    return () => {
      stale = true;
    };
  }, [item]);
  const copy = async () => {
    try {
      await copyText(text ?? "");
      toast("success", "Đã copy");
    } catch (e) {
      toast("error", errMsg(e));
    }
  };
  return (
    <Drawer
      open
      wide
      onClose={onClose}
      title={item.name}
      footer={
        <>
          <DownloadLink item={item} />
          <Button size="sm" variant="primary" icon={<Copy className="size-3.5" />} disabled={text === null} onClick={() => void copy()}>
            Copy
          </Button>
        </>
      }
    >
      <p className="mb-3 text-xs text-muted">{item.file_name}</p>
      {err ? <ErrorBox error={err} /> : text === null ? <Spinner /> : <pre className="rounded-lg border border-line bg-surface p-4 font-mono text-[13px] leading-relaxed break-words whitespace-pre-wrap">{text}</pre>}
    </Drawer>
  );
}

export default function LibraryPage() {
  const { me } = useApp();
  const toast = useToast();
  const [data, setData] = useState<LibraryData | null>(null);
  const [err, setErr] = useState("");
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<LibraryKind | "">("");
  const [viewing, setViewing] = useState<LibraryItem | null>(null);
  const [form, setForm] = useState<{ item: LibraryItem | null } | null>(null);
  const [deleting, setDeleting] = useState<LibraryItem | null>(null);
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    try {
      setData(await api<LibraryData>("/api/library"));
      setErr("");
    } catch (e) {
      setErr(errMsg(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const copy = async (item: LibraryItem) => {
    setBusy(item.id);
    try {
      await copyText(await loadLibraryText(item));
      toast("success", `Đã copy “${item.name}”`);
    } catch (e) {
      toast("error", errMsg(e));
    } finally {
      setBusy("");
    }
  };
  const remove = async (item: LibraryItem) => {
    setBusy(item.id);
    try {
      const { warning } = await api<{ warning?: string }>(`/api/library/${item.id}`, { method: "DELETE" });
      toast(warning ? "error" : "success", warning ?? "Đã xóa, file nằm trong thùng rác Drive");
    } catch (e) {
      toast("error", errMsg(e));
    } finally {
      setBusy("");
      setDeleting(null);
      await load();
    }
  };

  const shown = data ? filterLibrary(data.items, query, kind) : [];
  return (
    <>
      <PageHeader
        title="Prompt & Skills"
        subtitle="Prompt và skill dùng chung của team, file lưu trên Google Drive"
        actions={
          <Button variant="primary" icon={<Plus className="size-4" />} disabled={!data?.configured} onClick={() => setForm({ item: null })}>
            Thêm mới
          </Button>
        }
      />
      {data && !data.configured && (
        <p className="mb-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Chưa thêm được mục mới vì chưa khai báo thư mục Drive (biến LIBRARY_FOLDER_ID). Admin xem README mục 1.5.
        </p>
      )}
      {err && (
        <div className="mb-5">
          <ErrorBox error={`Không tải được danh sách: ${err}`} onRetry={() => void load()} />
        </div>
      )}
      {!data ? (
        !err && <Spinner />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <Input type="search" aria-label="Tìm prompt và skill" placeholder="Tìm theo tên, mô tả, tag, người đăng" value={query} onChange={(e) => setQuery(e.target.value)} className="max-w-sm" />
            <div className="flex gap-1.5" role="group" aria-label="Lọc theo loại">
              {(["", ...LIBRARY_KINDS] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={kind === k}
                  onClick={() => setKind(k)}
                  className={cx("rounded-full border px-3 py-1.5 text-xs font-medium", kind === k ? "border-navy-800 bg-navy-800 text-white" : "border-line bg-white text-ink hover:bg-navy-50")}
                >
                  {k ? KIND_VN[k] : "Tất cả"}
                </button>
              ))}
            </div>
          </div>
          {!shown.length ? (
            <Empty>{data.items.length ? "Không có mục nào khớp bộ lọc." : "Chưa có prompt hoặc skill nào. Bấm Thêm mới để đăng mục đầu tiên."}</Empty>
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line bg-white">
              {shown.map((i) => (
                <li key={i.id} className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 px-4 py-4 sm:px-5">
                  <div className="min-w-0 flex-1 basis-72">
                    <h2 className="flex flex-wrap items-center gap-2 text-sm font-semibold text-navy-800">
                      <span className="min-w-0 break-words">{i.name}</span>
                      <Badge tone={i.kind === "skill" ? "brand" : "neutral"}>{KIND_VN[i.kind]}</Badge>
                    </h2>
                    {i.description && <p className="mt-1 text-sm break-words whitespace-pre-line">{i.description}</p>}
                    <p className="mt-1.5 text-xs break-words text-muted">
                      {i.owner_name || "Không rõ người đăng"} · cập nhật {new Date(i.updated_at).toLocaleDateString("vi-VN")}
                      {i.updated_by_name && i.updated_by_name !== i.owner_name && ` bởi ${i.updated_by_name}`} · {i.file_name} ({sizeText(i.size)})
                    </p>
                    {i.tags && (
                      <p className="mt-2 flex flex-wrap gap-1.5">
                        {splitTags(i.tags).map((t) => (
                          <button key={t} type="button" title={`Tìm “${t}”`} onClick={() => setQuery(t)} className="rounded border border-line px-1.5 py-0.5 text-xs text-muted hover:bg-navy-50 hover:text-ink">
                            {t}
                          </button>
                        ))}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button size="sm" icon={<Eye className="size-3.5" />} onClick={() => setViewing(i)}>
                      Xem
                    </Button>
                    <Button size="sm" icon={<Copy className="size-3.5" />} loading={busy === i.id} onClick={() => void copy(i)}>
                      Copy
                    </Button>
                    <DownloadLink item={i} />
                    {canEditLibrary(me, i.owner_id) && (
                      <>
                        <Button size="sm" variant="ghost" aria-label={`Sửa ${i.name}`} icon={<Pencil className="size-3.5" />} disabled={!data.configured} onClick={() => setForm({ item: i })} />
                        <Button size="sm" variant="ghost" aria-label={`Xóa ${i.name}`} icon={<Trash2 className="size-3.5" />} onClick={() => setDeleting(i)} />
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {viewing && <Viewer item={viewing} onClose={() => setViewing(null)} />}
      {form && (
        <LibraryForm
          item={form.item}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null);
            void load();
          }}
          onConflict={() => {
            setForm(null);
            void load();
          }}
        />
      )}
      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Xóa khỏi thư viện?"
        footer={
          <>
            <Button onClick={() => setDeleting(null)}>Hủy</Button>
            <Button variant="danger" loading={!!busy} onClick={() => deleting && void remove(deleting)}>
              Xóa
            </Button>
          </>
        }
      >
        “{deleting?.name}” sẽ không còn trong danh sách. File được chuyển vào thùng rác Drive.
      </Modal>
    </>
  );
}
