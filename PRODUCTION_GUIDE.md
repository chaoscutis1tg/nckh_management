# Hướng dẫn Triển khai & Vận hành Bản Production – Phần mềm Quản lý NCKH VHB

Tài liệu hướng dẫn đóng gói và khởi chạy bản **Production** hoàn chỉnh cho **Phần mềm Quản lý Khoa học, Công nghệ & Xuất bản – Trường Đại học Victoria Hòa Bình (VHB)**.

---

## 1. Kiến trúc Bản Production & Tự Phục hồi (Cổng `3005`)
- **Một cổng vận hành duy nhất (`Single-Port Fullstack`, mặc định `3005`)**:
  - **Khi chạy Production (`npm start`, `npm run prod` hoặc `start-production.bat`)**: Khởi chạy qua **Process Watchdog Supervisor** (`backend/scripts/supervisor.js`) tự động hồi sinh máy chủ trong `< 800ms` nếu gặp sự cố bất ngờ; giao diện React 19 đã nén tối ưu (`frontend/dist`, **0 WebSocket**) được phục vụ trực tiếp qua Express trên cổng **`3005`** kèm nén Gzip, Header bảo mật Helmet CSP và điều hướng SPA.
  - **Khi chạy Phát triển (`npm run dev`)**: Tự động khởi chạy đồng thời cả **Backend API (`/api/*`)** lẫn **Frontend Vite HMR** trên cổng **`3005`**.
- **Chịu lỗi Sập Server & Mất mạng trong lúc người dùng đang thao tác**:
  - Tự động thử lại ngầm cho truy vấn đọc (`GET`), bảo toàn **100% phiên đăng nhập và dữ liệu đang nhập trên biểu mẫu/modal** khi máy chủ khởi động lại hoặc MongoDB tạm gián đoạn (`503 DB_UNAVAILABLE`), tự dò `/api/health` mỗi 3 giây và đồng bộ lại dữ liệu ngay khi kết nối khôi phục.
- **Tương thích Đa thiết bị & Tỷ lệ Thu phóng (100% · 125% · 150%)**:
  - Tự động lắng nghe `0.0.0.0:3005` và in địa chỉ IP mạng nội bộ (`http://<IP_LAN>:3005`) để **Điện thoại, Máy tính bảng, Laptop (kể cả scale 125%) và Máy tính để bàn** sử dụng mượt mà không tràn ngang.
- **Quản trị Động, Sao lưu tự động & Khôi phục thảm họa dài hạn**:
  - **Cấu hình Hệ thống Động trên CSDL & Health Monitor**: Quản trị viên cấu hình trực tiếp trên giao diện (Năm học, Ngưỡng nhắc hạn, Chế độ bảo trì, Thông báo toàn trường, Lịch Backup, SMTP) và theo dõi sức khỏe 5 dịch vụ lõi thời gian thực.
  - **Sao lưu 00:00 & Khôi phục 1-chạm**: Cronjob chạy tự động lúc **`00:00` hằng đêm** (`Asia/Ho_Chi_Minh`), nén Gzip vào `backups/` (giữ **5 bản gần nhất**), hỗ trợ khôi phục toàn vẹn BSON `ObjectId` liên bảng mà vẫn bảo toàn mật khẩu tài khoản hiện có.
- **Trí tuệ Nghiệp vụ KH&CN & Xác thực Văn bằng Điện tử**:
  - **Cổng Tra cứu & Xác thực Mã QR Công khai (`/xac-thuc/:code`)**: Quét Mã QR bằng camera điện thoại trên Giấy chứng nhận, Quyết định nghiệm thu, Hợp đồng NCKH hoặc Văn bằng SHTT mở thẳng phiếu chứng thực điện tử chính thức (không cần đăng nhập, tự động ẩn 100% kinh phí & thông tin cá nhân nhạy cảm theo Nghị định 13/2023/NĐ-CP).
  - **Tự động Lưu nháp Thuyết minh (`Auto-Save Form Draft`)**: Tự lưu nháp biểu mẫu đề xuất theo từng tài khoản, khôi phục 1 chạm nếu lỡ tắt tab hoặc máy tính mất nguồn.
  - **Cảnh báo Trùng lặp Đề tài 5 Năm (`500ms` Debounce)**: Tự động đối sánh tên đề tài đang gõ với kho đề tài 5 năm của Trường và hiển thị `%` tương đồng ngay dưới ô nhập.
  - **Quản lý Đợt Mở / Đóng Cổng Đăng ký Đề tài theo Thời hạn**: Cấu hình thời điểm mở cổng, hạn chót nhận hồ sơ kèm đồng hồ đếm ngược trên Trang Tổng quan và chế độ cho phép nộp bổ sung có gắn nhãn *Nộp bổ sung sau hạn*.

