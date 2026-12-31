"use client";
import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { ApiError, api, errMsg } from "@/lib/client";
import { ROADMAP_CHANGED, ROADMAP_ITEMS, daysBetween, formatDue, localToday, statusOf, type RoadmapData, type RoadmapEntry, type SubItem } from "@/lib/roadmap";
import { Button, ErrorBox, PageHeader, Spinner, cx } from "@/components/ui";
import { useToast } from "@/components/toast";
import { RoadmapOverview } from "@/components/roadmap/Overview";
import { RoadmapPeople } from "@/components/roadmap/People";
import { RoadmapRhythm } from "@/components/roadmap/Rhythm";
import { RoadmapTasks, type RoadmapActions } from "@/components/roadmap/Tasks";

const TABS = [
  { id: "over", label: "Tổng quan" },
  { id: "tasks", label: "Việc cần làm" },
  { id: "people", label: "Từng người" },
  { id: "rhythm", label: "Nhịp làm việc và rủi ro" },
] as const;
type TabId = (typeof TABS)[number]["id"];

function NextMilestone({ data, today }: { data: RoadmapData; today: string }) {
  const open = ROADMAP_ITEMS.filter((i) => statusOf(data, i.id) !== "DONE");
  if (!open.length) return <p className="mb-5 rounded-lg border border-line bg-white p-4 text-sm font-medium text-st-done">Toàn bộ việc trong lộ trình đã xong.</p>;
  const t = open[0]; // danh sách đã xếp theo hạn
  const n = daysBetween(today, t.due);
  const lateCount = open.filter((i) => daysBetween(today, i.due) < 0).length;
  return (
    <div className={cx("mb-5 flex flex-wrap items-baseline gap-x-4 gap-y-1 rounded-lg border px-4 py-3", n < 0 ? "border-red-200 bg-red-50" : "border-line bg-white")}>
      <span className={cx("text-lg font-semibold tabular", n < 0 ? "text-red-700" : "text-navy-800")}>
        {n < 0 ? `Trễ ${-n} ngày` : n === 0 ? "Hôm nay" : n === 1 ? "Ngày mai" : `Còn ${n} ngày`}
      </span>
      <span className="min-w-0 flex-1 basis-64 text-sm text-ink">
        {t.title}
        {lateCount > 1 && ` (và ${lateCount - 1} việc khác quá hạn)`}
      </span>
      <span className="text-xs text-muted tabular">
        {n < 0 ? "Quá hạn" : "Mốc tiếp theo"} · {formatDue(t.due)}
      </span>
    </div>
  );
}

export default function RoadmapPage() {
  const toast = useToast();
  const [tab, setTab] = useState<TabId>("over");
  const [data, setData] = useState<RoadmapData | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await api<RoadmapData>("/api/roadmap"));
      setErr("");
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  /** Trả true khi lưu được. Bản đang xem đã cũ thì tải lại bản mới nhất, phần đang gõ dở vẫn giữ ở dòng việc. */
  const run = async (msg: string, call: () => Promise<(d: RoadmapData) => RoadmapData>): Promise<boolean> => {
    try {
      const apply = await call();
      setData((d) => d && apply(d));
      window.dispatchEvent(new Event(ROADMAP_CHANGED)); // cảnh báo đầu trang tính lại
      toast("success", msg);
      return true;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 409 || e.status === 404)) await load();
      toast("error", errMsg(e));
      return false;
    }
  };
  const actions: RoadmapActions = {
    save: (id, patch) =>
      run("Đã lưu tiến độ", async () => {
        const { entry } = await api<{ entry: RoadmapEntry }>(`/api/roadmap/${id}`, { method: "PUT", body: { ...patch, updated_at: data?.progress[id]?.updated_at ?? "" } });
        return (d) => ({ ...d, progress: { ...d.progress, [id]: entry } });
      }),
    addSub: (itemId, input) =>
      run("Đã thêm mục con", async () => {
        const { sub } = await api<{ sub: SubItem }>("/api/roadmap/subitems", { method: "POST", body: { item_id: itemId, ...input } });
        return (d) => ({ ...d, subs: [...d.subs.filter((s) => s.id !== sub.id), sub] });
      }),
    saveSub: (cur, patch) =>
      run("Đã lưu mục con", async () => {
        const { sub } = await api<{ sub: SubItem }>(`/api/roadmap/subitems/${cur.id}`, { method: "PUT", body: { ...patch, updated_at: cur.updated_at } });
        return (d) => ({ ...d, subs: d.subs.map((s) => (s.id === sub.id ? sub : s)) });
      }),
    deleteSub: (id) =>
      run("Đã xóa mục con", async () => {
        await api(`/api/roadmap/subitems/${id}`, { method: "DELETE" });
        return (d) => ({ ...d, subs: d.subs.filter((s) => s.id !== id) });
      }),
  };

  const today = localToday();
  return (
    <>
      <PageHeader
        title="Lộ trình AI-Native nhóm AEM"
        subtitle="Theo bản chốt V9 · Kick-off Phase 1 vào Thứ Hai 4/1/2027 · 3 thành viên, mỗi người khoảng 12 giờ mỗi tuần"
        actions={
          <Button
            icon={<RefreshCw className="size-4" />}
            loading={loading}
            onClick={() => {
              setReloadKey((n) => n + 1);
              void load();
            }}
          >
            Tải lại
          </Button>
        }
      />
      {err && (
        <div className="mb-5">
          <ErrorBox error={`Không tải được tiến độ: ${err}`} onRetry={() => void load()} />
        </div>
      )}
      {!data ? (
        !err && <Spinner />
      ) : (
        <>
          <NextMilestone data={data} today={today} />
          <div role="tablist" aria-label="Lộ trình AI" className="mb-5 flex gap-1 overflow-x-auto border-b border-line">
            {TABS.map((t) => (
              <button
                key={t.id}
                id={`tab-${t.id}`}
                role="tab"
                aria-selected={tab === t.id}
                aria-controls={`panel-${t.id}`}
                onClick={() => setTab(t.id)}
                className={cx(
                  "border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap -outline-offset-2 sm:px-4",
                  tab === t.id ? "border-brand-500 text-navy-800" : "border-transparent text-muted hover:text-ink",
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
          {TABS.map((t) => (
            // giữ các tab luôn được dựng để không mất ghi chú đang gõ dở khi chuyển tab
            <div key={t.id} id={`panel-${t.id}`} role="tabpanel" aria-labelledby={`tab-${t.id}`} hidden={tab !== t.id}>
              {t.id === "over" && <RoadmapOverview data={data} today={today} />}
              {t.id === "tasks" && <RoadmapTasks data={data} today={today} actions={actions} />}
              {t.id === "people" && <RoadmapPeople data={data} today={today} active={tab === "people"} reloadKey={reloadKey} />}
              {t.id === "rhythm" && <RoadmapRhythm />}
            </div>
          ))}
        </>
      )}
    </>
  );
}
