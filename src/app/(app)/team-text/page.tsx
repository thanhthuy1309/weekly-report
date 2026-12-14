"use client";
import { useEffect, useState } from "react";
import { CalendarClock, Languages, Plus, Trash2 } from "lucide-react";
import { api, errMsg, useApp } from "@/lib/client";
import { activeMembers, FIXED_RESOURCE_COMMENT, isAutoAiSummary, mergeAiSummary, mergeLeaderComments } from "@/lib/calc";
import { TEAM_TEXT_GROUPS, type TeamTextPrefix } from "@/lib/types";
import { Button, Card, PageHeader, Spinner, Textarea } from "@/components/ui";
import { TranslateButton, translate } from "@/components/TranslateButton";
import { useToast } from "@/components/toast";

interface Line {
  vn: string;
  kr: string;
}
type State = Record<TeamTextPrefix, Line[]>;

function fromRows(rows: { key: string; kr: string; vn: string }[]): State {
  const s = Object.fromEntries(TEAM_TEXT_GROUPS.map((g) => [g.prefix, [] as Line[]])) as unknown as State;
  const order = (k: string) => Number(/_(\d+)$/.exec(k)?.[1] ?? 0);
  for (const g of TEAM_TEXT_GROUPS) {
    s[g.prefix] = rows
      .filter((r) => r.key === g.prefix || new RegExp(`^${g.prefix}_\\d+$`).test(r.key))
      .sort((a, b) => order(a.key) - order(b.key))
      .map((r) => ({ vn: r.vn, kr: r.kr }));
  }
  return s;
}

function toRows(s: State) {
  return TEAM_TEXT_GROUPS.flatMap((g) =>
    s[g.prefix]
      .filter((l) => l.vn.trim() || l.kr.trim())
      .map((l, i, arr) => ({ key: arr.length === 1 && (g.prefix === "leader_comment" || g.prefix === "resource_comment") ? g.prefix : `${g.prefix}_${i + 1}`, kr: l.kr.trim(), vn: l.vn.trim() })),
  );
}

const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/;
/** "KR / VN" -> { kr, vn }: tách ở dấu " / " đầu tiên mà bên trái có chữ Hàn, bên phải không có. Không tách được thì để cả câu ở VN. */
function splitKrVn(text: string): Line {
  const t = text.trim();
  for (let i = t.indexOf(" / "); i >= 0; i = t.indexOf(" / ", i + 1)) {
    const kr = t.slice(0, i).trim();
    const vn = t.slice(i + 3).trim();
    if (HANGUL.test(kr) && !HANGUL.test(vn)) return { kr, vn };
  }
  return { kr: "", vn: t }; // khi Lưu, ô KR trống sẽ được tự dịch
}

