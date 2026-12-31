/**
 * Weekly Report - Apps Script web app (thay thế drive_upload.gs cũ).
 *
 * Chạy dưới quyền CHỦ thư mục Drive nên tạo được file trong My Drive (Service Account thì không).
 *
 * CÀI ĐẶT
 *  1. script.google.com > New project, dán toàn bộ file này vào Code.gs.
 *  2. Project Settings > Script Properties, thêm:
 *       TICKET_SECRET = (giống APPS_SCRIPT_SECRET trên Vercel)
 *       LEGACY_TOKEN  = (token MỚI cho generate_report.py; để trống nếu không dùng script Python nữa)
 *  3. Deploy > New deployment > Web app: Execute as = Me, Who has access = Anyone. Copy URL /exec
 *     vào APPS_SCRIPT_URL trên Vercel (và upload_config.json của script Python nếu còn dùng).
 *  4. Lần đầu chạy hàm authorize() trong editor để cấp quyền Drive + Sheets.
 *
 * Mọi yêu cầu từ web đều mang "ticket" = base64url(JSON) + "." + base64url(HMAC-SHA256),
 * do server Vercel ký, hạn 5 phút, dùng một lần.
 */

var MAX_UPLOAD_BYTES = 45 * 1024 * 1024;

/** Chạy một lần trong editor để cấp quyền (Drive + Sheets được nhận diện từ code bên dưới). */
function authorize() {
  DriveApp.getRootFolder();
}

function doGet() {
  return json_({ ok: true, service: "weekly-report", time: new Date().toISOString() });
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (body.ticket) return json_(handleTicket_(body));
    if (body.token !== undefined) return json_(handleLegacy_(body));
    return json_({ ok: false, error: "missing ticket" });
  } catch (err) {
    return json_({ ok: false, error: String((err && err.message) || err) });
  }
}

// ------------------------------------------------------------------ ticket
function b64urlDecodeToString_(s) {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  return Utilities.newBlob(Utilities.base64Decode(s)).getDataAsString("UTF-8");
}

function b64url_(bytes) {
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, "");
}

function verifyTicket_(ticket) {
  var secret = PropertiesService.getScriptProperties().getProperty("TICKET_SECRET");
  if (!secret) throw new Error("TICKET_SECRET chưa được cấu hình");
  var parts = String(ticket).split(".");
  if (parts.length !== 2) throw new Error("ticket không hợp lệ");
  var expected = b64url_(Utilities.computeHmacSha256Signature(parts[0], secret, Utilities.Charset.UTF_8));
  if (!safeEqual_(expected, parts[1])) throw new Error("chữ ký ticket sai");
  var p = JSON.parse(b64urlDecodeToString_(parts[0]));
  if (!p.exp || p.exp * 1000 < Date.now()) throw new Error("ticket đã hết hạn");
  var cache = CacheService.getScriptCache();
  if (cache.get("n_" + p.nonce)) throw new Error("ticket đã được dùng");
  cache.put("n_" + p.nonce, "1", 600);
  return p;
}

function safeEqual_(a, b) {
  if (a.length !== b.length) return false;
  var r = 0;
  for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function handleTicket_(body) {
  var p = verifyTicket_(body.ticket);
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    switch (p.act) {
      case "uploadImage":
        return uploadImage_(p, body);
      case "uploadPptx":
        return uploadFile_(p.folderId, p.fileName, body.mimeType || "application/vnd.openxmlformats-officedocument.presentationml.presentation", body.data, p.maxBytes, true);
      case "uploadLibrary":
        // tên file và kiểu file lấy từ vé do server ký, không lấy từ trình duyệt
        return uploadFile_(p.folderId, p.fileName, p.mimeType, body.data, p.maxBytes, false);
      case "trashFile":
        DriveApp.getFileById(p.fileId).setTrashed(true);
        return { ok: true };
      case "renameFiles":
        return renameFiles_(p);
      case "backupWeek":
        return backupWeek_(p);
      default:
        throw new Error("act không hỗ trợ: " + p.act);
    }
  } finally {
    lock.releaseLock();
  }
}

// ------------------------------------------------------------------ actions
function decodeData_(data, maxBytes) {
  if (!data) throw new Error("thiếu dữ liệu file");
  var bytes = Utilities.base64Decode(String(data).replace(/^data:[^,]*,/, ""));
  if (bytes.length > (maxBytes || MAX_UPLOAD_BYTES)) throw new Error("file quá lớn");
  return bytes;
}

function stem_(name) {
  return String(name).replace(/\.[^.]+$/, "").toLowerCase();
}

