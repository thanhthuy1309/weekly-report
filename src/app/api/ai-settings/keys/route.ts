import { z } from "zod";
import { body, route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { addKey, getAiState, nextPacificMidnight } from "@/lib/aiSettings";
import { GeminiError, testKey } from "@/lib/translate";
import { HttpError } from "@/lib/errors";

const apiKey = z
  .string()
  .trim()
  .min(20, "Khóa quá ngắn")
  .max(300)
  .regex(/^[A-Za-z0-9._-]+$/, "Khóa chỉ gồm chữ, số và . _ - (dạng AIza… hoặc AQ.…)");

/** Thêm khóa: gọi thử trước. Khóa sai thì từ chối; khóa đang hết lượt vẫn thêm (trạng thái Hết lượt). */
export const POST = route(async (req) => {
  const me = await requireUser({ roles: ["admin"] });
  const b = await body(req, z.object({ label: z.string().trim().min(1, "Nhập tên gợi nhớ").max(60), apiKey }));
  const { cfg } = await getAiState(true);
  let sample = "";
  let models: string[] = [];
  let sampleError: string | undefined;
  try {
    ({ sample, models, sampleError } = await testKey(b.apiKey, cfg.model));
  } catch (e) {
    if (!(e instanceof GeminiError)) throw e;
    if (e.kind === "invalid") throw new HttpError(400, `Khóa không hợp lệ: ${e.message}`);
    if (e.kind === "quota") {
      const id = await addKey(b.label, b.apiKey, me.email || me.user_id, { status: "quota", cooldownUntil: nextPacificMidnight(), lastError: e.message.slice(0, 300) });
      return { ok: true, id, warning: "Đã thêm khóa nhưng khóa này đang hết lượt, sẽ dùng lại từ ngày mai." };
    }
    throw new HttpError(422, `Chưa thêm được khóa: ${e.message}`);
  }
  const id = await addKey(b.label, b.apiKey, me.email || me.user_id, { status: "ok", lastError: sampleError?.slice(0, 300) });
  if (sampleError)
    return { ok: true, id, models, warning: `Đã thêm khóa (khóa hợp lệ), nhưng dịch thử bằng model ${cfg.model} chưa được: ${sampleError}. Thường là Google quá tải tạm thời, thử lại sau hoặc đổi model.` };
  return { ok: true, id, sample, models };
});
