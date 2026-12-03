import { z } from "zod";
import { body, route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { browserTicket } from "@/lib/appsScript";
import { logExport, readExportLog } from "@/lib/repo";
import { env } from "@/lib/env";

const fileName = z.string().regex(/^Weekly_Report_AEM(_\d{4}-\d{2}-\d{2})?\.pptx$/, "Tên file không hợp lệ");

/** GET: lịch sử xuất. POST {stage:"ticket"}: cấp vé upload. POST {stage:"log"}: ghi log. */
export const GET = route(async () => {
  await requireUser({ roles: ["admin", "leader"] });
  return { log: await readExportLog() };
});

export const POST = route(async (req) => {
  const me = await requireUser({ roles: ["admin", "leader"] });
  const b = await body(
    req,
    z.discriminatedUnion("stage", [
      z.object({ stage: z.literal("ticket"), fileName }),
      z.object({
        stage: z.literal("log"),
        fileName,
        fileId: z.string().max(100),
        url: z.string().max(500),
        slideCount: z.number().int().min(0).max(1000),
      }),
    ]),
  );
  if (b.stage === "ticket") {
    return browserTicket("uploadPptx", { folderId: env.pptxFolderId, fileName: b.fileName, overwrite: true, maxBytes: 45 * 1024 * 1024 });
  }
  await logExport({ user_id: me.user_id, file_name: b.fileName, drive_file_id: b.fileId, drive_url: b.url, slide_count: b.slideCount });
  return { ok: true };
});
