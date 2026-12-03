// Xuất PPTX trên trình duyệt. Bố cục chép theo generate_report.py (slide 16:9, 13.333 × 7.5 inch).
import type PptxGenJS from "pptxgenjs";
import {
  activeMembers,
  areaIndexes,
  effectiveAiRows,
  fmtQty,
  memberStats,
  resolveImageId,
  teamStats,
  type MemberStats,
} from "./calc";
import { AI_AREAS, type Member, type Task, type WeekData } from "./types";

type Slide = PptxGenJS.Slide;
type Para = [text: string, size: number, bold: boolean, color: string];

// --------------------------------------------------------------------------- hằng số
const FONT = "Arial";
const NAVY = "1F2A44";
const ORANGE = "F28C28";
const INK = "1F2937";
const GRAY = "6B7280";
const LIGHT = "F4F6FA";
const LINE = "D9DEE8";
const WHITE = "FFFFFF";
const PANEL_BG = "F1F1F1";
const KPI_HI = "E8590C";
const HEAD_SUB = "C9D1E3";
const LAST_ROW_BG = "FFF2E0";
const STATUS_COLOR: Record<string, string> = {
  DONE: "1E9E62",
  "IN PROGRESS": "2F6FDE",
  "WAITING F/B": "D98E04",
  MODIFYING: "7C4DC9",
  HOLDING: "6B7280",
};
const STATUS_TEXT: Record<string, [string, string]> = {
  DONE: ["완료", "hoàn thành"],
  "IN PROGRESS": ["진행 중", "đang làm"],
  "WAITING F/B": ["피드백 대기", "chờ phản hồi"],
  MODIFYING: ["수정 중", "đang sửa"],
  HOLDING: ["보류", "tạm dừng"],
};
const TASKS_PER_SLIDE = 8;
const IMAGES_PER_SLIDE = 6;
const LIST_ROWS_PER_SLIDE = 12;
const SLIDE_W = 13.333;
const MEMBER_ROWS_H = 3.0;
const WORK_CW = [0.45, 3.65, 1.25, 1.5, 0.7, 0.7, 1.4, 2.2, 0.45];
const AI_CW = [0.7, 2.6, 1.6, 4.2, 3.2];
const LIST_CW = [1.6, 0.5, 1.15, 2.9, 1.3, 0.65, 0.65, 1.25, 1.7, 0.6];

const HINT_NONE: [string, string][] = [["없음", "Không có"]];
const HINT_NEXT: [string, string][] = [
  ["(팀장 작성) 주요 예정 업무 · 마감일", "(Trưởng nhóm viết) Công việc dự kiến chính · hạn chót"],
  ["(팀장 작성) 인원 배치 변경 · 휴가 등", "(Trưởng nhóm viết) Thay đổi phân công / nghỉ phép"],
];
const HINT_AI: [string, string][] = [
  ["(팀장 작성) 이번 주 팀에서 사용한 AI 툴 · 활용 영역", "(Trưởng nhóm viết) Công cụ AI và lĩnh vực team đã dùng tuần này"],
  ["(팀장 작성) 효과 / 시행착오 / 공유할 노하우", "(Trưởng nhóm viết) Hiệu quả / thử nghiệm · sai sót / kinh nghiệm chia sẻ"],
];
const HINT_LEADER: [string, string][] = [["(팀장 작성) 본사·고객 전달 사항, 요청 사항", "(Trưởng nhóm viết) Nội dung gửi HQ · khách hàng, yêu cầu"]];
const HINT_RESOURCE: [string, string][] = [["(팀장 작성) 리소스 관련 코멘트", "(Trưởng nhóm viết) Nhận xét về nguồn lực"]];

