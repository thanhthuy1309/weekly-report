import "server-only";

function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Thiếu biến môi trường ${name} (xem .env.example)`);
  return v;
}

export const env = {
  get saEmail() {
    return req("GOOGLE_SA_EMAIL");
  },
  get saPrivateKey() {
    // Vercel lưu xuống dòng dạng "\n"
    return req("GOOGLE_SA_PRIVATE_KEY").replace(/\\n/g, "\n");
  },
  get sheetId() {
    return req("SHEET_ID");
  },
  get imageFolderId() {
    return req("IMAGE_FOLDER_ID");
  },
  get pptxFolderId() {
    return req("PPTX_FOLDER_ID");
  },
  get backupFolderId() {
    return req("BACKUP_FOLDER_ID");
  },
  /** Thư mục Prompt & Skills. Chưa khai báo thì trang đó báo cần cấu hình, các trang khác vẫn chạy. */
  get libraryFolderId() {
    return process.env.LIBRARY_FOLDER_ID ?? "";
  },
  get appsScriptUrl() {
    return req("APPS_SCRIPT_URL");
  },
  get appsScriptSecret() {
    return req("APPS_SCRIPT_SECRET");
  },
  get sessionSecret() {
    const s = req("SESSION_SECRET");
    if (s.length < 32) throw new Error("SESSION_SECRET phải dài tối thiểu 32 ký tự");
    return s;
  },
  get googleClientId() {
    return req("GOOGLE_OAUTH_CLIENT_ID");
  },
  get googleClientSecret() {
    return req("GOOGLE_OAUTH_CLIENT_SECRET");
  },
  /** Tùy chọn: ép địa chỉ gốc của web (vd https://weekly-report.vercel.app) để tạo Redirect URI. */
  get appUrl() {
    return (process.env.APP_URL ?? "").replace(/\/+$/, "");
  },
};
