import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { env } from "./env";
import { HttpError } from "./errors";

const SYSTEM = `Bạn là người dịch báo cáo tuần của team phát triển AEM (Adobe Experience Manager) từ tiếng Việt sang tiếng Hàn.
Quy tắc:
- Văn phong báo cáo công việc ngắn gọn, kiểu gạch đầu dòng (dùng dạng danh từ/～함, ～완료 như báo cáo nội bộ Hàn Quốc).
- Giữ nguyên thuật ngữ kỹ thuật tiếng Anh, tên công cụ, tên khách hàng, tên riêng, mã (AEM, HTL, Sling Model, Claude, SAMSUNG, M01...).
- Giữ nguyên số liệu, đơn vị (MD), ký hiệu (→, ·, /) và thứ ngày dạng T2..T6 đổi thành 월 화 수 목 금.
- Chỉ trả về bản dịch, không giải thích.
Đầu vào là một mảng JSON các chuỗi; trả về đúng một mảng JSON cùng số phần tử, cùng thứ tự.`;

let client: Anthropic | null = null;

export async function translateViToKo(texts: string[]): Promise<string[]> {
  if (!process.env.ANTHROPIC_API_KEY) throw new HttpError(503, "Chưa cấu hình ANTHROPIC_API_KEY nên chưa dịch được");
  if (!texts.length) return [];
  client ??= new Anthropic();
  let res;
  try {
    res = await client.beta.messages.create({
      model: env.anthropicModel,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      // Từ chối do bộ lọc an toàn -> tự chạy lại trên model dự phòng phù hợp
      fallbacks: "default",
      output_config: { effort: "low" },
      system: SYSTEM,
      messages: [{ role: "user", content: JSON.stringify(texts) }],
    } as Parameters<typeof client.beta.messages.create>[0] & { fallbacks: string });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) throw new HttpError(429, "Dịch vụ dịch đang quá tải, thử lại sau ít phút");
    if (e instanceof Anthropic.AuthenticationError) throw new HttpError(503, "ANTHROPIC_API_KEY không hợp lệ");
    if (e instanceof Anthropic.APIError) throw new HttpError(502, `Lỗi dịch (${e.status}): ${e.message}`);
    throw e;
  }
  if (!("content" in res)) throw new HttpError(502, "Phản hồi dịch không hợp lệ");
  if (res.stop_reason === "refusal") throw new HttpError(422, "Không dịch được nội dung này");
  const text = res.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();
  const jsonText = text.slice(text.indexOf("["), text.lastIndexOf("]") + 1);
  let arr: unknown;
  try {
    arr = JSON.parse(jsonText);
  } catch {
    throw new HttpError(502, "Kết quả dịch không đúng định dạng, thử lại");
  }
  if (!Array.isArray(arr) || arr.length !== texts.length) throw new HttpError(502, "Kết quả dịch không khớp số dòng, thử lại");
  return arr.map((x) => String(x ?? ""));
}