// --------------------------------------------------------------------------- ước lượng kích thước chữ
function textWPt(text: string, size: number) {
  let w = 0;
  for (const ch of text) w += (ch.codePointAt(0) ?? 0) >= 0x2e80 ? 1.0 : 0.55;
  return w * size;
}
export function estLines(text: string, widthIn: number, size: number) {
  const avail = Math.max(widthIn - 0.14, 0.2) * 72;
  let n = 0;
  String(text)
    .split("\n")
    .forEach((ln, i) => {
      const sz = i === 0 ? size : Math.max(size - 2, 7);
      n += Math.max(1, Math.ceil((textWPt(ln, sz) * 1.06) / avail));
    });
  return n;
}
function estRowH(cells: string[], colW: number[], size: number, rowH: number) {
  let need = 0;
  cells.forEach((t, i) => (need = Math.max(need, (estLines(t, colW[i], size) * size * 1.2) / 72 + 0.08)));
  return Math.max(rowH, need);
}
function greedyChunks(hs: number[], maxH: number, maxRows: number) {
  const chunks: number[][] = [];
  let cur: number[] = [];
  let h = 0;
  hs.forEach((rh, idx) => {
    if (cur.length && (h + rh > maxH || cur.length >= maxRows)) {
      chunks.push(cur);
      cur = [];
      h = 0;
    }
    cur.push(idx);
    h += rh;
  });
  if (cur.length) chunks.push(cur);
  return chunks;
}
/** Chia ít trang nhất có thể rồi cân bằng chiều cao giữa các trang (8 việc -> 4 + 4). */
export function balanceChunks(hs: number[], maxH: number, maxRows: number): number[][] {
  if (!hs.length) return [[]];
  const k = greedyChunks(hs, maxH, maxRows).length;
  if (k <= 1) return [hs.map((_, i) => i)];
  const rowsCap = Math.ceil(hs.length / k);
  let lo = Math.max(...hs);
  let hi = Math.max(maxH, Math.max(...hs));
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (greedyChunks(hs, mid, rowsCap).length <= k) hi = mid;
    else lo = mid;
  }
  const best = greedyChunks(hs, hi, rowsCap);
  return best.length <= k ? best : greedyChunks(hs, maxH, maxRows);
}
function chunkByHeight(rows: string[][], colW: number[], size: number, rowH: number, maxH: number, maxRows: number) {
  return balanceChunks(
    rows.map((c) => estRowH(c, colW, size, rowH)),
    maxH,
    maxRows,
  );
}
function panelNeed(w: number, items: [string, string][], hints: [string, string][], scale = 1) {
  let h = 0.4;
  for (const [kr, vn] of items.length ? items : hints) {
    if (kr) h += (estLines(kr, w - 0.3, 10 * scale) * 10 * scale * 1.2) / 72 + 2 / 72;
    if (vn) h += (estLines(vn, w - 0.3, 9 * scale) * 9 * scale * 1.2) / 72 + 2 / 72;
  }
  return h + 0.06;
}

// --------------------------------------------------------------------------- helpers vẽ
const TB_MARGIN: [number, number, number, number] = [1.44, 2.88, 1.44, 2.88]; // pt: 0.02" / 0.04"

function runs(paras: Para[], spaceAfter: number): PptxGenJS.TextProps[] {
  return paras.map(([text, size, bold, color], i) => ({
    text,
    options: { fontSize: size, bold, color, fontFace: FONT, breakLine: i < paras.length - 1, paraSpaceAfter: spaceAfter },
  }));
}

function textbox(
  s: Slide,
  x: number,
  y: number,
  w: number,
  h: number,
  paras: Para[],
  o: { align?: PptxGenJS.HAlign; valign?: PptxGenJS.VAlign; spaceAfter?: number } = {},
) {
  s.addText(runs(paras, o.spaceAfter ?? 2), {
    x,
    y,
    w,
    h,
    margin: TB_MARGIN,
    align: o.align ?? "left",
    valign: o.valign ?? "top",
    fontFace: FONT,
    fit: "none",
    wrap: true,
  });
}

function box(s: Slide, x: number, y: number, w: number, h: number, fill: string | null, line: string | null = null, round = false, dash = false) {
  s.addShape(round ? "roundRect" : "rect", {
    x,
    y,
    w,
    h,
    fill: fill ? { color: fill } : { type: "none" },
    line: line ? { color: line, width: 1, dashType: dash ? "dash" : "solid" } : { type: "none" },
    ...(round ? { rectRadius: 0.06 } : {}),
  });
}

function header(s: Slide, tag: string, titleKr: string, titleVn: string, rightText = "", kpiSafe = false) {
  box(s, 0, 0, SLIDE_W, 0.12, NAVY);
  textbox(s, 0.5, 0.28, 9.0, 0.3, [[tag, 10, true, ORANGE]]);
  textbox(s, 0.5, 0.56, 10.6, 0.5, [[titleKr, 22, true, NAVY]]);
  textbox(s, 0.5, 1.04, rightText || !kpiSafe ? 10.6 : 7.0, 0.35, [[titleVn, 13, false, GRAY]]);
  if (rightText) textbox(s, 9.3, 0.28, 3.55, 0.3, [[rightText, 10, false, GRAY]], { align: "right" });
  box(s, 0.5, 1.45, SLIDE_W - 1.0, 0.025, ORANGE);
}

function titleRuns(s: Slide, x: number, y: number, w: number, h: number, kr: string, vn: string, krSize: number, vnSize: number, cMain: string, cSub: string) {
  s.addText(
    [
      { text: kr + "  ", options: { fontSize: krSize, bold: true, color: cMain, fontFace: FONT } },
      { text: vn, options: { fontSize: vnSize, bold: false, color: cSub, fontFace: FONT } },
    ],
    { x, y, w, h, margin: TB_MARGIN, valign: "top", fit: "none", wrap: true },
  );
}

function panel(s: Slide, x: number, y: number, w: number, h: number, kr: string, vn: string, items: [string, string][], hints: [string, string][] = HINT_NONE, scale = 1) {
  box(s, x, y, w, h, PANEL_BG);
  titleRuns(s, x + 0.15, y + 0.06, w - 0.3, 0.3, kr, vn, 11, 10, INK, GRAY);
  const paras: Para[] = [];
  if (items.length) {
    for (const [k, v] of items) {
      if (k) paras.push([k, 10 * scale, false, INK]);
      if (v) paras.push([v, 9 * scale, false, GRAY]);
    }
  } else {
    for (const [k, v] of hints) {
      paras.push([k, 10 * scale, false, GRAY]);
      paras.push([v, 9 * scale, false, GRAY]);
    }
  }
  textbox(s, x + 0.15, y + 0.38, w - 0.3, Math.max(h - 0.42, 0.2), paras, { spaceAfter: 1 });
}

