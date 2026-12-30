---
description: Checklist kiểm tra nhanh trước khi hoàn thành tính năng Frontend hoặc Backend trong dự án Quản lý NCKH VHB.
---

# Checklist Kiểm định Kỹ thuật NCKH VHB

Khi thêm mới hoặc chỉnh sửa bất kỳ phân hệ nào (`M01`–`M11`), kiểm tra đủ 6 điểm sau trước khi kết thúc task:

1. **UI Table & Pagination**: `<DataTable>` giữ `fillScreen` (mặc định `true`), truyền đủ `pagination={{ page, limit, total, onPageChange, onLimitChange }}` và giữ dữ liệu mượt qua `keepPreviousData`.
2. **Debounce 500ms**: Mọi state tìm kiếm đi qua `useDebounce(value, 500)` và gọi `setPage(1)` khi đổi từ khóa/bộ lọc.
3. **Modal & Drawer Portal**: Sử dụng `Modal`, `Drawer`, `ConfirmDialog`, `MediaPreviewModal` dùng chung (đã bọc `createPortal` ra `document.body`).
4. **MongoDB Index & Lean**: Model có trường chuẩn hóa không dấu (`*Normalized`), đăng ký `auditAndSoftDeletePlugin`, đặt `deletedAt: 1` đứng đầu compound index và dùng `.lean()` trên luồng đọc.
5. **Audit Log (UC15)**: Mọi thao tác `CREATE`, `UPDATE`, `SOFT_DELETE`, `RESTORE`, `IMPORT_EXCEL`, `UPLOAD_EVIDENCE` đều ghi nhật ký qua `recordAudit()`.
6. **Build & Lint sạch**: Chạy `npm run lint` tại `frontend` đạt `0 errors, 0 warnings`.
