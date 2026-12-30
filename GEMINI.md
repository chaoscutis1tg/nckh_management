---
description: Quy chuẩn kiến trúc, UI/UX, Phân trang, Debounce 500ms và Tối ưu hóa MongoDB cho Phần mềm Quản lý NCKH VHB.
---

# Quy tắc Dự án – Phần mềm Quản lý NCKH VHB (Trường ĐH Victoria Hòa Bình)

## 1. Quy tắc Đọc Ngữ cảnh Tối giản cho Agent (Fast-Context First)
- **ĐỌC TRƯỚC TIÊN**: Khi bắt đầu nhiệm vụ mới, **BẮT BUỘC** đọc `PROJECT_MINDMAP.md` tại thư mục gốc để tra cứu bản đồ đường dẫn tệp của 11 phân hệ (`M01`–`M11`), Shared Components và 15 Collections MongoDB.
- **KHÔNG quét mù toàn bộ dự án**: Dựa vào bảng định tuyến trong `PROJECT_MINDMAP.md` để mở trực tiếp đúng tệp `features/<module>` hoặc `modules/<module>` cần sửa.
- **Tái sử dụng tuyệt đối (DRY)**: Luôn import UI/Shared components từ `frontend/src/components/index.js` và kế thừa `BaseRepository` + `auditAndSoftDeletePlugin` ở Backend. Không viết trùng lặp bảng, phân trang, hộp tải tệp hay hàm chuẩn hóa tiếng Việt.

## 2. Quy chuẩn Giao diện, Bảng Dữ liệu, Phân trang & Tìm kiếm
1. **Bảng dữ liệu khớp chuẩn khung nhìn thiết bị (`DataTable`)**:
   - Không giới hạn `max-w-*` trên `<main>`. Mọi bảng dữ liệu phải giãn **100% chiều rộng** và tự động tính chiều cao thực tế theo khung nhìn thiết bị (`fillScreen={true}`, `bottomGap={20}`) để **đáy bảng luôn cách mép dưới màn hình đúng `20px`** — tuyệt đối không bị tràn quá đáy màn hình và không bị co hẹp theo số dòng; khi nhiều dòng thì cuộn mượt bên trong thân bảng.
2. **Phân trang bắt buộc cho MỌI danh sách dữ liệu (`Pagination`)**:
   - Tất cả danh sách (hồ sơ nghiệp vụ, danh mục, nhật ký, tệp minh chứng...) đều phải có phân trang (`10 | 20 | 50 | 100` dòng/trang) neo cố định ở đáy khung danh sách.
   - Khi thay đổi từ khóa tìm kiếm hoặc bất kỳ bộ lọc nào, **BẮT BUỘC reset `page` về `1`**.
3. **Tìm kiếm giữ 500ms khi gõ (`useDebounce`)**:
   - Mọi ô nhập tìm kiếm và autocomplete phải dùng `useDebounce(keyword, 500)` (trì hoãn đúng `500ms` chờ người dùng gõ xong mới gọi API) và hỗ trợ tìm tiếng Việt không dấu (`normalizeVietnamese`).
4. **Hiệu ứng & Thẩm mỹ VHB Royal Indigo**:
   - Tone màu chuẩn: Sidebar cố định `fixed inset-y-0 left-0 h-dvh` hỗ trợ thu gọn (`#141B45` → `#1C2766` → `#253280`), Primary `#3447A5`, Nền sáng `#F4F6FB`, Rose Notice `#FDEFEC`.
   - Hiệu ứng chuyển trang dùng `.vhb-stagger-root` / `.vhb-stagger-grid` hiện tuần tự từng phần tử êm mượt (`cubic-bezier(0.22, 1, 0.36, 1)`), không làm rung khung `<main>`.
   - Chỉ dùng icon SVG từ `lucide-react` (không dùng emoji làm icon UI).
   - **Fast Refresh**: Không export hằng số/hàm thường chung với React Component trong tệp `.jsx`.

## 3. Quy chuẩn Hiệu năng & Truy vấn Cơ sở dữ liệu (MongoDB High-Scale)
1. **Chỉ mục kép chuẩn ESR (Equality → Sort → Range)**:
   - Mọi truy vấn danh sách đều lọc `deletedAt: null` mặc định; vì vậy trong các Compound Index của Mongoose, **`deletedAt: 1` phải đứng ở vị trí đầu tiên** (ví dụ: `{ deletedAt: 1, unitId: 1, status: 1, createdAt: -1 }`).
2. **Tối ưu đọc & Thống kê**:
   - Bắt buộc dùng `.lean()` cho mọi truy vấn đọc danh sách/chi tiết chỉ đọc và giới hạn `.populate('unitId', 'code name')` (chỉ lấy trường cần hiển thị).
   - Mọi API thống kê, biểu đồ hoặc tổng hợp số liệu phải dùng **MongoDB Aggregation Pipeline (`$match` → `$facet` / `$group`)** ngay trong DB Engine, tuyệt đối không `find()` toàn bộ bản ghi lên RAM Node.js để đếm bằng vòng lặp JS.
3. **Toàn vẹn nghiệp vụ**:
   - **Xóa mềm (UC07)**: Chỉ đánh dấu `deletedAt` & `deletedBy`, không xóa cứng hồ sơ và minh chứng vật lý.
   - **Chống ghi đè đồng thời (UC06)**: Khi cập nhật (`PATCH`/`PUT`), truyền `expectedUpdatedAt` vào `BaseRepository.updateById()` để trả `409 Conflict` nếu hồ sơ vừa bị sửa bởi người khác.
   - **Snapshot nhân sự**: Nhúng `personSnapshotSchema` tại thời điểm lập hồ sơ để bảo toàn lịch sử học hàm/học vị/đơn vị.
