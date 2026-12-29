"use client";
import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { api, errMsg } from "@/lib/client";
import { WORK_TYPES, WORK_TYPE_INFO, finished, hoursPerUnit, summaryByPerson, summaryByType, type MeasureEntry } from "@/lib/measure";
import { Badge, Button, Card, Empty, ErrorBox, PageHeader, Spinner, cx } from "@/components/ui";

const fmt = (n: number | null, digits = 1) => (n === null ? "–" : n.toLocaleString("vi-VN", { maximumFractionDigits: digits }));
const fmtDate = (iso: string) => iso.split("-").reverse().join("/");
const TH = "px-3 py-2 text-left align-bottom text-xs font-medium text-muted";
const TD = "px-3 py-2.5";
const NUM = "text-right tabular whitespace-nowrap";

const GUIDE = [
  ["Mục đích", "Chốt giá trị cơ sở trong 4 tuần đầu Q1 (04/01 đến 29/01/2027) làm mốc so sánh năng suất cuối năm. Từ tháng 2 tiếp tục ghi bằng đúng mẫu này."],
  ["Ghi ở đâu", "Nhập ở form Công việc, nhóm Số đo. Lưu công việc là web tự ghi vào sheet Nhật ký đo."],
  ["Giờ thực tế", "1 MD = 8 giờ. Việc kéo dài nhiều tuần được cộng dồn MD của từng tuần. Không tính thời gian chờ khách hàng."],
  ["Việc nhiều loại", "Tách thành nhiều công việc và chia MD theo thực tế."],
  ["Không ghi", "Thông tin nhạy cảm của khách hàng."],
];

