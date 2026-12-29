import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  COVERAGE,
  ROADMAP_ITEMS,
  daysBetween,
  formatDue,
  itemsOf,
  linkedItem,
  normalizeLink,
  personStatus,
  quarterOf,
  statusFromTasks,
  statusOf,
  summarize,
  urgency,
  type Owner,
  type RoadmapData,
  type RoadmapEntry,
  type RoadmapStatus,
  type SubItem,
} from "./roadmap";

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
import { addSubItem, deleteSubItem, readRoadmap, saveRoadmap, saveSubItem, syncRoadmapStatus } from "./roadmapRepo";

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
    const s = summarize(ROADMAP_ITEMS, (i) => statusOf({ progress: { a01: done, a02: { ...done, status: "DOING" } }, subs: [] }, i.id), "2027-01-05");
    expect(s).toMatchObject({ total: 58, done: 1, doing: 1, late: 1 });
  });
});

describe("trạng thái theo mục con", () => {
  let n = 0;
  const sub = (item_id: string, owner: Owner, status: RoadmapStatus): SubItem => ({ id: `${item_id}.${n++}`, item_id, owner, status, title: "x", updated_at: "", updated_by_name: "" });
  const data = (...subs: SubItem[]): RoadmapData => ({ progress: { a07: done }, subs });
  const a07 = ROADMAP_ITEMS.find((i) => i.id === "a07")!; // cả nhóm
  const a01 = ROADMAP_ITEMS.find((i) => i.id === "a01")!; // m1 phụ trách
  it("việc cha Xong khi mọi mục con xong; không có mục con thì theo trạng thái đã lưu", () => {
    expect(statusOf(data(), "a07")).toBe("DONE");
    expect(statusOf(data(sub("a07", "m1", "TODO")), "a07")).toBe("TODO");
    expect(statusOf(data(sub("a07", "m1", "DONE"), sub("a07", "m2", "TODO")), "a07")).toBe("DOING");
    expect(statusOf(data(sub("a07", "m1", "DONE"), sub("a07", "all", "DONE")), "a07")).toBe("DONE");
  });
  it("việc cả nhóm: mỗi người tính mục của mình và mục cả nhóm", () => {
    const d = data(sub("a07", "m1", "DONE"), sub("a07", "m2", "TODO"));
    expect([personStatus(d, a07, "m1"), personStatus(d, a07, "m2"), personStatus(d, a07, "m3")]).toEqual(["DONE", "TODO", "DOING"]);
    d.subs.push(sub("a07", "all", "TODO"));
    expect(personStatus(d, a07, "m1")).toBe("DOING");
  });
  it("giao mục con cho người khác: họ thấy việc đó, người phụ trách vẫn đợi đủ mục", () => {
    const d = data(sub("a01", "m2", "DONE"), sub("a01", "m1", "TODO"));
    expect(itemsOf(d, "m2")).toContain(a01);
    expect(itemsOf(d, "m3")).not.toContain(a01);
    expect([personStatus(d, a01, "m2"), personStatus(d, a01, "m1")]).toEqual(["DONE", "DOING"]);
  });
  it("liên kết công việc: mục con trỏ về việc cha, mục viết cứng cũ đưa về việc cha", () => {
    expect(linkedItem("a07.1b2c3d4e")).toBe(a07);
    expect([normalizeLink("a07-m1"), normalizeLink("mt02-m3"), normalizeLink("a07.1b2c"), normalizeLink("a15a"), normalizeLink("")]).toEqual(["a07", "mt02", "a07.1b2c", "a15a", ""]);
  });
});

describe("lưu mục con", () => {
  beforeEach(() => {
    fake.sheets = {};
  });
  it("thêm (tự tạo sheet), sửa, tích, xóa", async () => {
    const a = await addSubItem("a07", { title: "Nộp mẫu", owner: "m2" }, "u1");
    const b = await addSubItem("a07", { title: "Gộp số liệu", owner: "all" }, "u1");
    expect(a.id).toMatch(/^a07\./);
    const a2 = await saveSubItem(a.id, { status: "DONE" }, a.updated_at, "u2");
    await saveSubItem(a.id, { title: "Nộp mẫu đo" }, a2.updated_at, "u2");
    expect((await readRoadmap()).subs).toMatchObject([
      { id: a.id, title: "Nộp mẫu đo", owner: "m2", status: "DONE", updated_by: "u2" },
      { id: b.id, status: "TODO" },
    ]);
    await deleteSubItem(a.id, "u1");
    expect((await readRoadmap()).subs.map((s) => s.id)).toEqual([b.id]);
    expect(fake.sheets.Roadmap_Subitems).toHaveLength(3); // chỉ đánh dấu xóa
    await expect(saveSubItem(a.id, { status: "TODO" }, null, "u1")).rejects.toMatchObject({ status: 404 });
  });
  it("bản cũ bị từ chối 409, việc cha lạ 404", async () => {
    const a = await addSubItem("a07", { title: "x", owner: "m1" }, "u1");
    await expect(saveSubItem(a.id, { status: "DONE" }, "cũ", "u2")).rejects.toMatchObject({ status: 409 });
    await expect(addSubItem("zzz", { title: "x", owner: "m1" }, "u1")).rejects.toMatchObject({ status: 404 });
  });
  it("có mục con thì không đổi trực tiếp trạng thái việc cha, ghi chú vẫn lưu được", async () => {
    const a = await addSubItem("a07", { title: "x", owner: "m1" }, "u1");
    await expect(saveRoadmap("a07", { status: "DONE" }, "", "u1")).rejects.toMatchObject({ status: 409 });
    const r = await saveRoadmap("a07", { note: "ghi chú" }, "", "u1");
    await deleteSubItem(a.id, "u1");
    expect((await saveRoadmap("a07", { status: "DONE" }, r.updated_at, "u1")).note).toBe("ghi chú");
  });
  it("công việc gắn mục con thì mục con tự đổi, gắn việc cha có mục con thì chỉ nhắc", async () => {
    const a = await addSubItem("a07", { title: "x", owner: "m1" }, "u1");
    expect(await syncRoadmapStatus(a.id, async () => [{ roadmap_id: a.id, status: "DONE" }], "u2")).toEqual({ changed: "DONE" });
    expect((await readRoadmap()).subs[0].status).toBe("DONE");
    expect((await syncRoadmapStatus("a07", async () => [{ roadmap_id: "a07", status: "DONE" }], "u2")).warning).toContain("mục con");
    expect((await readRoadmap()).rows).toEqual({});
  });
  it("dòng mục con viết cứng cũ trong sheet Roadmap được bỏ qua", async () => {
    fake.sheets.Roadmap = [["item_id", "title", "status", "note", "updated_at", "updated_by"], ["a07-m1", "", "DONE", "", "2026-12-29", "u1"]];
    expect((await readRoadmap()).rows).toEqual({});
  });
});