function kpiCard(s: Slide, x: number, y: number, w: number, h: number, kr: string, vn: string, value: string, sub: string, hi = false) {
  box(s, x, y, w, h, hi ? KPI_HI : PANEL_BG);
  const cMain = hi ? WHITE : INK;
  const cSub = hi ? WHITE : GRAY;
  titleRuns(s, x + 0.1, y + 0.06, w - 0.2, 0.25, kr, vn, 9, 9, cMain, cSub);
  textbox(s, x + 0.1, y + 0.26, w - 0.2, 0.45, [[value, 24, true, cMain]]);
  textbox(s, x + 0.1, y + 0.68, w - 0.2, 0.25, [[sub, 9, false, cSub]]);
}

const BORDER: [PptxGenJS.BorderProps, PptxGenJS.BorderProps, PptxGenJS.BorderProps, PptxGenJS.BorderProps] = [
  { type: "none" },
  { type: "none" },
  { type: "solid", pt: 0.5, color: LINE },
  { type: "none" },
];
const CELL_MARGIN: [number, number, number, number] = [0.025, 0.06, 0.025, 0.06]; // inch

function cell(value: string, o: { size: number; bold?: boolean; color?: string; fill?: string | null; align?: PptxGenJS.HAlign; head?: boolean; rowspan?: number }): PptxGenJS.TableCell {
  const lines = String(value).split("\n");
  const text: PptxGenJS.TableCell[] = lines.map((ln, i) => ({
    text: ln,
    options:
      i === 0
        ? { fontSize: o.size, bold: !!o.bold, color: o.color ?? INK, fontFace: FONT, breakLine: i < lines.length - 1 }
        : { fontSize: Math.max(o.size - 2, 7), bold: false, color: o.head ? HEAD_SUB : GRAY, fontFace: FONT, breakLine: i < lines.length - 1 },
  }));
  return {
    text,
    options: {
      fill: o.fill ? { color: o.fill } : undefined,
      align: o.align ?? "left",
      valign: "middle",
      margin: CELL_MARGIN,
      border: BORDER,
      ...(o.rowspan && o.rowspan > 1 ? { rowspan: o.rowspan } : {}),
    },
  };
}

interface TableOpts {
  rowH?: number;
  headH?: number;
  size?: number;
  aligns?: PptxGenJS.HAlign[];
  statusCol?: number;
  aiCol?: number;
  boldLast?: boolean;
  zebra?: boolean;
  /** gộp ô cột 0: [chỉ số dòng bắt đầu, số dòng, text] */
  merges?: [number, number, string][];
}

/** Vẽ bảng, trả về tổng chiều cao (inch). */
function addTable(s: Slide, x: number, y: number, colW: number[], rows: string[][], headerRow: string[], o: TableOpts = {}) {
  const size = o.size ?? 10;
  const rowH = o.rowH ?? 0.36;
  const headH = o.headH ?? 0.5;
  const zebra = o.zebra ?? true;
  const aligns = o.aligns ?? colW.map(() => "left" as const);
  const heights = rows.map((r) => estRowH(r, colW, size, rowH));
  const totalH = headH + heights.reduce((a, b) => a + b, 0);
  const covered = new Set<string>();
  const mergeAt = new Map<number, [number, string]>();
  for (const [start, span, text] of o.merges ?? []) {
    mergeAt.set(start, [span, text]);
    for (let r = start + 1; r < start + span; r++) covered.add(`${r}`);
  }
  const tRows: PptxGenJS.TableRow[] = [
    headerRow.map((h, j) => cell(h, { size: size - 1, bold: true, color: WHITE, fill: NAVY, align: aligns[j] !== "left" ? "center" : "left", head: true })),
  ];
  rows.forEach((row, i) => {
    const isLast = !!o.boldLast && i === rows.length - 1;
    const bg = isLast ? LAST_ROW_BG : zebra && (i + 1) % 2 === 0 ? LIGHT : WHITE;
    const out: PptxGenJS.TableCell[] = [];
    row.forEach((v, j) => {
      if (j === 0 && covered.has(`${i}`)) return;
      if (j === 0 && mergeAt.has(i)) {
        const [span, text] = mergeAt.get(i)!;
        out.push(cell(text, { size: 10, bold: true, color: NAVY, fill: LIGHT, align: "left", rowspan: span }));
        return;
      }
      let color = INK;
      let bold = isLast;
      let fill: string | null = bg;
      let al = aligns[j];
      if (o.statusCol === j && STATUS_COLOR[v]) {
        color = WHITE;
        bold = true;
        fill = STATUS_COLOR[v];
        al = "center";
      }
      if (o.aiCol === j) {
        color = v === "●" ? ORANGE : GRAY;
        bold = v === "●";
        al = "center";
      }
      out.push(cell(v, { size, bold, color, fill, align: al }));
    });
    tRows.push(out);
  });
  s.addTable(tRows, { x, y, w: colW.reduce((a, b) => a + b, 0), colW, rowH: [headH, ...heights], autoPage: false, fontFace: FONT });
  return totalH;
}

