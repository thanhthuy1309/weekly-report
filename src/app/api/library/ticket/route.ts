import { z } from "zod";
import { body, route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { browserTicket } from "@/lib/appsScript";
import { libraryFolder } from "@/lib/libraryRepo";
import { LIBRARY_EXTS, LIBRARY_MAX_BYTES, LIBRARY_MIME, libraryFileName } from "@/lib/library";

/** Cấp vé để trình duyệt upload file thẳng lên Apps Script. File chỉ vào thư viện khi được ghi ở /api/library. */
export const POST = route(async (req) => {
  await requireUser();
  const { name, ext } = await body(req, z.object({ name: z.string().trim().min(1).max(150), ext: z.enum(LIBRARY_EXTS) }));
  return browserTicket("uploadLibrary", { folderId: libraryFolder(), fileName: libraryFileName(name, ext), mimeType: LIBRARY_MIME[ext], maxBytes: LIBRARY_MAX_BYTES });
});
