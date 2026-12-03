import "server-only";
import { HttpError } from "./errors";
import { requireApiKey } from "./aiSettings";

/** Dịch bằng Gemini (REST generateContent, header x-goog-api-key). */
const BASE = "https://generativelanguage.googleapis.com/v1beta";

export type Lang = "ko" | "en";
export interface TranslateItem {
  text: string;
  to: Lang;
}

const SYSTEM = `Bạn là người dịch báo cáo tuần của team phát triển AEM (Adobe Experience Manager), nguồn là tiếng Việt.
Đầu vào là mảng JSON các object {"to": "ko"|"en", "text": "..."}. Dịch "text" sang tiếng Hàn (ko) hoặc tiếng Anh (en).
Quy tắc:
- Văn phong báo cáo công việc ngắn gọn. Tiếng Hàn dùng kiểu báo cáo nội bộ (dạng danh từ, ～함, ～완료).
- Giữ nguyên thuật ngữ kỹ thuật tiếng Anh, tên công cụ, tên khách hàng, tên riêng, mã (AEM, HTL, Sling Model, Gemini, SAMSUNG, M01...).
- Giữ nguyên số liệu, đơn vị (MD), ký hiệu (→, ·, /), xuống dòng. Khi dịch sang tiếng Hàn, thứ T2..T6 đổi thành 월 화 수 목 금.
- Nếu text đã ở ngôn ngữ đích thì giữ nguyên.
Trả về đúng một mảng JSON các chuỗi đã dịch, cùng số phần tử và thứ tự, không giải thích.`;

async function call<T>(path: string, init: RequestInit & { apiKey: string }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", "x-goog-api-key": init.apiKey },
      signal: AbortSignal.timeout(45_000),
      cache: "no-store",
    });
  } catch (e) {
    throw new HttpError(504, `Không kết nối được Gemini: ${e instanceof Error ? e.message : e}`);
  }
  const data = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
  if (!res.ok) {
    const msg = data?.error?.message ?? `HTTP ${res.status}`;
    if (res.status === 400 && /api key/i.test(msg)) throw new HttpError(503, "Gemini API key không hợp lệ");
    if (res.status === 401 || res.status === 403) throw new HttpError(503, `Gemini từ chối key: ${msg}`);
    if (res.status === 404) throw new HttpError(502, `Model Gemini không tồn tại: ${msg}`);
    if (res.status === 429) throw new HttpError(429, "Gemini đang quá tải hoặc hết hạn mức, thử lại sau ít phút");
    throw new HttpError(502, `Lỗi Gemini (${res.status}): ${msg}`);
  }
  return data as T;
}

interface GenResp {
  candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
}

async function generate(apiKey: string, model: string, system: string, user: string): Promise<string> {
  const r = await call<GenResp>(`/models/${encodeURIComponent(model)}:generateContent`, {
    apiKey,
    method: "POST",
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
    }),
  });
  if (r.promptFeedback?.blockReason) throw new HttpError(422, `Gemini không dịch nội dung này (${r.promptFeedback.blockReason})`);
  return (r.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("").trim();
}

export async function translateItems(items: TranslateItem[]): Promise<string[]> {
  if (!items.length) return [];
  const { apiKey, model } = await requireApiKey();
  const text = await generate(apiKey, model, SYSTEM, JSON.stringify(items));
  let arr: unknown;
  try {
    arr = JSON.parse(text.slice(text.indexOf("["), text.lastIndexOf("]") + 1));
  } catch {
    throw new HttpError(502, "Kết quả dịch không đúng định dạng, thử lại");
  }
  if (!Array.isArray(arr) || arr.length !== items.length) throw new HttpError(502, "Kết quả dịch không khớp số dòng, thử lại");
  return arr.map((x) => String(x ?? "").trim());
}

export const translateViToKo = (texts: string[]) => translateItems(texts.map((text) => ({ text, to: "ko" as const })));

/** Kiểm tra key: lấy danh sách model dùng được generateContent, rồi gọi thử model đang chọn. */
export async function testGemini(apiKey: string, model: string): Promise<{ models: string[]; sample: string }> {
  const models: string[] = [];
  let pageToken = "";
  for (let i = 0; i < 5; i++) {
    const r = await call<{ models?: { name: string; supportedGenerationMethods?: string[] }[]; nextPageToken?: string }>(
      `/models?pageSize=200${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`,
      { apiKey, method: "GET" },
    );
    for (const m of r.models ?? [])
      if (m.supportedGenerationMethods?.includes("generateContent") && /gemini/i.test(m.name)) models.push(m.name.replace(/^models\//, ""));
    if (!r.nextPageToken) break;
    pageToken = r.nextPageToken;
  }
  const out = await generate(apiKey, model, SYSTEM, JSON.stringify([{ to: "ko", text: "Hoàn thành component header" }]));
  let sample = out;
  try {
    sample = String((JSON.parse(out) as unknown[])[0] ?? out);
  } catch {
    /* giữ nguyên */
  }
  return { models: models.sort(), sample };
}

// --------------------------------------------------------------------------- nhận diện ngôn ngữ
const VI = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/;
export const hasVietnamese = (s: string) => VI.test(s);
export const hasHangul = (s: string) => HANGUL.test(s);