// --------------------------------------------------------------------------- dữ liệu slide
interface MTask {
  no: number;
  client: string;
  name: string;
  period: string;
  qty: number;
  md: number;
  status: string;
  tools: string;
  ai: boolean;
  area: string;
  comment: string;
  highlight: boolean;
  task: Task;
}
interface MData {
  m: Member;
  kr: string;
  vn: string;
  tasks: MTask[];
  ai: { no: number; area: string; tool: string; usage: string; effect: string }[];
  leave: string;
}

const workRow = (t: MTask) => [String(t.no), t.name, t.client, t.period, fmtQty(t.qty), t.md.toFixed(2), t.status, t.tools, t.ai ? "●" : "–"];
const listRow = (t: MTask, n: number) => ["", String(n), t.client, t.name, t.period, fmtQty(t.qty), t.md.toFixed(2), t.status, t.tools, t.ai ? "●" : "–"];
const aiRow = (a: MData["ai"][number]) => [`#${a.no}`, a.area, a.tool, a.usage, a.effect];

function memberTaskHeights(md: MData) {
  return md.tasks.map((t) => {
    let h = estRowH(workRow(t), WORK_CW, 9, 0.34);
    for (const a of md.ai) if (a.no === t.no) h += estRowH(aiRow(a), AI_CW, 9, 0.3);
    if (t.comment) h += (estLines(`#${t.no} ${t.comment}`, 12.3, 9) * 9 * 1.2) / 72 + 0.02;
    return h;
  });
}

function teamText(week: WeekData, prefix: string): [string, string][] {
  return week.teamText.filter((r) => r.key.startsWith(prefix) && (r.kr || r.vn)).map((r) => [r.kr, r.vn]);
}

// --------------------------------------------------------------------------- các slide
function slideSummary(s: Slide, week: WeekData, mds: MData[], ts: ReturnType<typeof teamStats>) {
  const c = week.config;
  header(s, "01 TEAM SUMMARY · 팀장 작성 / Trưởng nhóm viết", `${c.team_name_kr} 주간 보고 | ${c.week_label_kr}`, `Báo cáo tuần ${c.team_name_vn} | ${c.week_label_vn}`);
  const wd = c.write_date ? `${+c.write_date.slice(5, 7)}/${+c.write_date.slice(8, 10)}` : "";
  textbox(s, 0.5, 1.52, 12.3, 0.3, [
    [`기간 Thời gian: ${c.period} · 인원 Nhân sự: ${ts.members} · 작성자 Người viết: ${c.writer} · 작성일 Ngày viết: ${wd}`, 10, false, GRAY],
  ]);
  const cw = 2.34;
  const gap0 = 0.15;
  const cards: [string, string, string, string][] = [
    ["업무", "Công việc", `${ts.n}`, "건 · việc"],
    ["산출물", "Sản phẩm", fmtQty(ts.qty), "개 · sản phẩm"],
    ["총 투입 MD", "Tổng MD", ts.md.toFixed(2), "MD"],
    ["가용 대비", "Tỷ lệ sử dụng", `${(ts.util * 100).toFixed(0)}%`, `${ts.md.toFixed(2)} / ${ts.avail.toFixed(2)} 가용 MD`],
    ["AI 활용 업무", "Việc dùng AI", `${ts.ai}`, `/ ${ts.n} 건 · việc`],
  ];
  cards.forEach((cd, i) => kpiCard(s, 0.5 + i * (cw + gap0), 1.85, cw, 0.95, ...cd, i === 2));

  const all = mds.flatMap((d) => d.tasks.map((t) => [d, t] as const));
  const done = all.filter(([, t]) => t.status === "DONE");
  const hl = done.filter(([, t]) => t.highlight);
  const picked = hl.length ? hl : done;
  const ach: [string, string][] = picked.map(([d, t]) => [`${t.name} 완료 (${d.kr})`, `Hoàn thành ${t.name} (${d.vn})`]);
  const issues: [string, string][] = all
    .filter(([, t]) => t.status !== "DONE")
    .map(([d, t]) => {
      const [kr, vn] = STATUS_TEXT[t.status] ?? [t.status, t.status.toLowerCase()];
      return [`${t.name} — ${kr} (${d.kr})`, `${t.name} — ${vn} (${d.vn})`];
    });

  const gap = 0.15;
  const lw = 7.3;
  const rw = 12.33 - gap - lw;
  type P = [string, string, [string, string][], [string, string][], number];
  const cols: P[][] = [
    [
      ["주요 성과", "Kết quả chính", ach, HINT_NONE, 1.0],
      ["다음 주 계획", "Kế hoạch tuần sau", teamText(week, "next_plan"), HINT_NEXT, 0.8],
    ],
    [
      ["이슈 · 리스크", "Vấn đề · Rủi ro", issues, HINT_NONE, 0.6],
      ["AI 활용 요약", "Tóm tắt sử dụng AI", teamText(week, "ai_summary"), HINT_AI, 0.8],
      ["팀장 코멘트", "Nhận xét trưởng nhóm", teamText(week, "leader_comment"), HINT_LEADER, 0.7],
    ],
  ];
  const colW = [lw, rw];
  const yTop = 2.95;
  const avail = 7.05 - yTop;
  let scale = 1;
  let ch: number[][] = [];
  for (scale of [1.0, 0.92, 0.85, 0.78, 0.72, 0.66]) {
    ch = cols.map((col, ci) => col.map(([, , it, hn, mn]) => Math.max(panelNeed(colW[ci], it, hn, scale), mn)));
    if (ch.every((c) => c.reduce((a, b) => a + b, 0) + gap * (c.length - 1) <= avail)) break;
  }
  cols.forEach((col, ci) => {
    const hs = ch[ci];
    const inner = avail - gap * (col.length - 1);
    const k = inner / hs.reduce((a, b) => a + b, 0);
    let y = yTop;
    const x = ci === 0 ? 0.5 : 0.5 + lw + gap;
    col.forEach(([kr, vn, items, hints], i) => {
      panel(s, x, y, colW[ci], hs[i] * k, kr, vn, items, hints, scale);
      y += hs[i] * k + gap;
    });
  });
}

