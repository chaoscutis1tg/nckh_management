# VHB IRIS – Hệ thống Quản lý Nghiên cứu Khoa học, Đổi mới Sáng tạo & Xuất bản (`vhbiris.io.vn`)

**VHB IRIS** (*Integrated Research & Innovation System* – Tên miền chính thức: **`https://vhbiris.io.vn`**) là hệ thống quản lý tập trung toàn diện hoạt động Khoa học, Công nghệ, Đổi mới Sáng tạo và Xuất bản cho **Phòng Quản lý Khoa học và Xuất bản (QLKH&XB) – Trường Đại học Victoria Hòa Bình**, vận hành gộp trên một cổng duy nhất (**`3005`**) với giao diện Sáng / Tối đồng bộ và tối ưu đa thiết bị (Điện thoại, Máy tính bảng, Laptop 100%–150% scale, Màn hình lớn).

---

## 1. Các Nhóm Tính năng Nổi bật

- **Quản trị & Xác thực Đa Định danh (`M01`)**:
  - Tự động khởi tạo **02 tài khoản Quản trị viên mặc định** (`admin` & `subadmin`) khi CSDL chưa có Admin.
  - Đăng nhập linh hoạt bằng **Tên đăng nhập, Email, Mã Giảng viên hoặc Mã Sinh viên** + **Quên mật khẩu qua mã OTP Email 6 chữ số** + **Admin & Chuyên viên hỗ trợ đặt lại / cấp mật khẩu trực tiếp** cho Sinh viên và Nhân sự quên mật khẩu không tự khôi phục được.
  - Phân quyền RBAC chặt chẽ cho **5 vai trò** (`Quản trị viên`, `Chuyên viên QLKH&XB`, `Lãnh đạo Khoa/Viện`, `Giảng viên`, `Sinh viên`), thu hồi phiên JWT tức thì (`sessionVersion`) và cấp phát tài khoản hàng loạt từ hồ sơ nhân sự.
  - **Cấu hình Hệ thống Động lưu trong CSDL** & **Giám sát Sức khỏe Hệ thống (`Health Monitor`)** thời gian thực.
- **Vòng đời Nghiệp vụ Khép kín trên 11 Phân hệ (`M01` – `M11`)**:
  - **Đề tài Giảng viên (`M04`) & NCKH/Khởi nghiệp Sinh viên (`M05`)**: Hợp nhất gọn trên thanh điều hướng kèm luồng đăng ký thuyết minh 3 cấp, vốn đối ứng, hợp đồng KH&CN, gia hạn tiến độ (`<= 02` lần), hội đồng chấm điểm chi tiết và tự khóa bảo toàn sau quyết toán 100%.
  - **Duyệt chi phí & Giải ngân đối soát 2 phía**: Lập đơn theo đợt → Phê duyệt → Chuyển tiền (Phía 1) → Chủ nhiệm / Sinh viên xác nhận thực nhận (Phía 2).
  - **Công bố khoa học (`M06`), Tài liệu giảng dạy & Sách (`M07`), Sở hữu trí tuệ & Sự kiện (`M08`), Nhóm nghiên cứu (`M09`), Văn bản quản lý 4 cấp (`M10`), Quy đổi giờ chuẩn NCKH & Báo cáo hành chính NĐ 30/2020/NĐ-CP (`M11`)**.
- **Trí tuệ Hỗ trợ Đề xuất & Cổng Xác thực Văn bằng Điện tử**:
  - **Cổng Tra cứu Giấy khen & Xác thực Mã QR Công khai (`/xac-thuc` & `/xac-thuc/:code`)**: Hiển thị trực tiếp **Tờ Giấy khen / Giấy chứng nhận NCKH khung hoa văn vàng kim chuẩn Đại học** kèm **Số hiệu hợp lệ có Checksum chống giả mạo (`GK-VHB/2026/...`)**, **Số vào sổ cấp (`.../SĐK-KT&KHCN`)**, Dấu đỏ chứng thực và **In Giấy khen Khổ Ngang A4** (không cần đăng nhập, tự ẩn 100% kinh phí và dữ liệu cá nhân nhạy cảm theo Nghị định 13/2023/NĐ-CP).
  - **Tự động Lưu nháp Thuyết minh (`Auto-Save Form Draft`)**: Tự lưu nháp vào trình duyệt theo từng tài khoản khi đang gõ, khôi phục 1 chạm nếu lỡ đóng nhầm tab hoặc máy tính mất nguồn.
  - **Cảnh báo Sớm Trùng lặp Đề tài 5 Năm (`500ms` Debounce)**: Tự động đối sánh độ tương đồng tên đề tài đang nhập với kho đề tài 5 năm gần nhất của Trường.
  - **Quản lý Đợt Mở / Đóng Cổng Đăng ký Đề tài theo Thời hạn**: Thiết lập thời điểm mở cổng, hạn chót nhận hồ sơ kèm đồng hồ đếm ngược trên Trang Tổng quan và chế độ cho phép nộp bổ sung có gắn nhãn *Nộp bổ sung sau hạn*.
