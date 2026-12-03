import "server-only";
import { HttpError } from "./errors";
import { getAiState, isUsable, nextPacificMidnight, setConfig, updateKeys, type GeminiKey } from "./aiSettings";

/** Dịch bằng Gemini (REST generateContent, header x-goog-api-key), có kho nhiều khóa xoay vòng. */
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

/** quota: hết lượt (429) · invalid: khóa sai/bị thu hồi · other: lỗi khác (model, mạng, nội dung…) */
export class GeminiError extends Error {
  constructor(
    public kind: "quota" | "invalid" | "other",
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(path: string, apiKey: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      signal: AbortSignal.timeout(45_000),
      cache: "no-store",
    });
  } catch (e) {
    throw new GeminiError("other", 504, `Không kết nối được Gemini: ${e instanceof Error ? e.message : e}`);
  }
  const data = (await res.json().catch(() => null)) as { error?: { message?: string; status?: string } } | null;
  if (!res.ok) {
    const msg = `Gemini API ${res.status} ${data?.error?.status ?? ""}: ${data?.error?.message ?? ""}`.replace(/\s+/g, " ").trim();
    if (res.status === 429) throw new GeminiError("quota", 429, msg);
    if (res.status === 401 || res.status === 403 || (res.status === 400 && /api.?key/i.test(msg))) throw new GeminiError("invalid", res.status, msg);
    throw new GeminiError("other", res.status, msg);
  }
  return data as T;
}

interface GenResp {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
  promptFeedback?: { blockReason?: string };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Gọi generateContent; model quá tải (500/503) thì thử lại 2 lần sau 1s, 3s. */
async function generate(apiKey: string, model: string, user: string): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await generateOnce(apiKey, model, user);
    } catch (e) {
      if (!(e instanceof GeminiError) || e.kind !== "other" || ![500, 503].includes(e.status) || attempt >= 2) throw e;
      await sleep(attempt === 0 ? 1000 : 3000);
    }
  }
}

async function generateOnce(apiKey: string, model: string, user: string): Promise<string> {
  const r = await call<GenResp>(`/models/${encodeURIComponent(model)}:generateContent`, apiKey, {
    method: "POST",
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
    }),
  });
  if (r.promptFeedback?.blockReason) throw new GeminiError("other", 422, `Gemini không dịch nội dung này (${r.promptFeedback.blockReason})`);
  return (r.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("").trim();
}

/** Ghi trạng thái của khóa sau một lần gọi (chỉ ghi khi có thay đổi). */
async function markKey(k: GeminiKey, e: GeminiError | null) {
  const now = new Date().toISOString();
  if (!e) {
    if (k.status !== "ok" || k.cooldownUntil || k.lastError) await updateKeys([{ id: k.id, fields: { status: "ok", cooldown_until: "", last_error: "", last_error_at: "", last_ok_at: now } }]);
    return;
  }
  if (e.kind === "quota") await updateKeys([{ id: k.id, fields: { status: "quota", cooldown_until: nextPacificMidnight(), last_error: e.message.slice(0, 300), last_error_at: now } }]);
  else if (e.kind === "invalid") await updateKeys([{ id: k.id, fields: { status: "invalid", last_error: e.message.slice(0, 300), last_error_at: now } }]);
}

/**
 * Chọn khóa và gọi fn:
 *  - Tự xoay vòng bật: bắt đầu từ khóa đang dùng (hoặc khóa chính); hết lượt/khóa lỗi thì chuyển khóa kế tiếp.
 *  - Tắt: chỉ dùng khóa chính.
 */
