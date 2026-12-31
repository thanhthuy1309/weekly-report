import { beforeEach, describe, expect, it, vi } from "vitest";
import JSZip from "jszip";
import { canEditLibrary, extOf, filterLibrary, findSkillMd, libraryFileName, type LibraryItem } from "./library";
import { readSkillMd } from "./libraryClient";
import type { SessionUser } from "./types";
import type { Cell, Table } from "./sheets";

const store = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[], trashed: [] as string[], parents: ["lib"], trashFails: false }));
vi.mock("server-only", () => ({}));
vi.mock("./env", () => ({ env: { sheetId: "s", libraryFolderId: "lib" } }));
vi.mock("./google", () => ({ driveApi: () => ({ files: { get: async () => ({ data: { name: "a.md", size: "5", parents: store.parents, trashed: false } }) } }) }));
vi.mock("./appsScript", () => ({
  callAppsScript: async (_: string, p: { fileId: string }) => {
    if (store.trashFails) throw new Error("hỏng");
    store.trashed.push(p.fileId);
  },
}));
vi.mock("./sheetStore", () => {
  const cols = ["id", "name", "kind", "description", "tags", "file_id", "file_name", "size", "owner_id", "created_at", "updated_at", "updated_by", "deleted"];
  const table = (): Table => ({ sheet: "Library", header: cols, rows: store.rows.map((r, i) => ({ rowNumber: i + 2, values: cols.map((c) => (r[c] ?? null) as Cell) })) });
  return { readSheets: async () => [table()], openSheet: async () => table() };
});
vi.mock("./sheets", async (orig) => ({
  ...(await orig<typeof import("./sheets")>()),
  appendRows: async (_: string, __: Table, o: Record<string, unknown>[]) => void store.rows.push(...o),
  updateCells: async (_: string, __: Table, u: { rowNumber: number; fields: object }[]) => u.forEach((x) => Object.assign(store.rows[x.rowNumber - 2], x.fields)),
}));
import { addLibraryItem, deleteLibraryItem, readLibrary, saveLibraryItem } from "./libraryRepo";

const user = (user_id: string, role: SessionUser["role"] = "member"): SessionUser => ({ user_id, role, full_name: user_id, email: "", member_id: "" });
const input = { name: "Review", kind: "prompt" as const, description: "", tags: "" };

describe("quy tắc thư viện", () => {
  it("quyền sửa", () => {
    expect(canEditLibrary(user("a"), "a")).toBe(true);
    expect(canEditLibrary(user("a"), "b")).toBe(false);
    expect(canEditLibrary(user("a"), "")).toBe(false);
    expect(canEditLibrary(user("a", "leader"), "b")).toBe(true);
  });
  it("định dạng và tên file", () => {
    expect([extOf("A.SKILL"), extOf("a.exe"), extOf("md")]).toEqual(["skill", null, null]);
    expect(libraryFileName('Review: PR/AEM "v1".', "md")).toBe("Review PR AEM v1.md");
    expect(libraryFileName("???", "zip")).toBe("khong-ten.zip");
  });
  it("tìm không cần dấu và lọc theo loại", () => {
    const i = { name: "Phân tích đổi mới", kind: "prompt", description: "", tags: "aem", owner_name: "Nhã" } as LibraryItem;
    expect(filterLibrary([i], "phan doi nha", "")).toHaveLength(1);
    expect(filterLibrary([i], "", "skill")).toHaveLength(0);
  });
  it("đọc SKILL.md gần gốc nhất trong gói", async () => {
    expect(findSkillMd(["x/y/SKILL.md", "x/SKILL.md", "__MACOSX/SKILL.md"])).toBe("x/SKILL.md");
    const z = new JSZip();
    z.file("my-skill/SKILL.md", "# Xin chào");
    expect(await readSkillMd(await z.generateAsync({ type: "uint8array" }))).toBe("# Xin chào");
    await expect(readSkillMd(new Uint8Array([1, 2, 3]))).rejects.toThrow("Không mở được");
    await expect(readSkillMd(await new JSZip().file("a.txt", "a").generateAsync({ type: "uint8array" }))).rejects.toThrow("SKILL.md");
  });
});

describe("lưu thư viện", () => {
  beforeEach(() => Object.assign(store, { rows: [], trashed: [], parents: ["lib"], trashFails: false }));

  it("member không sửa, xóa được mục của người khác; leader thì được", async () => {
    const it1 = await addLibraryItem(input, "file-1", user("a"));
    await expect(saveLibraryItem(it1.id, input, undefined, it1.updated_at, user("b"))).rejects.toMatchObject({ status: 403 });
    await expect(deleteLibraryItem(it1.id, user("b"))).rejects.toMatchObject({ status: 403 });
    expect(store.trashed).toEqual([]);
    await deleteLibraryItem(it1.id, user("c", "leader"));
    expect(store.trashed).toEqual(["file-1"]);
    expect(await readLibrary()).toEqual([]);
  });
  it("không nhận file của mục khác hoặc file ngoài thư mục", async () => {
    await addLibraryItem(input, "file-1", user("a"));
    await expect(addLibraryItem(input, "file-1", user("b"))).rejects.toMatchObject({ status: 400 });
    store.parents = ["khac"];
    await expect(addLibraryItem(input, "file-2", user("b"))).rejects.toMatchObject({ status: 400 });
  });
  it("thay file thì bỏ file cũ, bản đã cũ bị từ chối", async () => {
    const it1 = await addLibraryItem(input, "file-1", user("a"));
    await expect(saveLibraryItem(it1.id, input, "file-2", "cũ", user("a"))).rejects.toMatchObject({ status: 409 });
    expect(store.trashed).toEqual([]);
    await saveLibraryItem(it1.id, { ...input, name: "Mới" }, "file-2", it1.updated_at, user("a"));
    expect(store.trashed).toEqual(["file-1"]);
    expect((await readLibrary())[0]).toMatchObject({ name: "Mới", file_id: "file-2", owner_id: "a" });
  });
  it("không dọn được file cũ thì vẫn lưu và trả cảnh báo", async () => {
    const it1 = await addLibraryItem(input, "file-1", user("a"));
    store.trashFails = true;
    expect((await deleteLibraryItem(it1.id, user("a"))).warning).toContain("thùng rác");
    expect(await readLibrary()).toEqual([]);
  });
});
