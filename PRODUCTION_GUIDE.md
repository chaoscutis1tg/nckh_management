# Hướng dẫn Triển khai & Vận hành Bản Production – Phần mềm Quản lý NCKH VHB

Tài liệu hướng dẫn đóng gói và khởi chạy bản **Production** hoàn chỉnh cho **Phần mềm Quản lý Khoa học, Công nghệ & Xuất bản – Trường Đại học Victoria Hòa Bình (VHB)**.

---

## 1. Kiến trúc Bản Production & Unified Dev (Cổng `3005`)
- **Một cổng vận hành duy nhất (`Single-Port Fullstack`, mặc định `3005`)**:
  - **Khi chạy Backend (`cd backend && npm run dev` hoặc `npm run dev`)**: Tự động khởi chạy đồng thời cả **Backend API (`/api/*`)** lẫn **Frontend Vite HMR** ngay trên cổng **`3005`** (`http://localhost:3005`).
  - **Khi chạy Production (`npm run prod` hoặc `start-production.bat`)**: Giao diện React 19 đã nén tối ưu (`frontend/dist`) được phục vụ trực tiếp qua Express trên cổng **`3005`** kèm nén Gzip, Header bảo mật Helmet CSP và điều hướng SPA.
- **Tương thích Đa thiết bị & Mạng LAN**: Tự động lắng nghe `0.0.0.0:3005` và hiển thị địa chỉ IP mạng nội bộ (`http://<IP_LAN>:3005`) để **Điện thoại, Máy tính bảng, Laptop và Máy tính để bàn** trong cùng mạng Trường/Phòng truy cập sử dụng ngay.
- **Lưu trữ, Sao lưu tự động & Khôi phục thảm họa dài hạn**:
  - Tệp minh chứng vật lý phân vùng theo `backend/uploads/YYYY/MM` kết hợp dẫn link Cloud (`0 KB` DB).
  - Cronjob chạy tự động lúc **`00:00` hằng đêm** (`Asia/Ho_Chi_Minh`), nén Gzip vào `backups/` và xoay vòng giữ đúng **5 bản gần nhất**, đồng thời hỗ trợ **Khôi phục 1-chạm (`.json` / `.json.gz`)** ngay trên giao diện `M01 – Hệ thống` mà vẫn bảo toàn mật khẩu tài khoản hiện có.
- **Vận hành Thực tiễn Cấp Đại học**:
  - **Cấp phát tài khoản hàng loạt (`Bulk Provisioning`)**: Tự động tạo hàng nghìn tài khoản Giảng viên / Sinh viên từ hồ sơ `M03` theo Mã GV / MSSV kèm gắn sẵn Khoa & liên kết hồ sơ.
  - **Thu hồi phiên đăng nhập tức thì (`sessionVersion`)**: Khóa tài khoản, đổi quyền hoặc đặt lại mật khẩu có hiệu lực ngay lập tức trên mọi thiết bị.
  - **Hoàn tác thông minh (`Ctrl + Z`) & Tìm nhanh (`Ctrl + K`)**: Hỗ trợ hoàn tác thao tác Thêm / Sửa / Xóa mềm hoặc quay lại trang trước đó.
  - **Quy trình đăng ký đề tài 3 cấp, Chấm điểm Hội đồng, Giấy chứng nhận QR ISO/IEC 18004, Tự khóa sau quyết toán & Gửi Email nhắc hạn SMTP**.

---

## 2. Ba Cách Khởi chạy Production

### Cách 1: Chạy 1 Chạm trên Máy chủ / Máy tính Windows (Nhanh nhất)
1. Đảm bảo dịch vụ **MongoDB** đang chạy tại `mongodb://127.0.0.1:27017/nckh_vhb` (hoặc tạo tệp `.env` từ `.env.production.example`).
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

### Cách 3: Triển khai Trọn gói bằng Docker Compose (Kèm sẵn MongoDB 7)
```powershell
docker compose up -d --build
```
- Dữ liệu MongoDB, thư mục minh chứng `backend/uploads` và thư mục sao lưu `backups` đều được gắn Volume lưu trữ bền vững.

---

## 3. Kiểm tra Chất lượng trước khi Lên Production
Tại thư mục gốc, chạy lệnh kiểm tra toàn diện (bao gồm **33 kịch bản Kiểm thử Hộp trắng & Hộp đen** trên đủ 5 vai trò + ESLint + Build Production):
```powershell
npm test
npm run build
```

---

## 4. Tài khoản Khởi tạo Mặc định (Đổi mật khẩu ngay sau khi bàn giao)
| Vai trò | Tên đăng nhập | Mật khẩu mặc định | Phạm vi chức năng |
| :--- | :--- | :--- | :--- |
| **Quản trị viên** | `admin` | `Admin@123` | Toàn quyền 13 phân hệ, cấu hình quy tắc, chốt giờ, tài khoản & sao lưu |
| **Chuyên viên QLKH&XB** | `chuyenvien` | `Vhb@12345` | Điều hành 11 phân hệ nghiệp vụ, nhập/xuất báo cáo & duyệt giải ngân |
| **Lãnh đạo Khoa / Viện** | `truongkhoa` | `Vhb@12345` | Quản lý 10 phân hệ & xuất báo cáo hành chính trong phạm vi Khoa |
| **Giảng viên / NCV** | `giangvien` | `Vhb@12345` | Không gian 9 phân hệ cá nhân, giờ NCKH, đề nghị & xác nhận giải ngân |
| **Sinh viên** | `sinhvien` | `Vhb@12345` | Cổng 4 phân hệ NCKH Sinh viên, tải báo cáo & xác nhận kinh phí hỗ trợ |
