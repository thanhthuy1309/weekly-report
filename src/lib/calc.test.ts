import { describe, expect, it } from "vitest";
import { aiSummaryLines, availableMd, deriveWeek, FIXED_RESOURCE_COMMENT, leaderCommentRows, mdDays, mergeAiSummary, mergeLeaderComments, normImageKey, normalizePhone, periodText, withFixedResourceComment } from "./calc";
import type { Member } from "./types";
import { balanceChunks } from "./pptx";

function member(id: string, order: number): Member {
  return {
    member_id: id,
    name_kr: "",
    name_vn: "",
    role_kr: "",
    role_vn: "",
    available_md: 5,
    leave_day: "",
    leave_note: "",
    leave_plan: "",
    leave_plan_note: "",
    active: true,
    sort_order: order,
  };
}

describe("deriveWeek", () => {
  it("viết Thứ Hai -> tuần trước", () => {
    const w = deriveWeek("2026-12-07")!;
    expect(w.week_start_iso).toBe("2026-11-30");
    expect(w.week_label_kr).toBe("2026년 12월 1주차"); // Thứ Năm 03/12 -> tháng 12
    expect(w.period).toBe("11/30 (월 T2) – 12/04 (금 T6)");
  });
  it("viết giữa tuần -> chính tuần đó", () => {
    expect(deriveWeek("2026-12-02")!.week_start_iso).toBe("2026-11-30");
  });
  it("ngày sai -> null", () => {
    expect(deriveWeek("")).toBeNull();
  });
});

describe("ngày & MD", () => {
  it("periodText / mdDays", () => {
    expect(periodText("T2", "T2")).toBe("월 · T2");
    expect(periodText("T4", "T5")).toBe("수~목 · T4–T5");
    expect(mdDays("T2", "T6")).toBe(5);
    expect(mdDays("T3", "T3")).toBe(1);
  });
  it("availableMd trừ ngày nghỉ", () => {
    expect(availableMd("T5,T6", 5)).toBe(3);
    expect(availableMd("", 5)).toBe(5);
  });
});

describe("normImageKey (giống Python)", () => {
  it("bỏ thư mục, đuôi, số 0 đầu", () => {
    expect(normImageKey("img/M03_01.png")).toBe("m03_1");
    expect(normImageKey("M03-1.JPG")).toBe("m03_1");
    expect(normImageKey("cover.png")).toBe("cover");
  });
});

describe("balanceChunks", () => {
  it("8 việc cao bằng nhau -> 4 + 4", () => {
    expect(balanceChunks(Array(8).fill(0.5), 3.0, 8).map((c) => c.length)).toEqual([4, 4]);
  });
  it("vừa 1 trang -> 1 trang", () => {
    expect(balanceChunks([0.5, 0.5], 3.0, 8)).toEqual([[0, 1]]);
  });
});

describe("nhận xét việc chưa xong", () => {
  const members = [member("M01", 1), member("M02", 2)];
  const task = (p: Partial<{ status: string; task_name: string; member_id: string; task_no: number }>) => ({
    status: "MODIFYING",
    task_name: "Design document",
    member_id: "M01",
    task_no: 1,
    ...p,
  });

  it("thêm dòng còn thiếu, giữ dòng đã viết, không thêm trùng", () => {
    const out = mergeLeaderComments(
      [
        { vn: "Nhận xét tay", kr: "수동" },
        { vn: "Hoàn thành Design document", kr: "완료" },
      ],
      [task({}), task({ task_name: "Bài tập", task_no: 2, member_id: "M02" })],
      members,
    );
    expect(out.map((l) => l.vn)).toEqual(["Nhận xét tay", "Hoàn thành Design document", "Hoàn thành Bài tập"]);
    expect(out[1].kr).toBe("완료");
    expect(out[2].kr).toBe("");
  });

  it("gỡ đúng câu khi việc đã DONE, cùng tên với việc chưa xong thì giữ", () => {
    const out = mergeLeaderComments(
      [{ vn: "Hoàn thành Đã xong", kr: "" }, { vn: "Hoàn thành Còn lại", kr: "남음" }],
      [task({ status: "DONE", task_name: "Đã xong" }), task({ status: "DONE", task_name: "Còn lại" }), task({ task_name: "Còn lại", task_no: 2 })],
      members,
    );
    expect(out.map((l) => l.vn)).toEqual(["Hoàn thành Còn lại"]);
  });

  it("bỏ tên trống và gom cùng một tên", () => {
    const out = mergeLeaderComments([], [task({ task_name: "  " }), task({ task_name: "Một" }), task({ task_name: "Một", task_no: 2 })], members);
    expect(out).toEqual([{ vn: "Hoàn thành Một", kr: "" }]);
    expect(leaderCommentRows(out)).toEqual([{ key: "leader_comment", vn: "Hoàn thành Một", kr: "" }]);
    expect(leaderCommentRows([{ vn: "A", kr: "" }, { vn: "B", kr: "b" }]).map((r) => r.key)).toEqual(["leader_comment_1", "leader_comment_2"]);
  });
});