function slideResource(s: Slide, week: WeekData, mds: MData[], stats: Map<string, MemberStats>, ts: ReturnType<typeof teamStats>) {
  header(s, "02 RESOURCE · 팀장 작성 / Trưởng nhóm viết", "멤버별 투입 리소스 · AI 활용 현황", "Nguồn lực theo thành viên · Tình hình sử dụng AI", week.config.week_label_vn);
  textbox(s, 0.5, 1.52, 12.3, 0.3, [
    [
      "합계 MD = 멤버 업무 표 MD 합 / Tổng MD = cộng MD bảng công việc · 가용 MD = 5 − 휴가·공휴일 / MD khả dụng = 5 − nghỉ phép · lễ · 가용률 = 합계 ÷ 가용 / Tỷ lệ = Tổng ÷ Khả dụng",
      9,
      false,
      GRAY,
    ],
  ]);
  const rows = mds.map((d) => {
    const st = stats.get(d.m.member_id)!;
    return [`${d.kr}\n${d.vn}`, st.md.toFixed(2), st.avail.toFixed(2), `${(st.util * 100).toFixed(0)}%`, String(st.n), fmtQty(st.qty), `${st.done} / ${st.n}`, st.tools, `${st.ai} / ${st.n}`];
  });
  rows.push(["팀 합계\nTổng team", ts.md.toFixed(2), ts.avail.toFixed(2), `${(ts.util * 100).toFixed(0)}%`, String(ts.n), fmtQty(ts.qty), `${ts.done} / ${ts.n}`, "", `${ts.ai} / ${ts.n}`]);
  const hdr = ["멤버\nThành viên", "합계 MD\nTổng MD", "가용 MD\nMD khả dụng", "가용률\nTỷ lệ", "업무\nViệc", "산출물\nSản phẩm", "완료\nXong", "주요 툴\nCông cụ chính", "AI 활용\nDùng AI"];
  const cw = [2.3, 1.1, 1.3, 1.0, 0.9, 1.1, 1.0, 2.4, 1.2];
  const C = "center" as const;
  const L = "left" as const;
  const th = addTable(s, 0.5, 1.9, cw, rows, hdr, { rowH: rows.length <= 8 ? 0.46 : 0.36, headH: 0.55, size: 10, aligns: [L, C, C, C, C, C, C, L, C], boldLast: true });
  const yC = Math.min(1.9 + th + 0.25, 6.0);
  const items = teamText(week, "resource_comment");
  const h = Math.min(Math.max(panelNeed(12.3, items, HINT_RESOURCE), 0.9), 7.05 - yC);
  panel(s, 0.5, yC, 12.3, h, "리소스 코멘트", "Nhận xét nguồn lực", items, HINT_RESOURCE);
}

function taskListPages(mds: MData[]) {
  const flat: [MData, MTask, number][] = [];
  let no = 0;
  for (const d of mds) for (const t of d.tasks) flat.push([d, t, ++no]);
  const ids = chunkByHeight(flat.map(([, t, n]) => listRow(t, n)), LIST_CW, 9, 0.36, 4.5, LIST_ROWS_PER_SLIDE);
  return ids.map((ch) => ch.map((i) => flat[i]));
}

