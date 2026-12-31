# Weekly Report: web báo cáo tuần team AEM

Web nhập liệu cho báo cáo tuần, thay cho việc sửa trực tiếp Google Sheet `Weekly_Report_Data`. Dữ liệu vẫn nằm trong Sheet đó và ảnh vẫn ở thư mục Drive như hiện nay. Web dựng file PPTX cùng bố cục với `generate_report.py`.

- **Công nghệ:** Next.js 15 (App Router), TypeScript, Tailwind CSS 4, pptxgenjs. Deploy trên Vercel.
- **Đọc/ghi Sheet:** qua Service Account (Google Sheets API).
- **Tạo file trên Drive** (ảnh, PPTX, backup tuần): qua Apps Script, chạy dưới tài khoản chủ Drive, vì Service Account không có dung lượng Drive.
- **Đăng nhập:** chỉ bằng Google. Email Google phải trùng email Admin đã khai báo trong sheet `Users` (ẩn, có bảo vệ). Web không lưu mật khẩu.
- **Dịch tự động:** Google Gemini. Admin thêm một hoặc nhiều khóa ở trang **Tài khoản AI**. Khóa được mã hóa AES-256-GCM (khóa sinh từ `SESSION_SECRET`) và lưu trong sheet ẩn `AI_Keys`; model và công tắc *Tự xoay vòng* lưu trong sheet ẩn `App_Settings`.
  - Tự xoay vòng bật: dùng khóa hiện tại tới khi Google báo hết lượt (429), khóa đó nghỉ tới 0h giờ Mỹ, web chuyển sang khóa kế tiếp. Tắt: chỉ dùng khóa chính ★. Khóa sai bị đánh dấu *Lỗi khóa* và bỏ qua tới khi Kiểm tra lại thành công.
  - Lưu ý: gom khóa từ nhiều tài khoản miễn phí để vượt hạn mức có thể trái điều khoản Gemini API.
  - Khi lưu: ô KR trống được dịch từ VN (Team Text, vai trò thành viên, tên team). Ở Công việc, tên công việc tiếng Việt được dịch sang tiếng Anh; AI uses và Comment thành dạng `KR / VN` (bỏ qua nếu đã có chữ Hàn).
  - Dịch lỗi hoặc chưa có key thì vẫn lưu bản gốc và hiện cảnh báo.
  - Đổi `SESSION_SECRET` thì phải nhập lại các khóa Gemini.

## 1. Chuẩn bị Google

### 1.1 Service Account
1. Vào Google Cloud Console, tạo project hoặc dùng project có sẵn. Bật **Google Sheets API** và **Google Drive API**.
2. Vào IAM & Admin > Service Accounts > Create. Mở mục Keys > Add key > JSON rồi tải file key về.
   - **Không** để file key trong thư mục dự án. `.gitignore` đã chặn `service-account*.json`.
3. Từ file JSON, lấy `client_email` làm `GOOGLE_SA_EMAIL` và `private_key` làm `GOOGLE_SA_PRIVATE_KEY`.
4. Share cho email Service Account:
   - Sheet `Weekly_Report_Data` với quyền **Editor**.
   - Thư mục ảnh `img`, thư mục PPTX và thư mục **Backup** với quyền **Viewer**. Viewer là đủ để liệt kê và đọc file; việc tạo file do Apps Script làm.

### 1.2 Thư mục Backup
Tạo thư mục `Backup` trên Drive (ví dụ trong `AI lab/Report`) rồi lấy ID từ URL để điền vào `BACKUP_FOLDER_ID`. Mỗi lần bấm "Tạo tuần mới", hệ thống tạo:
- File `Weekly_Report_Data_<ngày Thứ Hai>`. Sheet `Users` được xóa khỏi bản sao này.
- Thư mục `img_<ngày Thứ Hai>` chứa ảnh của tuần đó.

### 1.3 Apps Script
1. Mở https://script.google.com và tạo project mới, đăng nhập bằng tài khoản **sở hữu** Sheet và các thư mục.
2. Dán toàn bộ `apps-script/drive_upload.gs`. Chạy hàm `authorize` một lần để cấp quyền Drive và Sheets.
3. Vào Project Settings > Script Properties và thêm:
   - `TICKET_SECRET`: chuỗi ngẫu nhiên dài, **giống hệt** `APPS_SCRIPT_SECRET` trên Vercel.
   - `LEGACY_TOKEN`: điền token **mới** nếu vẫn dùng `generate_report.py`. Không dùng nữa thì để trống.