describe("tóm tắt sử dụng AI", () => {
  const tools = ["Claude", "Gemini", "Notebooklm", "Chat GPT", "Copilot", "Muse", "Flow"];
  const row = (tools: string, area: string, md: number) => ({ tools, ai_area: area, ai_effect_md: md });

  it("đúng câu đang có trên sheet: tổ hợp công cụ theo danh mục, lĩnh vực một lần, tổng MD", () => {
    const tasks = [
      row("Claude", "컴포넌트 개발 / Phát triển component", 0.25),
      row("Claude, Flow", "컴포넌트 개발 / Phát triển component", 0.75),
      row("Muse, Claude, Gemini", "기타 / Khác", 0.5),
      row("Chat GPT, Python", "콘텐츠 작성·이관 / Nhập · chuyển nội dung", 0.5),
      row("AEM, Chat GPT", "디버깅 / Debug", 0.5),
      row("AEM, Python", "기타 / Khác", 1),
    ];
    expect(aiSummaryLines(tasks, tools)).toEqual([
      {
        vn: "Dùng Claude · Claude, Flow · Claude, Gemini, Muse · Chat GPT (Phát triển component · Khác · Nhập · chuyển nội dung · Debug)",
        kr: "Claude · Claude, Flow · Claude, Gemini, Muse · Chat GPT 활용 (컴포넌트 개발 · 기타 · 콘텐츠 작성·이관 · 디버깅)",
      },
      {
        vn: "AI tạo bản nháp, người kiểm tra → tiết kiệm khoảng 2.5 MD",
        kr: "초안 생성 후 사람이 검수 → 약 2.5 MD 절감",
      },
    ]);
    const lines = aiSummaryLines(tasks, tools);
    expect(mergeAiSummary(lines, tasks, tools)).toEqual(lines);
  });

  it("không có task dùng AI thì không thêm dòng; dòng viết tay được giữ, dòng mẫu bị thay", () => {
    expect(aiSummaryLines([row("AEM, Python", "기타 / Khác", 1)], tools)).toEqual([]);
    const custom = { vn: "Tuần này thử Copilot cho tài liệu", kr: "문서" };
    const stale = { vn: "Dùng Claude (Debug)", kr: "Claude 활용 (디버깅)" };
    const out = mergeAiSummary([custom, stale], [row("Claude", "번역 / Dịch", 1)], tools);
    expect(out.map((l) => l.vn)).toEqual(["Dùng Claude (Dịch)", "AI tạo bản nháp, người kiểm tra → tiết kiệm khoảng 1 MD", "Tuần này thử Copilot cho tài liệu"]);
  });
});

describe("nhận xét nguồn lực cố định", () => {
  it("giữ các nhóm khác và thay mọi dòng resource_comment bằng một câu", () => {
    const out = withFixedResourceComment([
      { key: "next_plan_1", kr: "계획", vn: "Kế hoạch" },
      { key: "resource_comment", kr: "다른 문장", vn: "Câu khác" },
      { key: "resource_comment_2", kr: "추가", vn: "Thêm" },
      { key: "leader_comment", kr: "코멘트", vn: "Nhận xét" },
    ]);
    expect(out.map((r) => r.key)).toEqual(["next_plan_1", "leader_comment", "resource_comment"]);
    expect(out[2]).toEqual({ key: "resource_comment", ...FIXED_RESOURCE_COMMENT });
    expect(out[2].vn).toBe("Không ai quá tải, tuần sau giữ nguyên phân công");
    expect(out[2].kr).toBe("과부하 인원 없음, 다음 주 배치 변경 없음");
  });
});

describe("số điện thoại liên hệ", () => {
  it("normalizePhone về +84", () => {
    expect(normalizePhone("0912 345 678")).toBe("+84912345678");
    expect(normalizePhone("+84912345678")).toBe("+84912345678");
  });
});