async function withKey<T>(fn: (apiKey: string, model: string) => Promise<T>): Promise<T> {
  const { cfg, keys } = await getAiState();
  if (!keys.length) throw new HttpError(503, "Chưa có khóa Gemini (Admin › Tài khoản AI)");
  const primary = keys.find((k) => k.primary) ?? keys[0];
  let order: GeminiKey[];
  if (cfg.autoRotate) {
    const start = Math.max(0, keys.findIndex((k) => k.id === (cfg.currentId || primary.id)));
    order = [...keys.slice(start), ...keys.slice(0, start)].filter((k) => isUsable(k));
  } else order = isUsable(primary) ? [primary] : [];
  if (!order.length)
    throw new HttpError(503, cfg.autoRotate ? "Mọi khóa Gemini đều đang hết lượt, lỗi hoặc tắt" : "Khóa Gemini chính đang hết lượt, lỗi hoặc tắt (bật Tự xoay vòng để dùng khóa khác)");

  let last: GeminiError | null = null;
  for (const k of order) {
    try {
      const out = await fn(k.apiKey, cfg.model);
      await markKey(k, null);
      if (cfg.autoRotate && cfg.currentId !== k.id) await setConfig({ currentId: k.id }, "system");
      return out;
    } catch (e) {
      if (!(e instanceof GeminiError)) throw e;
      if (e.kind === "other") throw new HttpError(e.status === 404 ? 502 : e.status >= 500 ? 502 : 422, e.message);
      await markKey(k, e);
      last = e;
    }
  }
  throw new HttpError(last?.kind === "quota" ? 429 : 503, `Không còn khóa Gemini dùng được. Lỗi cuối: ${last?.message ?? ""}`);
}

export async function translateItems(items: TranslateItem[]): Promise<string[]> {
  if (!items.length) return [];
  const text = await withKey((apiKey, model) => generate(apiKey, model, JSON.stringify(items)));
  let arr: unknown;
  try {
    arr = JSON.parse(text.slice(text.indexOf("["), text.lastIndexOf("]") + 1));
  } catch {
    throw new HttpError(502, "Kết quả dịch không đúng định dạng, thử lại");
  }
  if (!Array.isArray(arr) || arr.length !== items.length) throw new HttpError(502, "Kết quả dịch không khớp số dòng, thử lại");
  return arr.map((x) => String(x ?? "").trim());
}

/**
 * Kiểm tra một khóa: lấy danh sách model (bước này thành công = khóa hợp lệ), rồi dịch thử bằng model đang chọn.
 * Khóa sai / hết lượt: ném GeminiError. Dịch thử lỗi vì lý do khác (model quá tải…): trả về sampleError, không ném.
 */
export async function testKey(apiKey: string, model: string): Promise<{ models: string[]; sample: string; sampleError?: string }> {
  const models = await listModels(apiKey);
  let out: string;
  try {
    out = await generate(apiKey, model, JSON.stringify([{ to: "ko", text: "Hoàn thành component header" }]));
  } catch (e) {
    if (e instanceof GeminiError && e.kind === "other") return { models, sample: "", sampleError: e.message };
    throw e;
  }
  let sample = out;
  try {
    sample = String((JSON.parse(out) as unknown[])[0] ?? out);
  } catch {
    /* giữ nguyên */
  }
  return { models, sample };
}

/** Danh sách model Gemini dùng được generateContent với khóa này (không tốn lượt dịch). */
export async function listModels(apiKey: string): Promise<string[]> {
  const models: string[] = [];
  let pageToken = "";
  for (let i = 0; i < 5; i++) {
    const r = await call<{ models?: { name: string; supportedGenerationMethods?: string[] }[]; nextPageToken?: string }>(
      `/models?pageSize=200${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`,
      apiKey,
      { method: "GET" },
    );
    for (const m of r.models ?? [])
      if (m.supportedGenerationMethods?.includes("generateContent") && /gemini/i.test(m.name)) models.push(m.name.replace(/^models\//, ""));
    if (!r.nextPageToken) break;
    pageToken = r.nextPageToken;
  }
  return [...new Set(models)].sort();
}

// --------------------------------------------------------------------------- nhận diện ngôn ngữ
const VI = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/;
export const hasVietnamese = (s: string) => VI.test(s);
export const hasHangul = (s: string) => HANGUL.test(s);