4. Chọn Deploy > New deployment > Web app, với Execute as = **Me**, Who has access = **Anyone**. Copy URL `/exec` vào `APPS_SCRIPT_URL`.
   - "Anyone" là bắt buộc để trình duyệt upload trực tiếp. Mọi lệnh đều phải kèm vé HMAC do server cấp, dùng 1 lần, hết hạn sau 5 phút.
5. Khi sửa script sau này: Deploy > Manage deployments > Edit > New version, giữ nguyên URL.

> Tạo chuỗi ngẫu nhiên: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`

### 1.4 OAuth Client cho đăng nhập Google
1. Vào Google Cloud Console, dùng cùng project. Mở **APIs & Services › OAuth consent screen** (Google Auth Platform):
   - User type: **External**.
   - App name: `Weekly Report`. Điền support email và developer email.
   - Scopes: chỉ cần `openid`, `email`, `profile` (mặc định).
   - Audience: bấm **Publish app** để chuyển sang *In production*. Với 3 scope cơ bản này, Google không yêu cầu xét duyệt. Nếu để *Testing*, phải thêm từng email vào danh sách Test users.
2. Mở **Credentials › Create credentials › OAuth client ID**:
   - Application type: **Web application**.
   - Authorized redirect URIs:
     - `http://localhost:3000/api/auth/google/callback`
     - `https://<tên-miền>.vercel.app/api/auth/google/callback` (thêm sau khi deploy)
3. Copy **Client ID** và **Client secret** vào `GOOGLE_OAUTH_CLIENT_ID` và `GOOGLE_OAUTH_CLIENT_SECRET`.

### 1.5 Thư mục Prompt & Skills
1. Tạo một thư mục **riêng** trên Drive (ví dụ `AI lab/Prompt & Skills`), bằng tài khoản đang chạy Apps Script. Không bật chia sẻ công khai.
2. Share cho email Service Account với quyền **Viewer**.
3. Lấy ID từ URL, điền vào `LIBRARY_FOLDER_ID` (trên Vercel và `.env.local`) rồi deploy lại web.
4. Cập nhật Apps Script theo mục 1.3 bước 5: `drive_upload.gs` có thêm lệnh `uploadLibrary`.

Sheet `Library` do web tự tạo ở lần thêm đầu tiên. Thêm, sửa, xóa mục trên web, không xóa file trực tiếp trên Drive. Nếu upload xong mà bước lưu bị lỗi, file thừa nằm lại trong thư mục và không hiện trên web.

### 1.6 Cấp quyền tài khoản
Admin cấp quyền ở trang **Tài khoản** bằng cách nhập email Google của người dùng. Email không có trong danh sách sẽ bị từ chối.
## 2. Chạy trên máy (Node 21)

Trên máy này Node 21 nằm ở `D:\SoftwareSupportWork\node-v21.3.0-win-x64`, còn PATH hệ thống vẫn trỏ Node 12. Trong PowerShell, chạy dòng sau trước:

```powershell
$env:Path = "D:\SoftwareSupportWork\node-v21.3.0-win-x64;" + $env:Path
cd d:\work\AI\report\weekly-report-web
npm install
copy .env.example .env.local   # rồi điền giá trị
npm run setup-sheet            # thêm cột/sheet còn thiếu, kiểm tra kết nối (chạy lại nhiều lần không sao)
npm run create-admin -- --name "Phan Dung" --email ten@gmail.com --member M01
npm run dev                    # http://localhost:3000
```

- `--member` là tùy chọn, dùng để gắn tài khoản với một thành viên. Admin đăng nhập bằng nút "Đăng nhập bằng Google" với đúng email đó.
- Các lệnh khác: `npm run typecheck`, `npm test` (unit test cho phần tính toán), `npm run build`.

## 3. Deploy Vercel

1. Đưa thư mục `weekly-report-web` lên GitHub dưới dạng repo **private**. Kiểm tra lại là không có `.env.local` hay file key JSON.
2. Trên Vercel, chọn Add New > Project > Import repo. Framework tự nhận Next.js.
3. Vào Settings > Environment Variables và khai báo đủ các biến trong `.env.example`.
   - `GOOGLE_SA_PRIVATE_KEY` dán được cả dạng nhiều dòng.