function uploadImage_(p, body) {
  var mime = String(body.mimeType || "");
  if (!/^image\/(png|jpeg|webp)$/.test(mime)) throw new Error("định dạng ảnh không hỗ trợ: " + mime);
  var bytes = decodeData_(body.data, p.maxBytes);
  var folder = DriveApp.getFolderById(p.folderId);
  var file = folder.createFile(Utilities.newBlob(bytes, mime, p.fileName));
  var newId = file.getId();
  // bỏ ảnh cũ: ảnh đang gắn với task + mọi ảnh cùng tên gốc (vd M01_3.png khi upload M01_3.jpg)
  if (p.replaceFileId && p.replaceFileId !== newId) {
    try {
      DriveApp.getFileById(p.replaceFileId).setTrashed(true);
    } catch (e) {}
  }
  var it = folder.getFiles();
  while (it.hasNext()) {
    var f = it.next();
    if (f.getId() !== newId && stem_(f.getName()) === stem_(p.baseName)) f.setTrashed(true);
  }
  return { ok: true, fileId: newId, name: file.getName() };
}

function uploadFile_(folderId, fileName, mime, data, maxBytes, overwrite) {
  var bytes = decodeData_(data, maxBytes);
  var folder = DriveApp.getFolderById(folderId);
  var replaced = 0;
  if (overwrite) {
    var it = folder.getFilesByName(fileName);
    while (it.hasNext()) {
      it.next().setTrashed(true);
      replaced++;
    }
  }
  var file = folder.createFile(Utilities.newBlob(bytes, mime, fileName));
  return { ok: true, fileId: file.getId(), name: file.getName(), url: file.getUrl(), replaced: replaced };
}

function renameFiles_(p) {
  var list = p.renames || [];
  // đổi qua tên tạm trước để không trùng tên giữa chừng
  for (var i = 0; i < list.length; i++) DriveApp.getFileById(list[i].fileId).setName("__tmp_" + i + "_" + list[i].newName);
  for (var j = 0; j < list.length; j++) DriveApp.getFileById(list[j].fileId).setName(list[j].newName);
  return { ok: true, count: list.length };
}

function backupWeek_(p) {
  var backupFolder = DriveApp.getFolderById(p.backupFolderId);
  if (backupFolder.getFilesByName(p.name).hasNext()) throw new Error("đã có file " + p.name);
  // 1. sao chép file dữ liệu
  var copy = DriveApp.getFileById(p.sheetId).makeCopy(p.name, backupFolder);
  var ss = SpreadsheetApp.openById(copy.getId());
  var users = ss.getSheetByName("Users");
  if (users) ss.deleteSheet(users); // không mang danh sách tài khoản vào bản sao lưu
  ["App_Settings", "AI_Keys"].forEach(function (n) {
    var sh = ss.getSheetByName(n);
    if (sh) ss.deleteSheet(sh); // không mang cấu hình / khóa Gemini (đã mã hóa) vào bản sao lưu
  });
  // 2. chuyển ảnh tuần này sang thư mục con của Backup
  var sub = backupFolder.createFolder(p.imageSubfolder);
  var it = DriveApp.getFolderById(p.imageFolderId).getFiles();
  var moved = 0;
  while (it.hasNext()) {
    var f = it.next();
    if (/^image\//.test(f.getMimeType())) {
      f.moveTo(sub);
      moved++;
    }
  }
  // 3. ghi image_folder_id vào Config của bản sao lưu
  var cfg = ss.getSheetByName("Config");
  if (cfg) {
    var vals = cfg.getDataRange().getValues();
    var row = -1;
    for (var r = 1; r < vals.length; r++) if (String(vals[r][0]).trim() === "image_folder_id") row = r + 1;
    if (row < 0) row = vals.length + 1;
    cfg.getRange(row, 1, 1, 2).setValues([["image_folder_id", sub.getId()]]);
  }
  SpreadsheetApp.flush();
  return { ok: true, fileId: copy.getId(), url: copy.getUrl(), imageFolderId: sub.getId(), moved: moved };
}

// ------------------------------------------------------------------ tương thích generate_report.py
function handleLegacy_(body) {
  var token = PropertiesService.getScriptProperties().getProperty("LEGACY_TOKEN");
  if (!token || !safeEqual_(String(body.token), token)) return { ok: false, error: "token sai" };
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    return uploadFile_(body.folderId, body.fileName, body.mimeType, body.data, MAX_UPLOAD_BYTES, body.overwrite !== false);
  } finally {
    lock.releaseLock();
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
