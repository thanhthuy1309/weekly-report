// Thư viện Prompt & Skills: quy tắc dùng chung giữa server và trình duyệt.
import type { SessionUser } from "./types";

export const LIBRARY_KINDS = ["prompt", "skill"] as const;
export type LibraryKind = (typeof LIBRARY_KINDS)[number];
export const KIND_VN: Record<LibraryKind, string> = { prompt: "Prompt", skill: "Skill" };

export const LIBRARY_EXTS = ["md", "txt", "zip", "skill"] as const;
export type LibraryExt = (typeof LIBRARY_EXTS)[number];
export const LIBRARY_MAX_BYTES = 10 * 1024 * 1024;
export const LIBRARY_MIME: Record<LibraryExt, string> = { md: "text/markdown", txt: "text/plain", zip: "application/zip", skill: "application/zip" };

export interface LibraryItem {
  id: string;
  name: string;
  kind: LibraryKind;
  description: string;
  tags: string; // "aem, review"
  file_name: string;
  size: number;
  owner_id: string;
  owner_name: string;
  updated_at: string;
  updated_by_name: string;
}
export interface LibraryData {
  /** Đã khai báo LIBRARY_FOLDER_ID chưa. */
  configured: boolean;
  items: LibraryItem[];
}

export function extOf(fileName: string): LibraryExt | null {
  const e = /\.([^.]+)$/.exec(fileName)?.[1].toLowerCase() as LibraryExt | undefined;
  return e && LIBRARY_EXTS.includes(e) ? e : null;
}
export const isTextFile = (fileName: string) => ["md", "txt"].includes(extOf(fileName) ?? "");

/** Tên file trên Drive: bỏ ký tự không dùng được trong tên file của Windows. */
export function libraryFileName(name: string, ext: LibraryExt) {
  const base = name
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100)
    .replace(/[. ]+$/, "");
  return `${base || "khong-ten"}.${ext}`;
}

export const splitTags = (tags: string) => [...new Set(tags.split(",").map((t) => t.trim()).filter(Boolean))];

/** Member chỉ sửa, xóa mục của mình; Leader và Admin sửa, xóa mọi mục. */
export const canEditLibrary = (u: Pick<SessionUser, "role" | "user_id">, ownerId: string) => u.role === "admin" || u.role === "leader" || (!!ownerId && u.user_id === ownerId);

/** So khớp không phân biệt hoa thường và dấu tiếng Việt. */
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase();
export function filterLibrary(items: LibraryItem[], query: string, kind: LibraryKind | "") {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return items.filter((i) => {
    if (kind && i.kind !== kind) return false;
    const hay = fold(`${i.name} ${i.description} ${i.tags} ${i.owner_name}`);
    return words.every((w) => hay.includes(w));
  });
}

/** Đường dẫn SKILL.md gần gốc nhất trong gói, không có thì null. */
export function findSkillMd(paths: string[]): string | null {
  return (
    paths
      .filter((p) => /(^|\/)SKILL\.md$/i.test(p) && !p.startsWith("__MACOSX/"))
      .sort((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b))[0] ?? null
  );
}