4. Deploy. Tên miền mặc định có dạng `weekly-report-xxx.vercel.app`.
5. Vercel dùng Node 22 (mặc định). Không cần chỉnh gì thêm.

| Biến | Ý nghĩa |
|---|---|
| `GOOGLE_SA_EMAIL`, `GOOGLE_SA_PRIVATE_KEY` | Service Account |
| `SHEET_ID` | ID của `Weekly_Report_Data` |
| `IMAGE_FOLDER_ID`, `PPTX_FOLDER_ID`, `BACKUP_FOLDER_ID` | Thư mục ảnh, PPTX, backup |
| `LIBRARY_FOLDER_ID` | Thư mục Prompt & Skills (mục 1.5) |
| `APPS_SCRIPT_URL`, `APPS_SCRIPT_SECRET` | Web app Apps Script và khóa ký vé |
| `SESSION_SECRET` | Khóa ký cookie đăng nhập (≥ 32 ký tự) |
| `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` | OAuth Client cho nút "Đăng nhập bằng Google" (mục 1.4) |
| `APP_URL` | Tùy chọn: địa chỉ gốc cố định, ví dụ `https://weekly-report.vercel.app` |

Đổi `SESSION_SECRET` sẽ đăng xuất mọi người.

## 4. Vai trò

| Quyền | Admin | Leader | Member |
|---|:-:|:-:|:-:|
| Xem dashboard, công việc, lịch sử | ✓ | ✓ | ✓ |
| Thêm/sửa công việc của mình, ngày nghỉ của mình | ✓ | ✓ | ✓ |
| Xem, copy, download, thêm Prompt & Skills; sửa, xóa mục của mình | ✓ | ✓ | ✓ |
| Sửa, xóa Prompt & Skills của mọi người | ✓ | ✓ | |
| Sửa công việc của mọi người, thành viên, Team Text, thông tin tuần | ✓ | ✓ | |
| Xuất PPTX, tạo tuần mới | ✓ | ✓ | |
| Danh mục, tài khoản, Tài khoản AI | ✓ | | |

## 5. Cấu trúc

```
src/app/(app)/      các trang sau đăng nhập (dashboard, tasks, members, team-text, week, export, history, new-week, lists, users)
src/app/api/        Route Handlers (chạy Node trên Vercel)
src/lib/calc.ts     quy tắc tính toán chép từ generate_report.py (dùng chung server/trình duyệt)
src/lib/pptx.ts     dựng PPTX trên trình duyệt
src/lib/repo.ts     đọc/ghi Sheet
src/lib/measure.ts  mẫu đo giá trị cơ sở (nhập ở form Công việc, ghi sang sheet "Nhật ký đo")
apps-script/        Apps Script (upload ảnh/PPTX, đổi tên ảnh, backup tuần)
scripts/            setup-sheet, create-admin
```

## 6. Lưu ý vận hành

- **Web không ghi đè ô công thức.** Ở Tasks, Members, Config, web chỉ ghi vào ô không có công thức. Sheet `AI_Usage` chỉ đọc: mỗi công việc dùng AI tự thành 1 dòng, lấy từ Tasks.
- **Công việc mới vào dòng trống đầu tiên trong dòng 2–28** để `Resource_Summary` tính được. Hết chỗ thì web mới ghi xuống cuối bảng.
- **Sửa dữ liệu do bản cũ ghi sai:** `npx tsx scripts/repair-sheet.ts --sheet <ID>` để xem trước, thêm `--apply` để ghi.
- **Cài như app:** Chrome/Edge có nút Cài đặt trên thanh địa chỉ. Trên iPhone, mở bằng Safari, chọn Chia sẻ › Thêm vào MH chính. Web không chạy offline. Muốn đổi icon thì sửa `scripts/make-icons.mjs` rồi chạy `node scripts/make-icons.mjs`.
- **Không dùng song song skill `reset-ai-lab`** với nút "Tạo tuần mới" (O-04), vì hai bên sao lưu theo quy tắc khác nhau.
- **Nhiều người sửa cùng một công việc:** người lưu sau nhận thông báo xung đột (409) và phải tải lại. Hệ thống không ghi đè âm thầm.