describe("lưu tiến độ", () => {
  beforeEach(() => {
    fake.sheets = {};
  });
  it("chưa có sheet thì đọc ra rỗng, lần ghi đầu tạo sheet", async () => {
    expect(await readRoadmap()).toEqual({ rows: {}, subs: [] });
    await saveRoadmap("a01", { status: "DOING" }, "", "u1");
    expect((await readRoadmap()).rows.a01).toMatchObject({ status: "DOING", note: "", updated_by: "u1" });
  });
  it("sửa ghi chú giữ nguyên trạng thái và không thêm dòng", async () => {
    const r = await saveRoadmap("a01", { status: "DOING" }, "", "u1");
    await saveRoadmap("a01", { note: "xong 2/3" }, r.updated_at, "u2");
    expect((await readRoadmap()).rows.a01).toMatchObject({ status: "DOING", note: "xong 2/3", updated_by: "u2" });
    expect(fake.sheets.Roadmap).toHaveLength(2);
  });
  it("bản cũ bị từ chối 409, việc lạ 404", async () => {
    await saveRoadmap("a01", { status: "DONE" }, "", "u1");
    await expect(saveRoadmap("a01", { status: "TODO" }, "", "u2")).rejects.toMatchObject({ status: 409 });
    await expect(saveRoadmap("zzz", { status: "TODO" }, "", "u2")).rejects.toMatchObject({ status: 404 });
    expect((await readRoadmap()).rows.a01.status).toBe("DONE");
  });
  it("trùng dòng thì lấy dòng mới nhất", async () => {
    fake.sheets.Roadmap = [
      ["item_id", "title", "status", "note", "updated_at", "updated_by"],
      ["a01", "", "DONE", "", "2027-01-02T00:00:00.000Z", "u1"],
      ["a01", "", "TODO", "", "2027-01-01T00:00:00.000Z", "u2"],
    ];
    expect((await readRoadmap()).rows.a01.status).toBe("DONE");
  });
});

describe("tự đổi trạng thái theo công việc", () => {
  const t = (status: string, roadmap_id = "a01") => ({ status, roadmap_id });
  beforeEach(() => {
    fake.sheets = {};
  });
  it("tất cả DONE thì Xong, còn việc chưa DONE thì Đang làm, không gắn thì bỏ qua", () => {
    expect(statusFromTasks([t("DONE"), t("DONE"), t("HOLDING", "a02")], "a01")).toBe("DONE");
    expect(statusFromTasks([t("DONE"), t("WAITING F/B")], "a01")).toBe("DOING");
    expect(statusFromTasks([t("DONE", "")], "a01")).toBeNull();
  });
  it("ghi trạng thái mới, giữ ghi chú, mở lại việc đã Xong", async () => {
    await saveRoadmap("a01", { note: "ghi chú" }, "", "u1");
    expect(await syncRoadmapStatus("a01", async () => [t("DONE")], "u2")).toEqual({ changed: "DONE" });
    expect((await readRoadmap()).rows.a01).toMatchObject({ status: "DONE", note: "ghi chú", updated_by: "u2" });
    expect(await syncRoadmapStatus("a01", async () => [t("DONE")], "u3")).toEqual({});
    expect(await syncRoadmapStatus("a01", async () => [t("DONE"), t("IN PROGRESS")], "u3")).toEqual({ changed: "DOING" });
  });
  it("lỗi thì trả warning, không ném lỗi", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await syncRoadmapStatus("a01", async () => { throw new Error("mất mạng"); }, "u1");
    expect(r.warning).toContain("mất mạng");
  });
});