export default function MeasurePage() {
  const [entries, setEntries] = useState<MeasureEntry[] | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [month, setMonth] = useState(""); // YYYY-MM

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setEntries((await api<{ entries: MeasureEntry[] }>("/api/measure")).entries);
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

  const all = entries ?? [];
  const months = [...new Set(finished(all).map((e) => e.done_date.slice(0, 7)))].sort();
  const done = finished(all, month).sort((a, b) => b.done_date.localeCompare(a.done_date));
  const open = all.filter((e) => !e.done_date);
  const types = summaryByType(done);
  const list = month ? done : [...open, ...done];

  return (
    <>
      <PageHeader
        title="Số đo"
        subtitle="Tổng hợp từ Nhật ký đo. Muốn thêm hoặc sửa số đo, mở công việc tương ứng ở trang Công việc."
        actions={
          <Button icon={<RefreshCw className="size-4" />} loading={loading} onClick={() => void load()}>
            Tải lại
          </Button>
        }
      />
      {err && (
        <div className="mb-5">
          <ErrorBox error={`Không tải được số đo: ${err}`} onRetry={() => void load()} />
        </div>
      )}
      {!entries ? (
        !err && <Spinner />
      ) : (
        <div className="space-y-5">
          <details className="rounded-xl border border-line bg-white px-4 py-3 text-sm sm:px-5">
            <summary className="cursor-pointer font-medium text-navy-800">Hướng dẫn và định nghĩa 5 loại việc</summary>
            <dl className="mt-3 grid gap-x-8 gap-y-3 sm:grid-cols-2">
              {GUIDE.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs font-semibold text-navy-700">{k}</dt>
                  <dd className="text-muted">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[760px]">
                <thead className="border-b border-line">
                  <tr>
                    {["Loại việc", "Gồm những việc", "Đơn vị khối lượng", "Bắt đầu tính giờ khi", "Ngừng tính giờ khi", "Số lần sửa lại nghĩa là"].map((h) => (
                      <th key={h} className={TH}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {WORK_TYPES.map((w) => {
                    const i = WORK_TYPE_INFO[w];
                    return (
                      <tr key={w} className="align-top">
                        <td className={cx(TD, "font-medium")}>{w}</td>
                        {[i.includes, i.unit, i.start, i.stop, i.rework].map((v, k) => (
                          <td key={k} className={TD}>
                            {v}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </details>

          <div role="group" aria-label="Lọc theo tháng" className="flex flex-wrap items-center gap-1.5">
            {["", ...months].map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={month === m}
                onClick={() => setMonth(m)}
                className={cx("rounded-full border px-3 py-1.5 text-xs transition-colors", month === m ? "border-navy-800 bg-navy-800 text-white" : "border-line bg-white text-ink hover:bg-navy-50")}
              >
                {m ? `Tháng ${Number(m.slice(5))}/${m.slice(0, 4)}` : "Tất cả"}
              </button>
            ))}
            {open.length > 0 && <span className="ml-2 text-xs text-muted">{open.length} việc chưa xong, chưa tính vào tổng hợp</span>}
          </div>

          <Card title="Tổng hợp theo loại việc" padded={false}>
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tổng hợp theo loại việc">
              <table className="w-full min-w-[820px] text-sm">
                <thead className="border-b border-line">
                  <tr>
                    <th className={TH}>Loại việc</th>
                    {["Số việc", "Tổng khối lượng", "Tổng giờ", "Giờ / đơn vị", "Sửa lại trung bình", "Việc dự án cho phép AI", "Giờ / đơn vị · cho phép AI", "Giờ / đơn vị · cấm AI"].map((h) => (
                      <th key={h} className={cx(TH, "text-right")}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {types.map((s) => (
                    <tr key={s.type}>
                      <td className={cx(TD, "font-medium")}>{s.type}</td>
                      {[fmt(s.count), fmt(s.qty), fmt(s.hours), fmt(s.perUnit, 2), fmt(s.rework, 2), fmt(s.allowedCount), fmt(s.perUnitAllowed, 2), fmt(s.perUnitBanned, 2)].map((v, i) => (
                        <td key={i} className={cx(TD, NUM, i === 3 && "font-semibold")}>
                          {v}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t border-line font-semibold">
                  <tr>
                    <td className={TD}>Tổng</td>
                    <td className={cx(TD, NUM)}>{fmt(done.length)}</td>
                    <td />
                    <td className={cx(TD, NUM)}>{fmt(done.reduce((s, e) => s + e.hours, 0))}</td>
                    <td colSpan={2} />
                    <td className={cx(TD, NUM)}>{fmt(types.reduce((s, x) => s + x.allowedCount, 0))}</td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              </table>
            </div>
          </Card>

          <Card title="Tổng hợp theo người" padded={false}>
            {done.length ? (
              <table className="w-full text-sm">
                <thead className="border-b border-line">
                  <tr>
                    <th className={TH}>Người làm</th>
                    <th className={cx(TH, "text-right")}>Số việc</th>
                    <th className={cx(TH, "text-right")}>Tổng giờ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {summaryByPerson(done).map((p) => (
                    <tr key={p.person}>
                      <td className={cx(TD, "font-medium")}>{p.person}</td>
                      <td className={cx(TD, NUM)}>{p.count}</td>
                      <td className={cx(TD, NUM)}>{fmt(p.hours)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="p-5 text-sm text-muted">Chưa có việc nào hoàn thành.</p>
            )}
          </Card>

          <Card title="Nhật ký đo" padded={!list.length}>
            {list.length ? (
              <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Nhật ký đo">
                <table className="w-full min-w-[900px] text-sm">
                  <thead className="border-b border-line">
                    <tr>
                      {["Ngày xong", "Người làm", "Công việc", "Loại việc", "Cho phép AI", "Dùng AI"].map((h) => (
                        <th key={h} className={TH}>
                          {h}
                        </th>
                      ))}
                      {["Khối lượng", "Giờ", "Sửa lại", "Giờ / đơn vị"].map((h) => (
                        <th key={h} className={cx(TH, "text-right")}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {list.map((e) => (
                      <tr key={e.key}>
                        <td className={cx(TD, "whitespace-nowrap tabular")}>{e.done_date ? fmtDate(e.done_date) : <Badge>Chưa xong</Badge>}</td>
                        <td className={TD}>{e.person}</td>
                        <td className={cx(TD, "min-w-56")}>
                          {e.ticket}
                          {e.client && <span className="block text-xs text-muted">{e.client}</span>}
                        </td>
                        <td className={TD}>{e.work_type}</td>
                        <td className={TD}>{e.ai_allowed}</td>
                        <td className={TD}>{e.ai_used}</td>
                        <td className={cx(TD, NUM)} title={WORK_TYPE_INFO[e.work_type].unit}>
                          {fmt(e.qty)}
                        </td>
                        <td className={cx(TD, NUM)}>{fmt(e.hours)}</td>
                        <td className={cx(TD, NUM)}>{fmt(e.rework)}</td>
                        <td className={cx(TD, NUM)}>{fmt(hoursPerUnit([e]), 2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty>Chưa có số đo. Chọn Loại việc khi lưu công việc để bắt đầu.</Empty>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
