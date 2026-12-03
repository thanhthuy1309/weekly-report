import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { env } from "./env";
import { HttpError } from "./errors";
import { appendRows, ensureColumns, ensureSheet, get, readTables, str, updateCells, type Cell } from "./sheets";

/**
 * Cấu hình AI (Gemini) lưu trong sheet ẩn App_Settings: key | value | updated_at | updated_by.
 * API key được mã hóa AES-256-GCM, khóa sinh từ SESSION_SECRET (đổi SESSION_SECRET thì phải nhập lại key).
 * Không bao giờ trả key gốc về trình duyệt.
 */
const SHEET = "App_Settings";
const COLS = ["key", "value", "updated_at", "updated_by"];
export const DEFAULT_GEMINI_MODEL = "gemini-flash-latest";

export interface AiSettings {
  apiKey: string; // đã giải mã, chỉ dùng phía server
  model: string;
  updatedAt: string;
  updatedBy: string;
}

const encKey = () => createHash("sha256").update(`weekly-report:ai-settings:${env.sessionSecret}`).digest();

function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", encKey(), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return `v1.${iv.toString("base64url")}.${c.getAuthTag().toString("base64url")}.${data.toString("base64url")}`;
}

function decrypt(blob: string): string {
  const [v, iv, tag, data] = blob.split(".");
  if (v !== "v1" || !iv || !tag || !data) return "";
  try {
    const d = createDecipheriv("aes-256-gcm", encKey(), Buffer.from(iv, "base64url"));
    d.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([d.update(Buffer.from(data, "base64url")), d.final()]).toString("utf8");
  } catch {
    return ""; // SESSION_SECRET đã đổi -> coi như chưa có key
  }
}

let cache: { at: number; s: AiSettings } | null = null;

async function table() {
  await ensureSheet(env.sheetId, SHEET, COLS, true);
  const t = (await readTables(env.sheetId, [SHEET]))[SHEET];
  await ensureColumns(env.sheetId, t, COLS);
  return t;
}

export async function getAiSettings(force = false): Promise<AiSettings> {
  if (!force && cache && Date.now() - cache.at < 30_000) return cache.s;
  const t = await table();
  const row = (k: string) => t.rows.find((r) => str(get(t, r, "key")) === k);
  const keyRow = row("gemini_api_key");
  const modelRow = row("gemini_model");
  const s: AiSettings = {
    apiKey: keyRow ? decrypt(str(get(t, keyRow, "value"))) : "",
    model: (modelRow && str(get(t, modelRow, "value"))) || DEFAULT_GEMINI_MODEL,
    updatedAt: keyRow ? str(get(t, keyRow, "updated_at")) : "",
    updatedBy: keyRow ? str(get(t, keyRow, "updated_by")) : "",
  };
  cache = { at: Date.now(), s };
  return s;
}

/** apiKey: undefined = giữ nguyên, "" = xóa key. */
export async function saveAiSettings(input: { apiKey?: string; model: string }, by: string) {
  const t = await table();
  const now = new Date().toISOString();
  const values: [string, string][] = [["gemini_model", input.model]];
  if (input.apiKey !== undefined) values.push(["gemini_api_key", input.apiKey ? encrypt(input.apiKey) : ""]);
  const updates: { rowNumber: number; fields: Record<string, Cell> }[] = [];
  const adds: Record<string, Cell>[] = [];
  for (const [k, v] of values) {
    const r = t.rows.find((x) => str(get(t, x, "key")) === k);
    const fields = { key: k, value: v, updated_at: now, updated_by: by };
    if (r) updates.push({ rowNumber: r.rowNumber, fields });
    else adds.push(fields);
  }
  if (updates.length) await updateCells(env.sheetId, t, updates);
  if (adds.length) await appendRows(env.sheetId, t, adds);
  cache = null;
}

export function maskKey(k: string) {
  if (!k) return "";
  return k.length <= 8 ? "••••" : `${k.slice(0, 4)}••••••••${k.slice(-4)}`;
}

export async function requireApiKey(): Promise<AiSettings> {
  const s = await getAiSettings();
  if (!s.apiKey) throw new HttpError(503, "Chưa cấu hình Gemini API key (Admin › Tài khoản AI)");
  return s;
}
