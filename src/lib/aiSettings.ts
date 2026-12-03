import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from "node:crypto";
import { env } from "./env";
import { HttpError } from "./errors";
import { appendRows, bool, deleteRows, ensureColumns, ensureSheet, get, readTables, str, updateCells, type Cell, type Table } from "./sheets";

/**
 * Cấu hình Gemini:
 *  - Sheet ẩn App_Settings (key | value | updated_at | updated_by): gemini_model, gemini_auto_rotate, gemini_current.
 *  - Sheet ẩn AI_Keys: mỗi khóa một dòng, khóa mã hóa AES-256-GCM (khóa mã hóa sinh từ SESSION_SECRET;
 *    đổi SESSION_SECRET thì phải nhập lại các khóa). Không bao giờ trả khóa gốc về trình duyệt.
 */
const SETTINGS = "App_Settings";
const SETTINGS_COLS = ["key", "value", "updated_at", "updated_by"];
const KEYS = "AI_Keys";
const KEY_COLS = ["id", "label", "key_enc", "enabled", "is_primary", "status", "cooldown_until", "last_error", "last_error_at", "last_ok_at", "created_at", "created_by"];
export const DEFAULT_GEMINI_MODEL = "gemini-flash-latest";

export type KeyStatus = "ok" | "quota" | "invalid";
export interface GeminiKey {
  id: string;
  label: string;
  apiKey: string; // đã giải mã, chỉ dùng phía server
  enabled: boolean;
  primary: boolean;
  status: KeyStatus;
  cooldownUntil: string;
  lastError: string;
  lastErrorAt: string;
  lastOkAt: string;
  createdAt: string;
  createdBy: string;
  rowNumber: number;
}
export interface AiConfig {
  model: string;
  autoRotate: boolean;
  currentId: string;
}

// --------------------------------------------------------------------------- mã hóa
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
    return ""; // SESSION_SECRET đã đổi
  }
}

export function maskKey(k: string) {
  if (!k) return "";
  return k.length <= 10 ? "••••" : `${k.slice(0, 4)}••••••••${k.slice(-4)}`;
}

// --------------------------------------------------------------------------- đọc
let cache: { at: number; cfg: AiConfig; keys: GeminiKey[]; st: Table; kt: Table } | null = null;
const TTL = 30_000;

async function load(force = false) {
  if (!force && cache && Date.now() - cache.at < TTL) return cache;
  await ensureSheet(env.sheetId, SETTINGS, SETTINGS_COLS, true);
  await ensureSheet(env.sheetId, KEYS, KEY_COLS, true);
  let t = await readTables(env.sheetId, [SETTINGS, KEYS]);
  await ensureColumns(env.sheetId, t[SETTINGS], SETTINGS_COLS);
  await ensureColumns(env.sheetId, t[KEYS], KEY_COLS);

  // Chuyển khóa đơn của bản trước (App_Settings.gemini_api_key) sang AI_Keys
  const st0 = t[SETTINGS];
  const legacy = st0.rows.find((r) => str(get(st0, r, "key")) === "gemini_api_key" && str(get(st0, r, "value")));
  if (legacy) {
    const kt0 = t[KEYS];
    if (!kt0.rows.some((r) => str(get(kt0, r, "id")))) {
      await appendRows(env.sheetId, kt0, [
        { ...newKeyRow("Khóa 1", "", str(get(st0, legacy, "updated_by"))), key_enc: str(get(st0, legacy, "value")), is_primary: true },
      ]);
    }
    await updateCells(env.sheetId, st0, [{ rowNumber: legacy.rowNumber, fields: { value: "" } }]);
    t = await readTables(env.sheetId, [SETTINGS, KEYS]);
  }

  const st = t[SETTINGS];
  const kt = t[KEYS];
  const setting = (k: string) => {
    const r = st.rows.find((x) => str(get(st, x, "key")) === k);
    return r ? str(get(st, r, "value")) : "";
  };
  const keys: GeminiKey[] = kt.rows
    .filter((r) => str(get(kt, r, "id")))
    .map((r) => ({
      id: str(get(kt, r, "id")),
      label: str(get(kt, r, "label")),
      apiKey: decrypt(str(get(kt, r, "key_enc"))),
      enabled: bool(get(kt, r, "enabled")),
      primary: bool(get(kt, r, "is_primary")),
      status: (str(get(kt, r, "status")) || "ok") as KeyStatus,
      cooldownUntil: str(get(kt, r, "cooldown_until")),
      lastError: str(get(kt, r, "last_error")),
      lastErrorAt: str(get(kt, r, "last_error_at")),
      lastOkAt: str(get(kt, r, "last_ok_at")),
      createdAt: str(get(kt, r, "created_at")),
      createdBy: str(get(kt, r, "created_by")),
      rowNumber: r.rowNumber,
    }));
  if (keys.length && !keys.some((k) => k.primary)) keys[0].primary = true;
  const cfg: AiConfig = {
    model: setting("gemini_model") || DEFAULT_GEMINI_MODEL,
    autoRotate: setting("gemini_auto_rotate") === "" ? true : setting("gemini_auto_rotate") === "true",
    currentId: setting("gemini_current"),
  };
  cache = { at: Date.now(), cfg, keys, st, kt };
  return cache;
}

