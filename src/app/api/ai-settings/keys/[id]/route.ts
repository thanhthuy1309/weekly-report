import { z } from "zod";
import { body, route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { getAiState, nextPacificMidnight, removeKey, setPrimary, updateKeys } from "@/lib/aiSettings";
import { GeminiError, testKey } from "@/lib/translate";
import { HttpError } from "@/lib/errors";

type Ctx = { params: Promise<{ id: string }> };

/** Thao tác trên một khóa: test | enable | disable | primary. */
export const PATCH = route<Ctx>(async (req, { params }) => {
  await requireUser({ roles: ["admin"] });
  const { id } = await params;
  const b = await body(
    req,
    z.discriminatedUnion("action", [
      z.object({ action: z.literal("test") }),
      z.object({ action: z.literal("enable") }),
      z.object({ action: z.literal("disable") }),
      z.object({ action: z.literal("primary") }),
    ]),
  );
  const { cfg, keys } = await getAiState(true);
  const k = keys.find((x) => x.id === id);
  if (!k) throw new HttpError(404, "Không tìm thấy khóa");

  switch (b.action) {
    case "enable":
    case "disable":
      await updateKeys([{ id, fields: { enabled: b.action === "enable" } }]);
      return { ok: true };
    case "primary":
      await setPrimary(id);
      return { ok: true };
    case "test": {
      if (!k.apiKey) throw new HttpError(400, "Không giải mã được khóa (SESSION_SECRET đã đổi). Hãy xóa và nhập lại.");
      const now = new Date().toISOString();
      try {
        const r = await testKey(k.apiKey, cfg.model);
        if (r.sampleError) {
          await updateKeys([{ id, fields: { status: "ok", cooldown_until: "", last_error: r.sampleError.slice(0, 300), last_error_at: now } }]);
          throw new HttpError(503, `Khóa hợp lệ nhưng dịch thử bằng model ${cfg.model} chưa được: ${r.sampleError}`);
        }
        await updateKeys([{ id, fields: { status: "ok", cooldown_until: "", last_error: "", last_error_at: "", last_ok_at: now } }]);
        return { ok: true, ...r };
      } catch (e) {
        if (!(e instanceof GeminiError)) throw e;
        if (e.kind === "quota") await updateKeys([{ id, fields: { status: "quota", cooldown_until: nextPacificMidnight(), last_error: e.message.slice(0, 300), last_error_at: now } }]);
        else if (e.kind === "invalid") await updateKeys([{ id, fields: { status: "invalid", last_error: e.message.slice(0, 300), last_error_at: now } }]);
        else await updateKeys([{ id, fields: { last_error: e.message.slice(0, 300), last_error_at: now } }]);
        throw new HttpError(422, e.message);
      }
    }
  }
});

export const DELETE = route<Ctx>(async (_req, { params }) => {
  await requireUser({ roles: ["admin"] });
  const { id } = await params;
  await removeKey(id);
  return { ok: true };
});
