"use client";
import { useEffect, useState } from "react";
import { Lock, Plus, X } from "lucide-react";
import { api, errMsg, useApp } from "@/lib/client";
import type { Lists } from "@/lib/types";
import { Button, Card, Input, PageHeader, Spinner } from "@/components/ui";
import { useToast } from "@/components/toast";

type Editable = Pick<Lists, "client" | "aem_tools" | "ai_tools">;
const EDITABLE: { key: keyof Editable; label: string; hint: string }[] = [
  { key: "client", label: "Khách hàng (client)", hint: "Gợi ý ở ô Khách hàng của công việc" },
  { key: "aem_tools", label: "AEM Tools", hint: "Công cụ làm việc" },
  { key: "ai_tools", label: "AI Tool", hint: "Dùng để nhận biết công việc có dùng AI" },
];
const FIXED: { key: keyof Lists; label: string }[] = [
  { key: "status", label: "Trạng thái" },
  { key: "ai_area", label: "Lĩnh vực AI" },
  { key: "day", label: "Ngày" },
];

function ListEditor({ items, onChange }: { items: string[]; onChange: (v: string[]) => void }) {
  const [v, setV] = useState("");
  const add = () => {
    const t = v.trim();
    if (t && !items.includes(t)) onChange([...items, t]);
    setV("");
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {items.map((it) => (
          <span key={it} className="inline-flex items-center gap-1 rounded-full border border-line bg-white py-1 pr-1 pl-2.5 text-xs">
            {it}
            <button aria-label={`Xóa ${it}`} onClick={() => onChange(items.filter((x) => x !== it))} className="rounded-full p-0.5 text-muted hover:bg-red-50 hover:text-red-700">
              <X className="size-3" />
            </button>
          </span>
        ))}
        {!items.length && <span className="text-xs text-muted">Trống</span>}
      </div>
      <div className="flex gap-2">
        <Input value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())} placeholder="Thêm giá trị…" maxLength={100} />
        <Button icon={<Plus className="size-4" />} onClick={add} disabled={!v.trim()}>
          Thêm
        </Button>
      </div>
    </div>
  );
}

export default function ListsPage() {
  const { week, reload } = useApp();
  const toast = useToast();
  const [f, setF] = useState<Editable | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (week) setF({ client: week.lists.client, aem_tools: week.lists.aem_tools, ai_tools: week.lists.ai_tools });
  }, [week]);
  if (!week || !f) return <Spinner />;

  const save = async () => {
    setBusy(true);
    try {
      await api("/api/lists", { method: "PUT", body: f });
      toast("success", "Đã lưu danh mục");
      await reload();
    } catch (e) {
      toast("error", errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Danh mục"
        subtitle="Tương ứng sheet Lists. Xóa một giá trị không ảnh hưởng công việc đã nhập."
        actions={
          <Button variant="primary" loading={busy} onClick={save}>
            Lưu
          </Button>
        }
      />
      <div className="grid gap-6 lg:grid-cols-3">
        {EDITABLE.map((e) => (
          <Card key={e.key} title={e.label}>
            <p className="mb-3 text-xs text-muted">{e.hint}</p>
            <ListEditor items={f[e.key]} onChange={(v) => setF({ ...f, [e.key]: v })} />
          </Card>
        ))}
      </div>
      <Card className="mt-6" title={<h2 className="flex items-center gap-2 text-sm font-semibold text-navy-800"><Lock className="size-4 text-muted" /> Danh mục cố định (dùng cho slide, không sửa)</h2>}>
        <div className="grid gap-4 sm:grid-cols-3">
          {FIXED.map((x) => (
            <div key={x.key}>
              <p className="mb-2 text-xs font-medium text-navy-700">{x.label}</p>
              <ul className="space-y-1 text-xs text-muted">
                {week.lists[x.key].map((v) => (
                  <li key={v}>{v}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}
