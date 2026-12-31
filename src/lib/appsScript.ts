import "server-only";
import { createHmac, randomUUID } from "crypto";
import { env } from "./env";
import { HttpError } from "./errors";

export type AppsAction = "uploadImage" | "uploadPptx" | "uploadLibrary" | "trashFile" | "renameFiles" | "backupWeek";

/**
 * Vé ký HMAC dùng một lần: base64url(JSON) + "." + base64url(HMAC-SHA256).
 * Apps Script kiểm tra chữ ký, hạn dùng và nonce (chống dùng lại).
 */
export function signTicket(act: AppsAction, params: Record<string, unknown>, ttlSec = 300): string {
  const payload = { act, ...params, exp: Math.floor(Date.now() / 1000) + ttlSec, nonce: randomUUID() };
  const p = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", env.appsScriptSecret).update(p).digest("base64url");
  return `${p}.${sig}`;
}

/** Vé để trình duyệt tự gửi file lên Apps Script (tránh giới hạn 4.5 MB của Vercel). */
export function browserTicket(act: AppsAction, params: Record<string, unknown>) {
  return { url: env.appsScriptUrl, ticket: signTicket(act, params) };
}

/** Server gọi Apps Script trực tiếp (dữ liệu nhỏ: đổi tên, xóa, sao lưu tuần). */
export async function callAppsScript<T = Record<string, unknown>>(act: AppsAction, params: Record<string, unknown>): Promise<T> {
  const res = await fetch(env.appsScriptUrl, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ ticket: signTicket(act, params) }),
    redirect: "follow",
    cache: "no-store",
  });
  const text = await res.text();
  let json: { ok?: boolean; error?: string } & Record<string, unknown>;
  try {
    json = JSON.parse(text);
  } catch {
    throw new HttpError(502, "Apps Script trả về dữ liệu không hợp lệ (kiểm tra APPS_SCRIPT_URL và quyền 'Anyone')");
  }
  if (!json.ok) throw new HttpError(502, `Apps Script báo lỗi: ${json.error ?? "không rõ"}`);
  return json as T;
}
