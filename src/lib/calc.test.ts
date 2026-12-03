import { describe, expect, it } from "vitest";
import { availableMd, deriveWeek, mdDays, normImageKey, normalizePhone, periodText } from "./calc";
import { balanceChunks } from "./pptx";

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

describe("số điện thoại liên hệ", () => {
  it("normalizePhone về +84", () => {
    expect(normalizePhone("0912 345 678")).toBe("+84912345678");
    expect(normalizePhone("+84912345678")).toBe("+84912345678");
  });
});
