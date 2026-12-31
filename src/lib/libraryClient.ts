"use client";
import { findSkillMd, isTextFile, type LibraryItem } from "./library";

/** Nội dung chữ của một mục: file .md/.txt, hoặc SKILL.md trong gói (giải nén ngay trên trình duyệt). */
export async function loadLibraryText(item: Pick<LibraryItem, "id" | "file_name">): Promise<string> {
  const res = await fetch(`/api/library/${item.id}/file`, { cache: "no-store" });
  if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? `Lỗi ${res.status}`);
  if (isTextFile(item.file_name)) return res.text();
  return readSkillMd(await res.arrayBuffer());
}

export async function readSkillMd(data: ArrayBuffer | Uint8Array): Promise<string> {
  const { default: JSZip } = await import("jszip");
  let zip;
  try {
    zip = await JSZip.loadAsync(data);
  } catch {
    throw new Error("Không mở được gói này, file có thể bị hỏng hoặc không phải file zip");
  }
  const path = findSkillMd(Object.keys(zip.files));
  if (!path) throw new Error("Gói này không có file SKILL.md để xem hoặc copy. Bạn vẫn download được cả gói.");
  return zip.files[path].async("string");
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Safari chỉ cho copy ngay lúc bấm, còn ở danh sách phải chờ tải file xong
    throw new Error("Trình duyệt không cho copy trực tiếp. Bấm Xem rồi bấm Copy trong khung nội dung.");
  }
}
