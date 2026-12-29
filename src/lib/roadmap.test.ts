import { beforeEach, describe, expect, it, vi } from "vitest";
import { COVERAGE, ROADMAP_ITEMS, daysBetween, formatDue, itemsOf, quarterOf, roadmapItem, statusFromTasks, statusOf, subItems, summarize, urgency, type RoadmapEntry } from "./roadmap";

// Sheet giả trong bộ nhớ: test không bao giờ chạm Google Sheet thật.
const fake = vi.hoisted(() => ({ values: null as null | (string | number)[][] }));
vi.mock("server-only", () => ({}));
vi.mock("./env", () => ({ env: { sheetId: "test" } }));
vi.mock("./google", () => ({ sheetsApi: () => { throw new Error("test không được gọi Google"); } }));
vi.mock("./sheets", async (orig) => {
  const real = await orig<typeof import("./sheets")>();
  return {
    ...real,
    forgetTitles: () => {},
    readTables: async (_: string, [n]: string[]) => ({
      [n]: {
        sheet: n,
        header: (fake.values?.[0] ?? []).map(String),
        rows: (fake.values ?? []).slice(1).map((v, i) => ({ rowNumber: i + 2, values: [...v] })),
      },
    }),
    ensureSheet: async (_: string, _t: string, header: string[]) => {
      fake.values = [[...header]];
      return true;
    },
    ensureColumns: async () => {},
    appendRows: async (_: string, t: { header: string[] }, objs: Record<string, string>[]) => {
      for (const o of objs) fake.values!.push(t.header.map((h) => o[h] ?? ""));
    },
    updateCells: async (_: string, t: { header: string[] }, ups: { rowNumber: number; fields: Record<string, string> }[]) => {
      for (const u of ups) for (const [k, v] of Object.entries(u.fields)) fake.values![u.rowNumber - 1][t.header.indexOf(k)] = v;
    },
  };
});
import { readRoadmap, saveRoadmap, syncRoadmapStatus } from "./roadmapRepo";

const done: RoadmapEntry = { status: "DONE", note: "", updated_at: "", updated_by_name: "" };

describe("kế hoạch", () => {
  it("đủ 58 việc, id không trùng, xếp theo hạn", () => {
    expect(ROADMAP_ITEMS).toHaveLength(58);
    expect(new Set(ROADMAP_ITEMS.map((i) => i.id)).size).toBe(58);
    expect(ROADMAP_ITEMS.map((i) => i.due)).toEqual(ROADMAP_ITEMS.map((i) => i.due).sort());
  });
  it("mốc quý trỏ tới việc có thật", () => {
    const ids = new Set(ROADMAP_ITEMS.map((i) => i.id));
    expect(COVERAGE.flatMap((c) => c.ids).every((id) => ids.has(id))).toBe(true);
  });
});

describe("tính toán", () => {
  const a01 = ROADMAP_ITEMS.find((i) => i.id === "a01")!; // hạn 03/01/2027
  it("ngày và quý", () => {
    expect(daysBetween("2026-12-28", "2027-01-04")).toBe(7);
    expect(formatDue("2027-01-04")).toBe("T2 04/01/2027");
    expect([quarterOf("2027-03-31"), quarterOf("2027-04-01")]).toEqual([1, 2]);
  });
  it("quá hạn / sắp tới", () => {
    expect(urgency(a01, "TODO", "2027-01-03")).toBe("soon");
    expect(urgency(a01, "DOING", "2027-01-04")).toBe("late");
    expect(urgency(a01, "DONE", "2027-02-01")).toBe("done");
    expect(urgency(a01, "TODO", "2026-12-01")).toBe("none");
  });
  it("chỉ Xong mới tính vào tiến độ", () => {
    const s = summarize(ROADMAP_ITEMS, { a01: done, a02: { ...done, status: "DOING" } }, "2027-01-05");
    expect(s).toMatchObject({ total: 58, done: 1, doing: 1, late: 1 });
  });
});