function slideTaskList(s: Slide, week: WeekData, page: [MData, MTask, number][], pi: number, pages: number, ts: ReturnType<typeof teamStats>) {
  const suffix = pages > 1 ? ` (${pi}/${pages})` : "";
  header(s, "03 TASK LIST · 멤버 장표에서 취합 / Tổng hợp từ slide thành viên", "전체 업무 목록 (담당자별)" + suffix, "Danh sách công việc (theo người phụ trách)" + suffix, week.config.week_label_vn);
  textbox(s, 0.5, 1.52, 12.3, 0.3, [[`업무 Công việc ${ts.n} · 산출물 Sản phẩm ${fmtQty(ts.qty)} · 총 MD Tổng MD ${ts.md.toFixed(2)} · AI 활용 Dùng AI ${ts.ai}`, 10, false, GRAY]]);
  const rows = page.map(([, t, n]) => listRow(t, n));
  const merges: [number, number, string][] = [];
  let i = 0;
  while (i < page.length) {
    let j = i;
    while (j + 1 < page.length && page[j + 1][0] === page[i][0]) j++;
    merges.push([i, j - i + 1, `${page[i][0].kr}\n${page[i][0].vn}`]);
    i = j + 1;
  }
  const hdr = ["담당\nPhụ trách", "No", "고객\nKhách hàng", "업무명\nTên công việc", "기간\nThời gian", "수량\nSL", "MD", "상태\nTrạng thái", "사용 툴\nCông cụ", "AI 활용\nDùng AI"];
  const C = "center" as const;
  const L = "left" as const;
  if (rows.length) addTable(s, 0.5, 1.9, LIST_CW, rows, hdr, { rowH: 0.36, headH: 0.55, size: 9, aligns: [L, C, L, L, L, C, C, C, L, C], statusCol: 7, aiCol: 9, zebra: false, merges });
}

function slideMemberWork(s: Slide, d: MData, idx: number, total: number, chunk: MTask[], part: number, parts: number, st: MemberStats) {
  const cont = parts > 1 ? ` (${part}/${parts})` : "";
  header(s, `MEMBER REPORT · ${String(idx).padStart(2, "0")} / ${String(total).padStart(2, "0")}`, `${d.kr} ${d.vn}${cont}`, `개인 업무 보고 · Báo cáo cá nhân · 역할 Vai trò: ${d.m.role_kr} / ${d.m.role_vn}`, "", true);
  const kpis: [string, string][] = [
    ["투입 MD  Tổng MD", st.md.toFixed(2)],
    ["업무  Việc", String(st.n)],
    ["산출물  Sản phẩm", fmtQty(st.qty)],
    ["AI 활용  Dùng AI", String(st.ai)],
  ];
  kpis.forEach(([lab, val], i) => {
    const x = 7.55 + i * 1.33;
    box(s, x, 0.62, 1.25, 0.7, WHITE, LINE, true);
    textbox(s, x + 0.04, 0.64, 1.17, 0.22, [[lab, 7.5, true, GRAY]], { align: "center" });
    textbox(s, x + 0.04, 0.84, 1.17, 0.42, [[val, 18, true, NAVY]], { align: "center" });
  });

  textbox(s, 0.5, 1.52, 8, 0.28, [["① 업무 내역 Nội dung công việc", 11, true, NAVY]]);
  const rows = chunk.map(workRow);
  const hdr = ["#", "업무명\nTên công việc", "고객\nKhách hàng", "기간\nThời gian", "수량\nSL", "MD", "상태\nTrạng thái", "사용 툴\nCông cụ", "AI"];
  const C = "center" as const;
  const L = "left" as const;
  let y: number;
  if (chunk.length) {
    const th = addTable(s, 0.5, 1.82, WORK_CW, rows, hdr, { rowH: rows.length > 5 ? 0.3 : 0.34, headH: 0.45, size: 9, aligns: [C, L, L, L, C, C, C, L, C], statusCol: 6, aiCol: 8 });
    y = 1.82 + th + 0.12;
  } else {
    textbox(s, 0.5, 1.9, 12, 0.35, [["이번 주 등록된 업무 없음 / Chưa có công việc nào trong tuần này", 10, false, GRAY]]);
    y = 2.5;
  }

  const nos = new Set(chunk.map((t) => t.no));
  const aiRows = d.ai.filter((a) => nos.has(a.no));
  const used = new Set<number>();
  for (const a of aiRows) areaIndexes(a.area).forEach((i) => used.add(i));
  for (const t of chunk) if (t.ai) areaIndexes(t.area).forEach((i) => used.add(i));
  textbox(s, 0.5, y, 9, 0.28, [["② AI 활용 Sử dụng AI (해당 영역 오렌지 표시 / tô cam lĩnh vực đã dùng)", 11, true, NAVY]]);
  y += 0.3;
  const chipW = 1.98;
  const chipGap = 0.084;
  AI_AREAS.forEach((a, i) => {
    const on = used.has(i);
    const cx = 0.5 + i * (chipW + chipGap);
    box(s, cx, y, chipW, 0.42, on ? ORANGE : LIGHT, on ? null : LINE, true);
    textbox(
      s,
      cx,
      y,
      chipW,
      0.42,
      [
        [a.kr, 9, true, on ? WHITE : GRAY],
        [a.vn, 7.5, false, on ? WHITE : GRAY],
      ],
      { align: "center", valign: "middle", spaceAfter: 0 },
    );
  });
  y += 0.5;
  if (aiRows.length) {
    const ahdr = ["업무#\nViệc #", "영역\nLĩnh vực", "AI 툴\nCông cụ AI", "활용 내용\nNội dung sử dụng", "효과 (절감 MD 등)\nHiệu quả (MD tiết kiệm…)"];
    const ath = addTable(s, 0.5, y, AI_CW, aiRows.map(aiRow), ahdr, { rowH: aiRows.length <= 3 ? 0.3 : 0.26, headH: 0.42, size: 9, aligns: [C, L, L, L, L] });
    y += ath + 0.1;
  } else {
    textbox(s, 0.5, y, 12, 0.3, [["이번 주 AI 미사용 / Tuần này không dùng AI", 9, false, GRAY]]);
    y += 0.4;
  }

  textbox(s, 0.5, y, 8, 0.28, [["③ 코멘트 · 이슈 Nhận xét · Vấn đề", 11, true, NAVY]]);
  const lines = chunk.filter((t) => t.comment).map((t) => `#${t.no} ${t.comment}`);
  if (d.leave && part === 1) lines.push(d.leave);
  textbox(s, 0.5, y + 0.27, 12.3, Math.max(7.15 - y - 0.27, 0.3), lines.length ? lines.map((l) => [l, 9, false, INK] as Para) : [["-", 9, false, GRAY]], { spaceAfter: 1 });
}