---

## 2. Ba Cách Khởi chạy Production

### Cách 1: Chạy 1 Chạm trên Máy chủ / Máy tính Windows (Nhanh nhất)
1. Đảm bảo dịch vụ **MongoDB** đang chạy tại `mongodb://127.0.0.1:27017/nckh_vhb` (hoặc cấu hình tệp `backend/.env` từ `.env.production.example`).
2. Nháy đúp tệp **`start-production.bat`** tại thư mục gốc (hoặc mở Terminal tại thư mục gốc và chạy):
   ```powershell
   npm run prod
   ```
3. Mở trình duyệt trên Máy tính tại `http://localhost:3005` (hoặc mở trên Điện thoại theo địa chỉ `[Network] http://192.168.x.x:3005` in trên cửa sổ Terminal).

### Cách 2: Chạy Dịch vụ Nền 24/7 bằng PM2 (Khuyên dùng cho Máy chủ Trường)
```powershell
npm run build
npx pm2 start ecosystem.config.cjs
npx pm2 save
```
- Xem trạng thái & log: `npx pm2 status` · `npx pm2 logs nckh-vhb-production`

### Cách 3: Triển khai Trọn gói bằng Docker Compose (Kèm sẵn MongoDB 7 & Healthcheck)
```powershell
docker compose up -d --build
```
- Dữ liệu MongoDB, thư mục minh chứng `backend/uploads` và thư mục sao lưu `backups` đều được gắn Volume lưu trữ bền vững.

---

## 3. Kiểm tra Chất lượng trước khi Lên Production
Tại thư mục gốc, chạy lệnh kiểm tra toàn diện (bao gồm **45 bài kiểm thử tự động Hộp trắng & Hộp đen** phủ kín vòng đời 11 phân hệ trên đủ 5 vai trò + ESLint + Xuất **95 kịch bản Excel Testcase** + Build Production):
```powershell
npm test
npm run build
```

---

## 4. Tài khoản Khởi tạo Mặc định & Đăng nhập Đa Định danh
Hệ thống hỗ trợ đăng nhập bằng **Tên đăng nhập, Email, Mã Giảng viên hoặc Mã Sinh viên** và tự động khởi tạo **02 tài khoản Quản trị viên** khi CSDL chưa có Admin (kèm tính năng **Quên mật khẩu OTP qua Email**):

| Vai trò | Tên đăng nhập / Định danh | Email liên kết | Mật khẩu mặc định | Phạm vi chức năng |
| :--- | :--- | :--- | :--- | :--- |
| **Quản trị viên (Admin 1)** | `admin` | `dovankhoa091@gmail.com` | `123456` | Toàn quyền hệ thống, cấu hình CSDL, sức khỏe hệ thống, chốt giờ, tài khoản & sao lưu |
| **Phó Quản trị (Sub-Admin)** | `subadmin` | `vankhoa020214@gmail.com` | `123456` | Toàn quyền quản trị dự phòng song song với tài khoản Admin chính |
| **Chuyên viên QLKH&XB** | `chuyenvien` | `qlkh@vhb.edu.vn` | `Vhb@12345` | Điều hành nghiệp vụ toàn trường, nhập/xuất báo cáo & duyệt giải ngân |
| **Lãnh đạo Khoa / Viện** | `truongkhoa` | `truongkhoa.cntt@vhb.edu.vn` | `Vhb@12345` | Quản lý hồ sơ KHCN, sơ duyệt đề xuất & báo cáo trong phạm vi Khoa |
| **Giảng viên / NCV** | `giangvien` (`GV-CNTT-2026-001`) | `an.nv@vhb.edu.vn` | `Vhb@12345` | Đề tài, công bố, giờ NCKH, gửi thuyết minh & xác nhận giải ngân |
| **Sinh viên** | `sinhvien` (`SV-CNTT-2026-001`) | `khoa.dv@sv.vhb.edu.vn` | `Vhb@12345` | Cổng NCKH & Khởi nghiệp Sinh viên (tối ưu điện thoại), xác nhận kinh phí |