- **Tự Phục hồi Sập Server, Hoàn tác `Ctrl + Z` & Sao lưu Tự động 00:00**:
  - **Process Watchdog Supervisor** (`backend/scripts/supervisor.js`) tự hồi sinh tiến trình máy chủ trong `< 800ms` nếu gặp sự cố bất ngờ; giao diện tự thử lại ngầm cho truy vấn đọc, giữ nguyên 100% biểu mẫu đang nhập khi mất kết nối và tự đồng bộ lại ngay khi máy chủ sống dậy.
  - **Hoàn tác thông minh (`Ctrl + Z`)**, **Tìm nhanh chức năng (`Ctrl + K`)**, xem trước Đa phương tiện 1 chạm (PDF, Ảnh, Video 16:9, Audio, Google Drive, YouTube) và Cronjob sao lưu CSDL nén Gzip lúc **`00:00` hằng đêm** (xoay vòng giữ 5 bản gần nhất).

---

## 2. Cấu trúc Dự án

```text
NCKH_Management/
├── backend/                     # Node.js ESM · Express 4 · Mongoose 9 (API + Static SPA Host + Supervisor)
│   ├── scripts/                 # supervisor.js (tự phục hồi server) & generateTestcaseExcel.js
│   ├── src/modules/             # 11 phân hệ nghiệp vụ + verification + proposalIntelligence + backup.cron
│   └── tests/                   # 48 bài kiểm thử tự động (White-Box, Black-Box API & Core)
├── frontend/                    # React 19 · Vite 6 · Tailwind CSS v4 · TanStack Query v5 · Zustand
│   ├── src/components/          # Thư viện UI/Shared dùng chung (DataTable, Pagination, Giấy khen QR, Modals...)
│   ├── src/features/            # Giao diện các phân hệ nghiệp vụ + Cổng xác thực công khai (/xac-thuc)
│   └── src/layouts/             # MainLayout, AuthSplitLayout, NotificationCenter, ServerStatusBanner
├── deploy/                      # Toàn bộ cấu hình triển khai Production cho https://vhbiris.io.vn
│   ├── .env.production.example  # Mẫu biến môi trường Production chuẩn vhbiris.io.vn
│   ├── Dockerfile               # Đóng gói Multi-stage Image (Frontend Dist + Node 22 Supervisor)
│   ├── docker-compose.yml       # Triển khai trọn gói App + MongoDB 7 + Healthcheck
│   ├── ecosystem.config.cjs     # Cấu hình chạy nền 24/7 bằng PM2
│   └── nginx.vhbiris.io.vn.conf # Cấu hình Nginx Reverse Proxy + Certbot SSL HTTPS
├── docs/                        # Tài liệu hệ thống, đặc tả nghiệp vụ & kịch bản kiểm thử
│   ├── PRODUCTION_GUIDE.md      # Hướng dẫn trỏ DNS vhbiris.io.vn & vận hành Production
│   └── testcases/               # Bộ 98 kịch bản kiểm thử toàn diện (.xlsx, 4 Sheets)
├── scripts/                     # Kịch bản khởi chạy 1 chạm (start-production.bat) & sao lưu CSDL
├── backups/                     # Lưu trữ xoay vòng 05 bản sao lưu CSDL tự động 00:00 (.json.gz)
└── PROJECT_MINDMAP.md           # Bản đồ kiến trúc & định tuyến tệp toàn hệ thống VHB IRIS
```

---

## 3. Cài đặt & Vận hành Nhanh (Cổng thống nhất `3005`)

### Yêu cầu môi trường
- **Node.js** `>= 20.0.0`
- **MongoDB** `>= 6.0` (`mongodb://127.0.0.1:27017/nckh_vhb`)

### Cài đặt & Khởi chạy Bản Production (Tốc độ cao + Tự phục hồi Supervisor)
```powershell
npm run install:all
npm run prod
```
- Truy cập Hệ thống (Local / Production): `http://localhost:3005` · `https://vhbiris.io.vn`
- Truy cập Cổng Xác thực Mã QR Công khai: `http://localhost:3005/xac-thuc` · `https://vhbiris.io.vn/xac-thuc`

### Chạy Chế độ Phát triển Gộp (Backend API + Vite HMR trên cùng cổng `3005`)
```powershell
npm run dev
```

### Chạy Kiểm thử Tự động Toàn diện (48 bài test White-Box + Black-Box + ESLint)
```powershell
npm test
```

*(Xem chi tiết tài khoản mặc định, hướng dẫn trỏ tên miền `vhbiris.io.vn`, cấu hình `deploy/.env.production.example`, PM2 và Docker Compose trong [docs/PRODUCTION_GUIDE.md](./docs/PRODUCTION_GUIDE.md)).*
