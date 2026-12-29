/**
 * Kiểm tra kết nối và chuẩn bị Sheet: thêm cột mới, sheet Users/Export_Log, bảo vệ sheet Users.
 *   npm run setup-sheet
 * An toàn khi chạy nhiều lần (chỉ thêm phần còn thiếu, không xóa dữ liệu).
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config();

import { sheets } from "@googleapis/sheets";
import { drive } from "@googleapis/drive";
import { JWT } from "google-auth-library";

const NEED: Record<string, string[]> = {
  Tasks: ["row_id", "updated_at", "updated_by", "image_file_id", "roadmap_id", "work_type", "ai_allowed", "rework"],
  AI_Usage: ["row_id", "task_row_id", "updated_at"],
  Members: ["active", "sort_order"],
};
const NEW_SHEETS: Record<string, { cols: string[]; hidden: boolean }> = {
  Users: {
    cols: ["user_id", "full_name", "email", "phone", "password_hash", "role", "member_id", "must_change_password", "active",
      "failed_attempts", "locked_until", "session_version", "created_at", "updated_at", "last_login_at"],
    hidden: true,
  },
  Export_Log: { cols: ["exported_at", "user_id", "file_name", "drive_file_id", "drive_url", "slide_count"], hidden: false },
};

function colLetter(i: number) {
  let n = i + 1, s = "";
  while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

async function main() {
  const auth = new JWT({
    email: process.env.GOOGLE_SA_EMAIL,
    key: (process.env.GOOGLE_SA_PRIVATE_KEY ?? "").replace(/\\n/g, "\n"),
    scopes: ["https://www.googleapis.com/auth/spreadsheets", "https://www.googleapis.com/auth/drive.readonly"],
  });
  const api = sheets({ version: "v4", auth });
  const dr = drive({ version: "v3", auth });
  const spreadsheetId = process.env.SHEET_ID!;

  console.log(`Service Account: ${process.env.GOOGLE_SA_EMAIL}`);
  const meta = await api.spreadsheets.get({ spreadsheetId, fields: "properties.title,sheets.properties(sheetId,title)" });
  console.log(`✓ Đọc được Sheet "${meta.data.properties?.title}"`);
  const titles = new Map((meta.data.sheets ?? []).map((s) => [s.properties?.title ?? "", s.properties?.sheetId ?? 0]));

  for (const [sheet, cols] of Object.entries(NEED)) {
    if (!titles.has(sheet)) { console.warn(`! Thiếu sheet ${sheet}`); continue; }
    const head = ((await api.spreadsheets.values.get({ spreadsheetId, range: `'${sheet}'!1:1` })).data.values?.[0] ?? []).map((h) => String(h).trim());
    const missing = cols.filter((c) => !head.some((h) => h.toLowerCase() === c.toLowerCase()));
    if (missing.length) {
      await api.spreadsheets.values.update({ spreadsheetId, range: `'${sheet}'!${colLetter(head.length)}1`, valueInputOption: "RAW", requestBody: { values: [missing] } });
      console.log(`✓ ${sheet}: thêm cột ${missing.join(", ")}`);
    } else console.log(`✓ ${sheet}: đủ cột`);
  }

  for (const [sheet, { cols, hidden }] of Object.entries(NEW_SHEETS)) {
    if (titles.has(sheet)) { console.log(`✓ Đã có sheet ${sheet}`); continue; }
    const r = await api.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests: [{ addSheet: { properties: { title: sheet, hidden } } }] } });
    titles.set(sheet, r.data.replies?.[0].addSheet?.properties?.sheetId ?? 0);
    await api.spreadsheets.values.update({ spreadsheetId, range: `'${sheet}'!A1`, valueInputOption: "RAW", requestBody: { values: [cols] } });
    console.log(`✓ Tạo sheet ${sheet}${hidden ? " (ẩn)" : ""}`);
  }

  // Bảo vệ sheet Users: chỉ Service Account (và chủ file) sửa được
  const prot = await api.spreadsheets.get({ spreadsheetId, fields: "sheets(properties.title,protectedRanges.protectedRangeId)" });
  const usersSheet = prot.data.sheets?.find((s) => s.properties?.title === "Users");
  if (!usersSheet?.protectedRanges?.length) {
    await api.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: {
        requests: [{
          addProtectedRange: {
            protectedRange: {
              range: { sheetId: titles.get("Users") },
              description: "Weekly Report: tài khoản (chỉ web app được sửa)",
              editors: { users: [process.env.GOOGLE_SA_EMAIL!] },
            },
          },
        }],
      },
    });
    console.log("✓ Bảo vệ sheet Users");
  }

  for (const [label, id] of [["IMAGE_FOLDER_ID", process.env.IMAGE_FOLDER_ID], ["PPTX_FOLDER_ID", process.env.PPTX_FOLDER_ID], ["BACKUP_FOLDER_ID", process.env.BACKUP_FOLDER_ID]] as const) {
    if (!id) { console.warn(`! Chưa khai báo ${label}`); continue; }
    try {
      const f = await dr.files.get({ fileId: id, fields: "name, mimeType", supportsAllDrives: true });
      console.log(`✓ ${label}: "${f.data.name}"`);
    } catch {
      console.warn(`! ${label}: Service Account chưa được chia sẻ thư mục này (Viewer)`);
    }
  }

  const url = process.env.APPS_SCRIPT_URL;
  if (url) {
    try {
      const r = await fetch(url);
      const j = (await r.json()) as { ok?: boolean };
      console.log(j.ok ? "✓ Apps Script web app phản hồi" : "! Apps Script phản hồi lạ");
    } catch {
      console.warn("! Không gọi được APPS_SCRIPT_URL (đã deploy với quyền Anyone chưa?)");
    }
  }
  console.log("\nXong. Tiếp theo: npm run create-admin -- --name ... --email ten@gmail.com [--member M01]");
}

main().catch((e) => {
  console.error("Lỗi:", e.message ?? e);
  process.exit(1);
});
