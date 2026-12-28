import { beforeEach, describe, expect, it, vi } from "vitest";

const g = vi.hoisted(() => ({ columnCount: 26, batch: vi.fn(), update: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("./google", () => ({
  sheetsApi: () => ({
    spreadsheets: {
      get: async () => ({ data: { sheets: [{ properties: { sheetId: 7, title: "Tasks", gridProperties: { columnCount: g.columnCount } } }] } }),
      batchUpdate: g.batch,
      values: { update: g.update },
    },
  }),
}));
import { ensureColumns } from "./sheets";

const table = (n: number) => ({ sheet: "Tasks", header: Array.from({ length: n }, (_, i) => `c${i}`), rows: [] });

describe("ensureColumns", () => {
  beforeEach(() => {
    g.batch.mockReset();
    g.update.mockReset();
  });
  it("lưới còn chỗ thì chỉ ghi tiêu đề", async () => {
    g.columnCount = 26;
    await ensureColumns("id", table(24), ["roadmap_id"]);
    expect(g.batch).not.toHaveBeenCalled();
    expect(g.update.mock.calls[0][0]).toMatchObject({ range: "'Tasks'!Y1", requestBody: { values: [["roadmap_id"]] } });
  });
  it("lưới đã đầy thì nới cột trước khi ghi", async () => {
    g.columnCount = 24;
    await ensureColumns("id", table(24), ["roadmap_id"]);
    expect(g.batch.mock.calls[0][0].requestBody.requests[0].appendDimension).toEqual({ sheetId: 7, dimension: "COLUMNS", length: 1 });
    expect(g.batch.mock.invocationCallOrder[0]).toBeLessThan(g.update.mock.invocationCallOrder[0]);
  });
  it("đủ cột thì không gọi Google", async () => {
    await ensureColumns("id", table(3), ["C1"]);
    expect(g.update).not.toHaveBeenCalled();
  });
});
