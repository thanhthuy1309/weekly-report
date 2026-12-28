import { COVERAGE, KICKOFF, PEOPLE, ROADMAP_ITEMS, daysBetween, statusOf, summarize, type RoadmapProgress } from "@/lib/roadmap";
import { Card, cx } from "@/components/ui";

const PHASES = [
  ["Phase 1 · Nền tảng", "Toàn bộ Lv.2"],
  ["Phase 2 · Thí điểm", "Lv.3 25%"],
  ["Phase 3 · Mở rộng", "Lv.3 50%"],
  ["Phase 4 · Native", "Toàn bộ Lv.3"],
];
const CERT: Record<number, string> = { 3: "Lv.2 100%", 6: "Lv.3 25%", 9: "Lv.3 50%", 12: "Lv.3 100%" };
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);
const GRID = { gridTemplateColumns: "96px repeat(12, minmax(0, 1fr))" };
const RULES = [
  ["Lv.2 · trước tháng 3", "Áp dụng 3 workflow chuẩn vào việc thực và nộp portfolio. Với AEM: template tạo component, AI review PR lần 1, bắt buộc phân tích ảnh hưởng upgrade · patch."],
  ["Lv.3 · tháng 6, 9, 12", "Tự thiết kế và vận hành pipeline AI, có chỉ số từ dự án thực (gồm dự án nội bộ nếu GĐ GCC công nhận) và đóng góp tài sản chung."],
  ["Quy trình mỗi quý", "Nộp hồ sơ ngày 15, trưởng nhóm xem xét ngày 20, GĐ GCC chốt cuối tháng. Hồ sơ của trưởng nhóm do GĐ GCC trực tiếp đánh giá."],
  ["Khi chưa đạt", "Cá nhân đăng ký lại quý sau. Nhóm chưa đạt thì trưởng nhóm nộp kế hoạch bổ sung trước tuần 1 của tháng sau."],
];

/** Màu của người, nhạt dần theo mức: 35% đang tới Lv.2, 65% đã Lv.2, 100% đã Lv.3. */
const tint = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, white)`;

function Tile({ label, value, sub, bad, pct }: { label: string; value: string; sub: string; bad?: boolean; pct?: number }) {
  return (
    <div className="rounded-xl border border-line bg-white p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className={cx("mt-1 text-2xl font-semibold tabular", bad ? "text-red-700" : "text-navy-800")}>{value}</p>
      <p className="mt-0.5 text-xs text-muted">{sub}</p>
      {pct !== undefined && (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-navy-100">
          <div className="h-full bg-brand-500" style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  );
}

function Timeline({ today }: { today: string }) {
  const inYear = today.startsWith("2027-");
  const frac = daysBetween("2027-01-01", today) / 365;
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Dòng thời gian 12 tháng">
      <div className="relative min-w-[760px] text-xs">
        <div className="grid" style={GRID}>
          <span />
          {PHASES.map(([name, goal]) => (
            <div key={name} className="col-span-3 border-l border-line bg-navy-50 px-2 py-1.5">
              <b className="block text-navy-800">{name}</b>
              Đích: {goal}
            </div>
          ))}
          <span />
          {MONTHS.map((m) => (
            <div key={m} className="border-l border-line py-1 text-center text-muted">
              T{m}
            </div>
          ))}
          <span className="flex items-center font-medium">Chứng nhận</span>
          {MONTHS.map((m) => (
            <div key={m} className="border-l border-line px-0.5 py-1.5 text-center font-semibold">
              {CERT[m] && (
                <>
                  <span className="mx-auto mb-1 block size-2.5 rotate-45 bg-brand-500" />
                  {CERT[m]}
                </>
              )}
            </div>
          ))}
        </div>
        {PEOPLE.map((p) => (
          <div key={p.key} className="grid py-1.5" style={GRID}>
            <span className="flex items-center font-medium" style={{ color: p.color }}>
              {p.name}
            </span>
            <span className="truncate px-1.5 py-1" style={{ gridColumn: "span 3", background: tint(p.color, 25) }}>
              → Lv.2
            </span>
            <span className="truncate px-1.5 py-1" style={{ gridColumn: `span ${p.lv3Month - 3}`, background: tint(p.color, 50) }}>
              Lv.2 → Lv.3
            </span>
            {p.lv3Month < 12 && (
              <span className="truncate px-1.5 py-1 text-white" style={{ gridColumn: `span ${12 - p.lv3Month}`, background: p.color }}>
                Lv.3
              </span>
            )}
          </div>
        ))}
        {inYear && (
          <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-red-600" style={{ left: `calc(96px + (100% - 96px) * ${frac.toFixed(4)})` }}>
            <span className={cx("absolute bottom-0 bg-white px-1 font-semibold whitespace-nowrap text-red-700", frac > 0.9 ? "right-1" : "left-1")}>Hôm nay</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function RoadmapOverview({ progress, today }: { progress: RoadmapProgress; today: string }) {
  const s = summarize(ROADMAP_ITEMS, progress, today);
  const pct = Math.round((s.done / s.total) * 100);
  const toKick = daysBetween(today, KICKOFF);
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Tile label="Tiến độ chung" value={`${s.done} / ${s.total}`} sub={`${pct}% số việc đã xong`} pct={pct} />
        <Tile label="Đang làm" value={String(s.doing)} sub="Việc đã bắt đầu, chưa xong" />
        <Tile label="Quá hạn" value={String(s.late)} sub={s.late ? "Cần xử lý trước" : "Chưa có việc nào trễ"} bad={s.late > 0} />
        <Tile label="Sắp tới trong 14 ngày" value={String(s.soon)} sub="Việc chưa xong có hạn gần" />
        <Tile label={toKick > 0 ? "Đến kick-off" : "Từ kick-off"} value={`${Math.abs(toKick)} ngày`} sub="Thứ Hai 4/1/2027" />
      </div>
      <Card title="12 tháng theo từng người">
        <p className="mb-4 text-sm text-muted">
          Mốc chứng nhận ở cuối các tháng 3, 6, 9 và 12. Mục tiêu của nhóm: Lv.2 đủ 3 người tháng 3, Lv.3 đủ 25% tháng 6, 50% tháng 9, đủ 100% tháng 12.
        </p>
        <Timeline today={today} />
      </Card>
      <Card title="Số người đạt so với mục tiêu quý">
        <p className="mb-4 text-sm text-muted">
          1 trong 3 người là 33%, đủ cho mốc 25% tháng 6. 2 trong 3 người là 67%, đủ cho mốc 50% tháng 9. Số người lấy từ các việc nộp hồ sơ được đánh dấu Xong ở tab Việc cần làm.
        </p>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {COVERAGE.map((c) => (
            <div key={c.month} className="rounded-lg border border-line px-3 py-2.5">
              <p className="text-xs text-muted">
                {c.month} · {c.level}
              </p>
              <p className="text-lg font-semibold text-navy-800 tabular">
                {c.ids.filter((id) => statusOf(progress, id) === "DONE").length} / {PEOPLE.length} người
              </p>
              <p className="text-xs text-muted">đã nộp hồ sơ · {c.goal}</p>
            </div>
          ))}
        </div>
      </Card>
      <Card title="Điều kiện chứng nhận theo bản V9">
        <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          {RULES.map(([t, d]) => (
            <div key={t}>
              <dt className="text-sm font-semibold text-navy-800">{t}</dt>
              <dd className="mt-0.5 text-sm text-muted">{d}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </div>
  );
}
