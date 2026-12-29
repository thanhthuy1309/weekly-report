import { beforeEach, describe, expect, it, vi } from "vitest";
import { entryFromTask, finished, formatMdWeeks, parseMdWeeks, suggestAiAllowed, summaryByPerson, summaryByType } from "./measure";
import { taskSchema } from "./schemas";
import type { Task, WeekData } from "./types";

// Sheet giả trong bộ nhớ: test không bao giờ chạm Google Sheet thật.
const fake = vi.hoisted(() => ({ sheets: {} as Record<string, (string | number)[][]> }));
vi.mock("server-only", () => ({}));
vi.mock("./env", () => ({ env: { sheetId: "test" } }));
vi.mock("./google", () => ({ sheetsApi: () => { throw new Error("test không được gọi Google"); } }));
vi.mock("./sheets", async (orig) => {
  const real = await orig<typeof import("./sheets")>();
  type T = { sheet: string; header: string[] };
  return {
    ...real,
    forgetTitles: () => {},
    readTables: async (_: string, names: string[]) =>
      Object.fromEntries(
        names.map((n) => {
          const v = fake.sheets[n] ?? [];
          return [n, { sheet: n, header: (v[0] ?? []).map(String), rows: v.slice(1).map((r, i) => ({ rowNumber: i + 2, values: [...r] })) }];
        }),
      ),
    ensureSheet: async (_: string, n: string, header: string[]) => {
      fake.sheets[n] = [[...header]];
      return true;
    },
    ensureColumns: async () => {},
    appendRows: async (_: string, t: T, objs: Record<string, string>[]) => {
      for (const o of objs) fake.sheets[t.sheet].push(t.header.map((h) => o[h] ?? ""));
    },
    updateCells: async (_: string, t: T, ups: { rowNumber: number; fields: Record<string, string> }[]) => {
      for (const u of ups) for (const [k, v] of Object.entries(u.fields)) fake.sheets[t.sheet][u.rowNumber - 1][t.header.indexOf(k)] = v;
    },
  };
});
import { readMeasure, removeMeasure, syncMeasure } from "./measureRepo";

const week = (write_date: string) =>
  ({
    config: { write_date },
    members: [{ member_id: "M01", name_vn: "Thanh" }, { member_id: "M02", name_vn: "Nhã" }],
    lists: { ai_tools: ["Claude"] },
  }) as unknown as WeekData;
const W1 = week("2027-01-08"); // tuần 04/01
const W2 = week("2027-01-15"); // tuần 11/01
const task = (p: Partial<Task> = {}) =>
  ({ row_id: "t1", member_id: "M01", client: "ABC", task_name: "Hero Banner", end: "T4", qty: 2, md: 3, status: "IN PROGRESS", tools: "AEM", comment: "ghi chú", work_type: "Component", ai_allowed: "Có", rework: 1, ...p }) as Task;

beforeEach(() => {
  fake.sheets = {};
});

describe("mapping công việc sang số đo", () => {
  it("đủ các cột; Dùng AI theo công cụ; Ngày xong theo ngày kết thúc", () => {
    expect(entryFromTask(task(), W1, {})).toMatchObject({ done_date: "", person: "Thanh", ticket: "Hero Banner", ai_used: "Không", qty: 2, hours: 24, rework: 1, note: "ghi chú" });
    expect(entryFromTask(task({ status: "DONE", tools: "AEM, Claude" }), W1, {})).toMatchObject({ done_date: "2027-01-06", ai_used: "Có" });
  });
  it("MD các tuần đọc ghi được", () => {
    expect(parseMdWeeks(formatMdWeeks({ "2027-01-11": 2, "2027-01-04": 0.25 }))).toEqual({ "2027-01-04": 0.25, "2027-01-11": 2 });
    expect(parseMdWeeks("")).toEqual({});
  });
});