interface LoadedImage {
  data: string;
  w: number;
  h: number;
}

function slideMemberImages(s: Slide, d: MData, idx: number, total: number, chunk: MTask[], part: number, parts: number, images: Map<string, LoadedImage | null>) {
  const cont = parts > 1 ? ` (${part}/${parts})` : "";
  header(s, `MEMBER REPORT · ${String(idx).padStart(2, "0")} / ${String(total).padStart(2, "0")} · 산출물 / Sản phẩm`, `${d.kr} ${d.vn} — 산출물 캡쳐${cont}`, "Ảnh chụp sản phẩm", "업무 #와 같은 번호 · 1 việc 1 ảnh");
  const cols = 3;
  const rowsN = 2;
  const gx = 0.2;
  const gy = 0.15;
  const cellW = (12.33 - gx * (cols - 1)) / cols;
  const cellH = (5.35 - gy * (rowsN - 1)) / rowsN;
  const capH = 0.32;
  chunk.forEach((t, i) => {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const x = 0.5 + c * (cellW + gx);
    const y = 1.6 + r * (cellH + gy);
    box(s, x, y, cellW, cellH - capH, LIGHT, LINE, false, true);
    const img = images.get(t.task.row_id);
    if (img) {
      const bw = cellW - 0.1;
      const bh = cellH - capH - 0.1;
      const k = Math.min(bw / img.w, bh / img.h);
      const iw = img.w * k;
      const ih = img.h * k;
      s.addImage({ data: img.data, x: x + (cellW - iw) / 2, y: y + (cellH - capH - ih) / 2, w: iw, h: ih });
    } else {
      textbox(s, x, y, cellW, cellH - capH, [[`캡쳐 이미지 #${t.no} / Ảnh #${t.no}`, 11, true, GRAY]], { align: "center", valign: "middle" });
    }
    textbox(s, x, y + cellH - capH + 0.02, cellW, capH - 0.02, [[`#${t.no} ${t.name} · ${t.status}`, 9, true, NAVY]], { valign: "middle" });
  });
}

// --------------------------------------------------------------------------- ảnh
async function loadImage(fileId: string): Promise<LoadedImage | null> {
  try {
    const res = await fetch(`/api/image/${fileId}`);
    if (!res.ok) return null;
    const blob = await res.blob();
    const bmp = await createImageBitmap(blob);
    let data: string;
    if (blob.type === "image/png" || blob.type === "image/jpeg") {
      data = await new Promise<string>((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result));
        fr.onerror = reject;
        fr.readAsDataURL(blob);
      });
    } else {
      // webp/khác -> PNG để PowerPoint đọc được
      const cv = document.createElement("canvas");
      cv.width = bmp.width;
      cv.height = bmp.height;
      cv.getContext("2d")!.drawImage(bmp, 0, 0);
      data = cv.toDataURL("image/png");
    }
    const out = { data, w: bmp.width, h: bmp.height };
    bmp.close();
    return out;
  } catch {
    return null;
  }
}

// --------------------------------------------------------------------------- build
export function outputName(week: WeekData) {
  return week.config.write_date ? `Weekly_Report_AEM_${week.config.write_date}.pptx` : "Weekly_Report_AEM.pptx";
}

