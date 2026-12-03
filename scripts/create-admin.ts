/**
 * Tạo tài khoản Admin đầu tiên trong sheet Users (đăng nhập bằng Google với đúng email này).
 *   npm run create-admin -- --name "Thanh Thùy" --email ten@gmail.com [--member M01]
 * Đọc biến môi trường từ .env.local (GOOGLE_SA_*, SHEET_ID).
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config();

import { randomUUID } from "crypto";
import { sheets } from "@googleapis/sheets";
import { JWT } from "google-auth-library";

const USER_COLS = [
  "user_id", "full_name", "email", "phone", "password_hash", "role", "member_id", "must_change_password",
  "active", "failed_attempts", "locked_until", "session_version", "created_at", "updated_at", "last_login_at",
];

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? (process.argv[i + 1] ?? "") : "";
}

async function main() {
  const name = arg("name");
  const email = arg("email").toLowerCase();
  const memberId = arg("member");
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error('Cách dùng: npm run create-admin -- --name "Họ tên" --email ten@gmail.com [--member M01]');
    process.exit(1);
  }
  const auth = new JWT({
    email: process.env.GOOGLE_SA_EMAIL,
    key: (process.env.GOOGLE_SA_PRIVATE_KEY ?? "").replace(/\\n/g, "\n"),
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
  const api = sheets({ version: "v4", auth });
  const spreadsheetId = process.env.SHEET_ID!;
  const meta = await api.spreadsheets.get({ spreadsheetId, fields: "sheets.properties.title" });
  const has = meta.data.sheets?.some((s) => s.properties?.title === "Users");
  if (!has) {
    await api.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests: [{ addSheet: { properties: { title: "Users", hidden: true } } }] } });
    await api.spreadsheets.values.update({ spreadsheetId, range: "'Users'!A1", valueInputOption: "RAW", requestBody: { values: [USER_COLS] } });
    console.log("Đã tạo sheet Users (ẩn).");
  }
  const cur = await api.spreadsheets.values.get({ spreadsheetId, range: "'Users'!A1:O" });
  const rows = cur.data.values ?? [];
  const head = rows[0] ?? USER_COLS;
  const iE = head.indexOf("email");
  for (const r of rows.slice(1)) {
    if (String(r[iE] ?? "").toLowerCase() === email) {
      console.error("Email đã tồn tại trong sheet Users.");
      process.exit(1);
    }
  }
  const now = new Date().toISOString();
  const rec: Record<string, string | number | boolean> = {
    user_id: randomUUID(), full_name: name, email, phone: "", password_hash: "", role: "admin",
    member_id: memberId, must_change_password: false, active: true, failed_attempts: 0, locked_until: "", session_version: 1,
    created_at: now, updated_at: now, last_login_at: "",
  };
  await api.spreadsheets.values.append({
    spreadsheetId,
    range: "'Users'!A1",
    valueInputOption: "RAW",
    insertDataOption: "INSERT_ROWS",
    requestBody: { values: [head.map((h: string) => rec[h] ?? "")] },
  });
  console.log(`✓ Đã tạo Admin "${name}". Đăng nhập bằng nút "Đăng nhập bằng Google" với ${email}.`);
}

main().catch((e) => {
  console.error("Lỗi:", e.message ?? e);
  process.exit(1);
});
