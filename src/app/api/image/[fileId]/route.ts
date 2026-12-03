import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { driveApi } from "@/lib/google";
import { HttpError } from "@/lib/errors";

type Ctx = { params: Promise<{ fileId: string }> };

/** Proxy ảnh từ Drive (Service Account có quyền đọc) cho người đã đăng nhập. */
export const GET = route<Ctx>(async (_req, { params }) => {
  await requireUser();
  const { fileId } = await params;
  if (!/^[\w-]{10,100}$/.test(fileId)) throw new HttpError(400, "fileId không hợp lệ");
  const meta = await driveApi().files.get({ fileId, fields: "mimeType, size", supportsAllDrives: true });
  const mime = meta.data.mimeType ?? "";
  if (!mime.startsWith("image/")) throw new HttpError(400, "Không phải ảnh");
  const res = await driveApi().files.get({ fileId, alt: "media", supportsAllDrives: true }, { responseType: "arraybuffer" });
  return new Response(res.data as ArrayBuffer, {
    headers: {
      "Content-Type": mime,
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