function prepare(week: WeekData) {
  const members = activeMembers(week.members);
  const aiRows = effectiveAiRows(week.tasks, week.aiUsages, week.lists.ai_tools);
  const mds: MData[] = members.map((m) => {
    const tasks = week.tasks
      .filter((t) => t.member_id === m.member_id)
      .sort((a, b) => a.task_no - b.task_no)
      .map<MTask>((t) => ({
        no: t.task_no,
        client: t.client,
        name: t.task_name,
        period: t.period,
        qty: t.qty,
        md: t.md,
        status: t.status,
        tools: t.tools,
        ai: t.ai_used,
        area: t.ai_area,
        comment: t.comment,
        highlight: t.highlight,
        task: t,
      }));
    return {
      m,
      kr: m.name_kr,
      vn: m.name_vn,
      tasks,
      ai: aiRows.filter((a) => a.member_id === m.member_id).map(({ no, area, tool, usage, effect }) => ({ no, area, tool, usage, effect })),
      leave: m.leave_note,
    };
  });
  return { members, mds };
}

/** Danh sách slide (để xem trước trên trang Xuất báo cáo). */
export function planSlides(week: WeekData): string[] {
  const { mds } = prepare(week);
  const out = ["01 Team Summary", "02 Resource"];
  const pages = taskListPages(mds);
  pages.forEach((_, i) => out.push(`03 Task List${pages.length > 1 ? ` (${i + 1}/${pages.length})` : ""}`));
  for (const d of mds) {
    const parts = memberParts(d);
    parts.forEach((_, i) => out.push(`${d.vn} — công việc${parts.length > 1 ? ` (${i + 1}/${parts.length})` : ""}`));
    const imgs = Math.ceil(d.tasks.length / IMAGES_PER_SLIDE);
    for (let i = 0; i < imgs; i++) out.push(`${d.vn} — ảnh sản phẩm${imgs > 1 ? ` (${i + 1}/${imgs})` : ""}`);
  }
  return out;
}

function memberParts(d: MData): MTask[][] {
  let hs = memberTaskHeights(d);
  if (d.leave) {
    hs = hs.length ? hs : [0];
    hs[0] += 0.18;
  }
  const ids = d.tasks.length ? balanceChunks(hs.slice(0, d.tasks.length), MEMBER_ROWS_H, TASKS_PER_SLIDE) : [[]];
  return ids.map((ch) => ch.map((i) => d.tasks[i]));
}

export async function buildPptx(week: WeekData, onProgress?: (msg: string) => void): Promise<{ blob: Blob; fileName: string; slideCount: number }> {
  const { members, mds } = prepare(week);
  const allTasks = mds.flatMap((d) => d.tasks.map((t) => t.task));
  const stats = new Map(members.map((m) => [m.member_id, memberStats(m, allTasks)]));
  const ts = teamStats(members, allTasks);

  onProgress?.("Đang tải ảnh sản phẩm…");
  const images = new Map<string, LoadedImage | null>();
  let done = 0;
  const queue = allTasks.map((t) => async () => {
    const id = resolveImageId(t, week);
    images.set(t.row_id, id ? await loadImage(id) : null);
    onProgress?.(`Đang tải ảnh ${++done}/${allTasks.length}…`);
  });
  const workers = Array.from({ length: 4 }, async () => {
    while (queue.length) await queue.shift()!();
  });
  await Promise.all(workers);

  onProgress?.("Đang dựng slide…");
  const renderers: ((s: Slide) => void)[] = [];
  renderers.push((s) => slideSummary(s, week, mds, ts));
  renderers.push((s) => slideResource(s, week, mds, stats, ts));
  const pages = taskListPages(mds);
  pages.forEach((p, i) => renderers.push((s) => slideTaskList(s, week, p, i + 1, pages.length, ts)));
  mds.forEach((d, i) => {
    const parts = memberParts(d);
    parts.forEach((ch, p) => renderers.push((s) => slideMemberWork(s, d, i + 1, mds.length, ch, p + 1, parts.length, stats.get(d.m.member_id)!)));
    const imgs: MTask[][] = [];
    for (let k = 0; k < d.tasks.length; k += IMAGES_PER_SLIDE) imgs.push(d.tasks.slice(k, k + IMAGES_PER_SLIDE));
    imgs.forEach((ch, p) => renderers.push((s) => slideMemberImages(s, d, i + 1, mds.length, ch, p + 1, imgs.length, images)));
  });

  const { default: Pptx } = await import("pptxgenjs"); // tải thư viện chỉ khi xuất
  const pres = new Pptx();
  pres.defineLayout({ name: "WR16x9", width: SLIDE_W, height: 7.5 });
  pres.layout = "WR16x9";
  pres.title = `${week.config.team_name_kr} · ${week.config.week_label_kr}`;
  const label = `${week.config.team_name_kr} · ${week.config.week_label_kr}`;
  renderers.forEach((render, i) => {
    const s = pres.addSlide();
    render(s);
    textbox(s, 0.5, 7.15, 8, 0.25, [[label, 8, false, GRAY]]);
    textbox(s, 11.3, 7.15, 1.53, 0.25, [[`${i + 1} / ${renderers.length}`, 8, false, GRAY]], { align: "right" });
  });
  onProgress?.("Đang ghi file…");
  const blob = (await pres.write({ outputType: "blob" })) as Blob;
  return { blob, fileName: outputName(week), slideCount: renderers.length };
}