describe("ghi Nhật ký đo", () => {
  it("lưu nhiều lần chỉ một dòng, qua tuần thì cộng dồn MD", async () => {
    await syncMeasure(W1, [task()], "u1");
    await syncMeasure(W1, [task({ md: 2.5 })], "u1");
    await syncMeasure(W2, [task({ md: 2, status: "DONE", end: "T3" })], "u1");
    const all = await readMeasure();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ hours: 36, done_date: "2027-01-12", md_weeks: { "2027-01-04": 2.5, "2027-01-11": 2 } });
    expect(fake.sheets["Nhật ký đo"][0].slice(0, 12)).toEqual([
      "Ngày xong", "Người làm", "Mã ticket", "Loại việc", "Dự án cho phép AI", "Có dùng AI không", "Khối lượng", "Đơn vị", "Giờ thực tế", "Số lần sửa lại", "Giờ trên mỗi đơn vị", "Ghi chú",
    ]);
    expect(fake.sheets["Nhật ký đo"][1].slice(6, 11)).toEqual([2, "component hoàn thành", 36, 1, 18]);
  });
  it("Không đo: không tạo sheet; đổi qua lại thì ẩn rồi hiện lại đúng dòng cũ", async () => {
    await syncMeasure(W1, [task({ work_type: "Không đo" }), task({ row_id: "t2", work_type: "" })], "u1");
    expect(fake.sheets).toEqual({});
    await syncMeasure(W1, [task()], "u1");
    await syncMeasure(W1, [task({ work_type: "Không đo" })], "u1");
    expect(await readMeasure()).toEqual([]);
    await syncMeasure(W1, [task()], "u1");
    expect(await readMeasure()).toHaveLength(1);
    expect(fake.sheets["Nhật ký đo"]).toHaveLength(2);
  });
  it("xóa công việc thì bỏ số đo; dòng nhập tay trong Sheet vẫn đọc được", async () => {
    await syncMeasure(W1, [task(), task({ row_id: "t2", member_id: "M02" })], "u1");
    await removeMeasure("t1", "u1");
    fake.sheets["Nhật ký đo"].push([46395, "Nhã", "X-1", "Bug", "Không", "Không", 1, "", 4, 0]);
    expect((await readMeasure()).map((e) => [e.person, e.done_date])).toEqual([["Nhã", ""], ["Nhã", "2027-01-08"]]);
  });
});

describe("tổng hợp", () => {
  it("đúng công thức của mẫu, chỉ tính việc đã xong, lọc theo tháng", async () => {
    const d = { status: "DONE" };
    await syncMeasure(W1, [
      task({ ...d, row_id: "a", qty: 2, md: 1, rework: 0 }),
      task({ ...d, row_id: "b", qty: 1, md: 2, rework: 3, ai_allowed: "Không", member_id: "M02", client: "XYZ" }),
      task({ row_id: "c", md: 5 }),
    ], "u1");
    const all = await readMeasure();
    const l = finished(all, "2027-01");
    expect(finished(all, "2027-02")).toEqual([]);
    const c = summaryByType(l).find((s) => s.type === "Component")!;
    expect(c).toMatchObject({ count: 2, qty: 3, hours: 24, perUnit: 8, rework: 1.5, allowedCount: 1, perUnitAllowed: 4, perUnitBanned: 16 });
    expect(summaryByType(l).find((s) => s.type === "Bug")).toMatchObject({ count: 0, perUnit: null });
    expect(summaryByPerson(l)).toEqual([{ person: "Thanh", count: 1, hours: 8 }, { person: "Nhã", count: 1, hours: 16 }]);
    expect([suggestAiAllowed(all, "XYZ"), suggestAiAllowed(all, "khác"), suggestAiAllowed(all, "")]).toEqual(["Không", "", ""]);
  });
});

describe("kiểm tra dữ liệu gửi lên", () => {
  const base = { member_id: "M01", client: "", task_name: "x", start: "T2", end: "T3", qty: 1, md: 1, ai_effect_md: 0, status: "DONE", tools: "", ai_area: "", ai_uses: "", highlight: false, comment: "" };
  it("trang cũ không gửi số đo vẫn lưu được; có loại việc thì phải có cho phép AI", () => {
    expect(taskSchema.safeParse(base).success).toBe(true);
    expect(taskSchema.safeParse({ ...base, work_type: "Bug", ai_allowed: "" }).success).toBe(false);
    expect(taskSchema.safeParse({ ...base, work_type: "Bug", ai_allowed: "Có", rework: 0 }).success).toBe(true);
    expect(taskSchema.safeParse({ ...base, work_type: "Không đo", ai_allowed: "" }).success).toBe(true);
    expect(taskSchema.safeParse({ ...base, work_type: "Lạ" }).success).toBe(false);
  });
});