describe("việc cả nhóm tách 3 mục con", () => {
  beforeEach(() => {
    fake.values = null;
  });
  it("tách đúng 14 việc, việc họp chung giữ một dòng", () => {
    const all = ROADMAP_ITEMS.filter((i) => i.owner === "all");
    const split = all.filter((i) => subItems(i.id).length);
    expect(split).toHaveLength(14);
    expect(split.every((i) => subItems(i.id).length === 3)).toBe(true);
    expect(all.filter((i) => !split.includes(i)).map((i) => i.id)).toEqual(["a02", "a06", "a20", "b08", "c06", "d07"]);
    expect(roadmapItem("a07-m2")).toMatchObject({ owner: "m2", parentId: "a07" });
  });
  it("việc cha chỉ Xong khi đủ 3 người, mỗi người tính phần mình", () => {
    const p = { "a07-m1": done, "a07-m2": done };
    expect(statusOf(p, "a07")).toBe("DOING");
    expect(statusOf({ ...p, "a07-m3": done }, "a07")).toBe("DONE");
    expect(statusOf({}, "a07")).toBe("TODO");
    expect([summarize(itemsOf("m1"), p, "2027-01-05").done, summarize(itemsOf("m3"), p, "2027-01-05").done]).toEqual([1, 0]);
  });
  it("giữ tiến độ đã lưu trước khi tách, bỏ tích một người thì mở lại", () => {
    expect(statusOf({ a07: done }, "a07")).toBe("DONE");
    expect(statusOf({ a07: done, "a07-m1": { ...done, status: "TODO" } }, "a07")).toBe("DOING");
  });
  it("ghi được mục con và ghi chú việc cha, không ghi trạng thái việc cha", async () => {
    await saveRoadmap("a07-m1", { status: "DONE" }, "", "u1");
    await saveRoadmap("a07", { note: "đo xong tuần 1" }, "", "u1");
    await expect(saveRoadmap("a07", { status: "DONE" }, "", "u1")).rejects.toMatchObject({ status: 400 });
    expect(await readRoadmap()).toMatchObject({ "a07-m1": { status: "DONE" }, a07: { status: "TODO", note: "đo xong tuần 1" } });
  });
  it("công việc gắn mục con thì tự cập nhật, gắn việc cha cũ thì chỉ nhắc", async () => {
    expect(await syncRoadmapStatus("a07-m2", async () => [{ roadmap_id: "a07-m2", status: "DONE" }], "u2")).toEqual({ changed: "DONE" });
    expect((await syncRoadmapStatus("a07", async () => [{ roadmap_id: "a07", status: "DONE" }], "u2")).warning).toContain("đã tách");
    expect(await readRoadmap()).not.toHaveProperty("a07");
  });
});

describe("lưu tiến độ", () => {
  beforeEach(() => {
    fake.values = null;
  });
  it("chưa có sheet thì đọc ra rỗng, lần ghi đầu tạo sheet", async () => {
    expect(await readRoadmap()).toEqual({});
    await saveRoadmap("a01", { status: "DOING" }, "", "u1");
    expect((await readRoadmap()).a01).toMatchObject({ status: "DOING", note: "", updated_by: "u1" });
  });
  it("sửa ghi chú giữ nguyên trạng thái và không thêm dòng", async () => {
    const r = await saveRoadmap("a01", { status: "DOING" }, "", "u1");
    await saveRoadmap("a01", { note: "xong 2/3" }, r.updated_at, "u2");
    expect((await readRoadmap()).a01).toMatchObject({ status: "DOING", note: "xong 2/3", updated_by: "u2" });
    expect(fake.values).toHaveLength(2);
  });
  it("bản cũ bị từ chối 409, việc lạ 404", async () => {
    await saveRoadmap("a01", { status: "DONE" }, "", "u1");
    await expect(saveRoadmap("a01", { status: "TODO" }, "", "u2")).rejects.toMatchObject({ status: 409 });
    await expect(saveRoadmap("zzz", { status: "TODO" }, "", "u2")).rejects.toMatchObject({ status: 404 });
    expect((await readRoadmap()).a01.status).toBe("DONE");
  });
  it("trùng dòng thì lấy dòng mới nhất", async () => {
    fake.values = [
      ["item_id", "title", "status", "note", "updated_at", "updated_by"],
      ["a01", "", "DONE", "", "2027-01-02T00:00:00.000Z", "u1"],
      ["a01", "", "TODO", "", "2027-01-01T00:00:00.000Z", "u2"],
    ];
    expect((await readRoadmap()).a01.status).toBe("DONE");
  });
});

describe("tự đổi trạng thái theo công việc", () => {
  const t = (status: string, roadmap_id = "a01") => ({ status, roadmap_id });
  beforeEach(() => {
    fake.values = null;
  });
  it("tất cả DONE thì Xong, còn việc chưa DONE thì Đang làm, không gắn thì bỏ qua", () => {
    expect(statusFromTasks([t("DONE"), t("DONE"), t("HOLDING", "a02")], "a01")).toBe("DONE");
    expect(statusFromTasks([t("DONE"), t("WAITING F/B")], "a01")).toBe("DOING");
    expect(statusFromTasks([t("DONE", "")], "a01")).toBeNull();
  });
  it("ghi trạng thái mới, giữ ghi chú, mở lại việc đã Xong", async () => {
    await saveRoadmap("a01", { note: "ghi chú" }, "", "u1");
    expect(await syncRoadmapStatus("a01", async () => [t("DONE")], "u2")).toEqual({ changed: "DONE" });
    expect((await readRoadmap()).a01).toMatchObject({ status: "DONE", note: "ghi chú", updated_by: "u2" });
    expect(await syncRoadmapStatus("a01", async () => [t("DONE")], "u3")).toEqual({});
    expect(await syncRoadmapStatus("a01", async () => [t("DONE"), t("IN PROGRESS")], "u3")).toEqual({ changed: "DOING" });
  });
  it("lỗi thì trả warning, không ném lỗi", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await syncRoadmapStatus("a01", async () => { throw new Error("mất mạng"); }, "u1");
    expect(r.warning).toContain("mất mạng");
  });
});
