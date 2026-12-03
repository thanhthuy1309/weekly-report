import { z } from "zod";
import { body, route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { DEFAULT_GEMINI_MODEL, getAiState, isUsable, maskKey, setConfig } from "@/lib/aiSettings";

const modelSchema = z.string().trim().regex(/^[a-zA-Z0-9._-]{3,80}$/, "Tên model không hợp lệ");

/** Admin xem cấu hình Gemini và danh sách khóa (đã che). */
export const GET = route(async () => {
  await requireUser({ roles: ["admin"] });
  const { cfg, keys } = await getAiState(true);
  const primary = keys.find((k) => k.primary) ?? keys[0];
  const now = Date.now();
  return {
    model: cfg.model,
    defaultModel: DEFAULT_GEMINI_MODEL,
    autoRotate: cfg.autoRotate,
    keys: keys.map((k) => ({
      id: k.id,
      label: k.label,
      masked: k.apiKey ? maskKey(k.apiKey) : "(không giải mã được, hãy xóa và nhập lại)",
      enabled: k.enabled,
      primary: k.id === primary?.id,
      current: k.id === (cfg.currentId || primary?.id),
      status: !k.enabled ? "off" : !k.apiKey ? "invalid" : k.status === "quota" && !isUsable(k, now) ? "quota" : k.status === "invalid" ? "invalid" : "ok",
      cooldownUntil: k.status === "quota" ? k.cooldownUntil : "",
      lastError: k.lastError,
      lastErrorAt: k.lastErrorAt,
      lastOkAt: k.lastOkAt,
      createdAt: k.createdAt,
      createdBy: k.createdBy,
    })),
  };
});

/** Đổi model / bật-tắt tự xoay vòng. */
export const PUT = route(async (req) => {
  const me = await requireUser({ roles: ["admin"] });
  const b = await body(req, z.object({ model: modelSchema.optional(), autoRotate: z.boolean().optional() }));
  await setConfig(b, me.email || me.user_id);
  return { ok: true };
});
