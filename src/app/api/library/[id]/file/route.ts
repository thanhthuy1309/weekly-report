import { Readable } from "stream";
import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { driveApi } from "@/lib/google";
import { getLibraryItem } from "@/lib/libraryRepo";

type Ctx = { params: Promise<{ id: string }> };

/** Tải file của một mục. Trả dạng stream vì Vercel giới hạn 4,5 MB với phản hồi thường. */
export const GET = route<Ctx>(async (_req, { params }) => {
  await requireUser();
  const { id } = await params;
  const item = await getLibraryItem(id);
  const res = await driveApi().files.get({ fileId: item.file_id, alt: "media", supportsAllDrives: true }, { responseType: "stream" });
  return new Response(Readable.toWeb(res.data as Readable) as ReadableStream, {
    headers: {
      // luôn là file tải về, không để trình duyệt mở nội dung do người dùng upload
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(item.file_name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
