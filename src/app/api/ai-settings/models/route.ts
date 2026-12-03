import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { getAiState } from "@/lib/aiSettings";
import { GeminiError, listModels } from "@/lib/translate";

/** Danh sách model Gemini, lấy bằng khóa bật đầu tiên còn giải mã được (không tốn lượt dịch). */
export const GET = route(async () => {
  await requireUser({ roles: ["admin"] });
  const { keys } = await getAiState();
  const ordered = [...keys.filter((k) => k.primary), ...keys.filter((k) => !k.primary)].filter((k) => k.enabled && k.apiKey && k.status !== "invalid");
  let error = "";
  for (const k of ordered) {
    try {
      return { models: await listModels(k.apiKey) };
    } catch (e) {
      if (!(e instanceof GeminiError)) throw e;
      error = e.message;
    }
  }
  return { models: [] as string[], error: error || (keys.length ? "Không có khóa bật nào dùng được" : "Chưa có khóa") };
});
