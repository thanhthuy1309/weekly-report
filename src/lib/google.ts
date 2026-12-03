import "server-only";
import { sheets, type sheets_v4 } from "@googleapis/sheets";
import { drive, type drive_v3 } from "@googleapis/drive";
import { JWT } from "google-auth-library";
import { env } from "./env";

let _auth: JWT | null = null;
function auth() {
  if (!_auth) {
    _auth = new JWT({
      email: env.saEmail,
      key: env.saPrivateKey,
      scopes: ["https://www.googleapis.com/auth/spreadsheets", "https://www.googleapis.com/auth/drive.readonly"],
    });
  }
  return _auth;
}

let _sheets: sheets_v4.Sheets | null = null;
export function sheetsApi() {
  if (!_sheets) _sheets = sheets({ version: "v4", auth: auth() });
  return _sheets;
}

let _drive: drive_v3.Drive | null = null;
export function driveApi() {
  if (!_drive) _drive = drive({ version: "v3", auth: auth() });
  return _drive;
}