export default function TeamTextPage() {
  const { week, reload } = useApp();
  const toast = useToast();
  const [s, setS] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const [bulk, setBulk] = useState(false);
  useEffect(() => {
    if (!week) return;
    const next = fromRows(week.teamText);
    if (!week.readOnly) {
      next.leader_comment = mergeLeaderComments(next.leader_comment, week.tasks, week.members);
      next.ai_summary = mergeAiSummary(next.ai_summary, week.tasks, week.lists.ai_tools);
      next.resource_comment = [{ vn: FIXED_RESOURCE_COMMENT.vn, kr: FIXED_RESOURCE_COMMENT.kr }];
    }
    setS(next);
  }, [week]);
  if (!week || !s) return <Spinner />;

  const upd = (p: TeamTextPrefix, i: number, k: keyof Line, v: string) => setS((x) => ({ ...x!, [p]: x![p].map((l, j) => (j === i ? { ...l, [k]: v } : l)) }));

  const suggestLeave = () => {
    const notes = activeMembers(week.members)
      .filter((m) => m.leave_plan_note || m.leave_plan)
      .map((m) => m.leave_plan_note || `${m.name_vn} nghỉ phép ${m.leave_plan}`);
    if (!notes.length) return toast("info", "Chưa thành viên nào có kế hoạch nghỉ tuần sau (trang Thành viên).");
    // Ghi chú dạng "KR / VN" (vd "수 냐_Thanh Nha 휴가 → 가용 4.0 MD / Thái Thanh Nhã nghỉ phép T4 → …"): tách vào 2 ô
    const lines = notes.map(splitKrVn);
    setS((x) => ({ ...x!, next_plan: [...x!.next_plan, ...lines.filter((n) => !x!.next_plan.some((l) => l.vn === n.vn && l.kr === n.kr))] }));
  };

  const translateEmpty = async () => {
    const targets: [TeamTextPrefix, number, string][] = [];
    for (const g of TEAM_TEXT_GROUPS) s[g.prefix].forEach((l, i) => l.vn.trim() && !l.kr.trim() && targets.push([g.prefix, i, l.vn]));
    if (!targets.length) return toast("info", "Không còn ô KR trống cần dịch.");
    setBulk(true);
    try {
      const out = await translate(targets.map((t) => t[2]));
      setS((x) => {
        const n = { ...x! } as State;
        targets.forEach(([p, i], k) => (n[p] = n[p].map((l, j) => (j === i ? { ...l, kr: out[k] } : l))));
        return n;
      });
      toast("success", `Đã dịch ${targets.length} dòng. Kiểm tra lại trước khi lưu.`);
    } catch (e) {
      toast("error", errMsg(e));
    } finally {
      setBulk(false);
    }
  };

  const saved = fromRows(week.teamText);
  const savedLeader = saved.leader_comment;
  const savedAi = saved.ai_summary.filter(isAutoAiSummary);
  const formAi = s.ai_summary.filter(isAutoAiSummary);
  const aiHint =
    formAi.length !== savedAi.length || formAi.some((l, i) => l.vn.trim() !== savedAi[i]?.vn.trim() || l.kr.trim() !== savedAi[i]?.kr.trim())
      ? "Dòng tóm tắt AI đang ở trên form. Bấm Lưu để ghi vào báo cáo. Hai ô tiếng Hàn đã điền sẵn theo mẫu slide."
      : "";
  const leaderHint =
    s.leader_comment.some((l) => {
      const vn = l.vn.trim();
      return vn.startsWith("Hoàn thành ") && !savedLeader.some((x) => x.vn.trim() === vn);
    }) ||
    savedLeader.some((l) => {
      const vn = l.vn.trim();
      return vn.startsWith("Hoàn thành ") && !s.leader_comment.some((x) => x.vn.trim() === vn);
    })
      ? "Dòng «Hoàn thành …» đang ở trên form. Bấm Lưu để ghi vào báo cáo. Ô tiếng Hàn trống được dịch lúc lưu."
      : "";

  const save = async () => {
    setBusy(true);
    try {
      const r = await api<{ warning?: string }>("/api/team-text", { method: "PUT", body: { rows: toRows(s) } });
      toast("success", "Đã lưu Team Text");
      if (r.warning) toast("warning", r.warning);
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
        title="Team Text"
        subtitle="Nội dung trưởng nhóm viết cho slide Team Summary và Resource. Nhập tiếng Việt, bấm dịch để điền tiếng Hàn rồi chỉnh lại."
        actions={
          <>
            <Button icon={<Languages className="size-4" />} loading={bulk} onClick={translateEmpty}>
              Dịch tất cả ô KR trống
            </Button>
            <Button variant="primary" loading={busy} onClick={save}>
              Lưu
            </Button>
          </>
        }
      />
      <div className="grid gap-6">
        {TEAM_TEXT_GROUPS.map((g) => (
          <Card
            key={g.prefix}
            title={
              <h2 className="text-sm font-semibold text-navy-800">
                {g.vn} <span className="font-normal text-muted">· {g.kr}</span>
              </h2>
            }
            actions={
              g.prefix === "next_plan" && (
                <Button size="sm" variant="ghost" icon={<CalendarClock className="size-3.5" />} onClick={suggestLeave}>
                  Gợi ý kế hoạch nghỉ
                </Button>
              )
            }
          >
            <div className="space-y-4">
              {g.prefix === "leader_comment" && leaderHint && <p className="text-sm text-muted">{leaderHint}</p>}
              {g.prefix === "ai_summary" && aiHint && <p className="text-sm text-muted">{aiHint}</p>}
              {g.prefix === "resource_comment" && !week.readOnly && (
                <p className="text-sm text-muted">
                  {saved.resource_comment.some((l) => l.vn.trim() === FIXED_RESOURCE_COMMENT.vn && l.kr.trim() === FIXED_RESOURCE_COMMENT.kr)
                    ? "Câu cố định. Tạo tuần mới không xóa câu này."
                    : "Câu cố định đang ở trên form. Bấm Lưu để ghi vào báo cáo. Tạo tuần mới không xóa câu này."}
                </p>
              )}
              {s[g.prefix].length === 0 && <p className="text-sm text-muted">Chưa có nội dung. Slide sẽ hiện dòng gợi ý màu xám.</p>}
              {s[g.prefix].map((l, i) => {
                const locked = g.prefix === "resource_comment" && !week.readOnly;
                return (
                  <div key={i} className="grid gap-2 rounded-lg border border-line p-3 md:grid-cols-2">
                    <Textarea rows={2} placeholder="Tiếng Việt" value={l.vn} readOnly={locked} onChange={(e) => upd(g.prefix, i, "vn", e.target.value)} maxLength={1000} />
                    <Textarea rows={2} placeholder="한국어" value={l.kr} readOnly={locked} onChange={(e) => upd(g.prefix, i, "kr", e.target.value)} maxLength={1000} />
                    {!locked && (
                      <div className="flex justify-between md:col-span-2">
                        <TranslateButton text={l.vn} onDone={(kr) => upd(g.prefix, i, "kr", kr)} />
                        <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} onClick={() => setS((x) => ({ ...x!, [g.prefix]: x![g.prefix].filter((_, j) => j !== i) }))}>
                          Xóa dòng
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
              {(g.prefix !== "resource_comment" || week.readOnly) && (
                <Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => setS((x) => ({ ...x!, [g.prefix]: [...x![g.prefix], { vn: "", kr: "" }] }))}>
                  Thêm dòng
                </Button>
              )}
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
