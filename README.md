# Hệ thống Quản lý NCKH – Trường Đại học Victoria Hòa Bình (VHB)

Hệ thống lưu trữ tập trung, tra cứu, quản lý minh chứng, quy đổi điểm/giờ và xuất báo cáo Khoa học Công nghệ cho **Phòng Quản lý Khoa học và Xuất bản (QLKH&XB)**.

## Cấu trúc dự án

```text
NCKH_Management/
├── frontend/          # Giao diện: React 19 + Vite + Tailwind CSS v4 (JavaScript ESM)
└── backend/           # Ứng dụng: Node.js + Express + Mongoose / MongoDB (JavaScript ESM)
```

## Yêu cầu môi trường

- **Node.js** >= 20.x
- **MongoDB** >= 6.0 (khuyến nghị cấu hình Replica Set 1 node để hỗ trợ Transaction)

## Hướng dẫn chạy môi trường phát triển (Development)

### 1. Chạy Backend (`http://localhost:5000`)

```bash
cd backend
npm install
npm run dev
```

- File cấu hình môi trường: `backend/.env` (đã tạo sẵn từ `backend/.env.example`).
- Endpoint kiểm tra trạng thái: `GET http://localhost:5000/api/health`.

### 2. Chạy Frontend (`http://localhost:5173`)

```bash
cd frontend
npm install
npm run dev
```

- Vite đã được cấu hình proxy `/api` và `/uploads` trực tiếp sang `http://localhost:5000`.

## Phân rã phân hệ (Modules M01 – M11)

| Mã | Phân hệ | Đợt |
|----|---------|-----|
| M01 | Hệ thống (Đăng nhập, tài khoản, phân quyền, nhật ký) | Đợt 1 |
| M02 | Danh mục & Đơn vị | Đợt 1 |
| M03 | Hồ sơ con người (Giảng viên, chuyên gia, sinh viên) | Đợt 1 |
| M04 | Đề tài & Nhiệm vụ KHCN&ĐMST | Đợt 2 |
| M05 | NCKH Sinh viên | Đợt 2 |
| M06 | Công bố khoa học (Tạp chí, kỷ yếu, hội thảo) | Đợt 2 |
| M07 | Tài liệu giảng dạy (Giáo trình, bài giảng, sách) | Đợt 3 |
| M08 | Sở hữu trí tuệ & Triển lãm | Đợt 3 |
| M09 | Nhóm nghiên cứu | Đợt 4 |
| M10 | Quản lý văn bản | Đợt 4 |
| M11 | Quy đổi điểm/giờ & Báo cáo thống kê Excel | Đợt 5 |