export async function getAiState(force = false) {
  const { cfg, keys } = await load(force);
  return { cfg, keys };
}

/** Khóa dùng được ngay: bật, không lỗi khóa, không đang nghỉ hết lượt; giải mã được. */
export function isUsable(k: GeminiKey, now = Date.now()) {
  if (!k.enabled || !k.apiKey || k.status === "invalid") return false;
  if (k.status === "quota" && k.cooldownUntil && Date.parse(k.cooldownUntil) > now) return false;
  return true;
}

// --------------------------------------------------------------------------- ghi
function newKeyRow(label: string, apiKey: string, by: string): Record<string, Cell> {
  return {
    id: randomUUID(),
    label,
    key_enc: apiKey ? encrypt(apiKey) : "",
    enabled: true,
    is_primary: false,
    status: "ok",
    cooldown_until: "",
    last_error: "",
    last_error_at: "",
    last_ok_at: "",
    created_at: new Date().toISOString(),
    created_by: by,
  };
}

export async function setConfig(input: Partial<AiConfig>, by: string) {
  const { st } = await load(true);
  const now = new Date().toISOString();
  const pairs: [string, string][] = [];
  if (input.model !== undefined) pairs.push(["gemini_model", input.model]);
  if (input.autoRotate !== undefined) pairs.push(["gemini_auto_rotate", String(input.autoRotate)]);
  if (input.currentId !== undefined) pairs.push(["gemini_current", input.currentId]);
  const updates: { rowNumber: number; fields: Record<string, Cell> }[] = [];
  const adds: Record<string, Cell>[] = [];
  for (const [k, v] of pairs) {
    const r = st.rows.find((x) => str(get(st, x, "key")) === k);
    const fields = { key: k, value: v, updated_at: now, updated_by: by };
    if (r) updates.push({ rowNumber: r.rowNumber, fields });
    else adds.push(fields);
  }
  if (updates.length) await updateCells(env.sheetId, st, updates);
  if (adds.length) await appendRows(env.sheetId, st, adds);
  cache = null;
}

export async function addKey(label: string, apiKey: string, by: string, status: { status: KeyStatus; cooldownUntil?: string; lastError?: string }) {
  const { kt, keys } = await load(true);
  if (keys.some((k) => k.apiKey === apiKey)) throw new HttpError(409, "Khóa này đã có trong danh sách");
  const now = new Date().toISOString();
  const row = newKeyRow(label, apiKey, by);
  Object.assign(row, {
    is_primary: !keys.length,
    status: status.status,
    cooldown_until: status.cooldownUntil ?? "",
    last_error: status.lastError ?? "",
    last_error_at: status.lastError ? now : "",
    last_ok_at: status.status === "ok" ? now : "",
  });
  await appendRows(env.sheetId, kt, [row]);
  cache = null;
  return String(row.id);
}

type KeyFields = Partial<{ label: string; enabled: boolean; is_primary: boolean; status: KeyStatus; cooldown_until: string; last_error: string; last_error_at: string; last_ok_at: string }>;

export async function updateKeys(changes: { id: string; fields: KeyFields }[]) {
  if (!changes.length) return;
  const { kt, keys } = await load(true);
  const updates = changes.map((c) => {
    const k = keys.find((x) => x.id === c.id);
    if (!k) throw new HttpError(404, "Không tìm thấy khóa");
    return { rowNumber: k.rowNumber, fields: c.fields as Record<string, Cell> };
  });
  await updateCells(env.sheetId, kt, updates);
  cache = null;
}

export async function setPrimary(id: string) {
  const { keys } = await load(true);
  if (!keys.some((k) => k.id === id)) throw new HttpError(404, "Không tìm thấy khóa");
  await updateKeys(keys.filter((k) => k.primary !== (k.id === id)).map((k) => ({ id: k.id, fields: { is_primary: k.id === id } })));
}

export async function removeKey(id: string) {
  const { keys } = await load(true);
  const k = keys.find((x) => x.id === id);
  if (!k) throw new HttpError(404, "Không tìm thấy khóa");
  await deleteRows(env.sheetId, KEYS, [k.rowNumber]);
  cache = null;
  // xóa khóa chính -> khóa còn lại đầu tiên thành khóa chính
  if (k.primary) {
    const rest = (await load(true)).keys;
    if (rest.length) await updateKeys([{ id: rest[0].id, fields: { is_primary: true } }]);
  }
}

/** 0h ngày hôm sau theo giờ Thái Bình Dương (giờ Google reset hạn mức Gemini API). */
export function nextPacificMidnight(now = new Date()): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })
      .formatToParts(now)
      .map((x) => [x.type, Number(x.value)]),
  ) as Record<string, number>;
  const laAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const offset = laAsUtc - Math.floor(now.getTime() / 1000) * 1000;
  return new Date(Date.UTC(p.year, p.month - 1, p.day + 1) - offset).toISOString();
}
