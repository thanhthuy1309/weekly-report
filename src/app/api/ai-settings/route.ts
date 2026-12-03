import { z } from "zod";
import { body, route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { DEFAULT_GEMINI_MODEL, getAiSettings, maskKey, saveAiSettings } from "@/lib/aiSettings";
import { testGemini } from "@/lib/translate";
import { HttpError } from "@/lib/errors";

const model = z.string().trim().regex(/^[a-zA-Z0-9._-]{3,80}$/, "Tên model không hợp lệ");
const apiKey = z.string().trim().min(20, "API key quá ngắn").max(200);

/** Admin xem cấu hình Gemini (key đã che). */
export const GET = route(async () => {
  await requireUser({ roles: ["admin"] });
  const s = await getAiSettings(true);
  return { configured: !!s.apiKey, masked: maskKey(s.apiKey), model: s.model, defaultModel: DEFAULT_GEMINI_MODEL, updatedAt: s.updatedAt, updatedBy: s.updatedBy };
});

/** Lưu: apiKey bỏ trống = giữ key cũ; clearKey = xóa key. */
export const PUT = route(async (req) => {
  const me = await requireUser({ roles: ["admin"] });
  const b = await body(req, z.object({ model, apiKey: apiKey.optional().or(z.literal("")), clearKey: z.boolean().optional() }));
  await saveAiSettings({ model: b.model, apiKey: b.clearKey ? "" : b.apiKey || undefined }, me.email || me.user_id);
  return { ok: true };
});

/** Kiểm tra kết nối: dùng key vừa nhập (nếu có) hoặc key đã lưu. */
export const POST = route(async (req) => {
  await requireUser({ roles: ["admin"] });
  const b = await body(req, z.object({ model, apiKey: apiKey.optional().or(z.literal("")) }));
  const key = b.apiKey || (await getAiSettings(true)).apiKey;
  if (!key) throw new HttpError(400, "Nhập API key trước khi kiểm tra");
  const r = await testGemini(key, b.model);
  return { ok: true, ...r };
});
