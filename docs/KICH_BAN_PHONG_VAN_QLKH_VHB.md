# Đề xuất Cải tiến, Thông tin Còn Thiếu & Kịch bản Phỏng vấn Phòng QLKH&XB – ĐH Victoria Hòa Bình

Tài liệu phục vụ nhóm thực hiện đề tài (**Đỗ Văn Khoa, Nguyễn Quang Dương**) khảo sát xác nhận nghiệp vụ, thu thập quy chế thực tế và nghiệm thu UAT cùng **Phòng Quản lý Khoa học và Xuất bản (QLKH&XB)**.

---

## Phần 1. Đề xuất Các Hạng mục Có thể Cải tiến Thêm

### 1.1. Cải tiến Nghiệp vụ Học thuật
1. **Tự động điền Bài báo qua mã DOI (CrossRef / OpenAlex API)** tại `M06 (F03)`: Chuyên viên dán mã `DOI` -> tự động lấy Tên bài báo, Tên tạp chí, ISSN, Tập, Số, Trang, Năm xuất bản và danh sách Tác giả trong 1 giây.
2. **Cảnh báo Đề tài sắp đến hạn / quá hạn nghiệm thu** (`M04`, `M05`, `M07`): Đẩy thông báo lên Chuông thông báo & Dashboard cho các hồ sơ sắp đến `endDate` (trước 30 ngày) hoặc quá hạn chưa nghiệm thu.
3. **Xuất Lý lịch Khoa học (CV Khoa học) & Phiếu Xác nhận Giờ NCKH cá nhân (PDF/DOCX)** từ `M03` + `M11`.
4. **Cảnh báo trùng lặp mờ (Fuzzy Duplicate Warning)**: Cảnh báo khi tên đề tài / bài báo mới giống `>= 85%` hồ sơ đã có.
5. **Mở Cổng Tra cứu Chỉ xem & Đề xuất Trực tuyến (Đợt mở rộng)**: Kích hoạt vai trò `faculty_leader`, `lecturer`, `student` đã thiết kế sẵn trong `permissions.js`.

### 1.2. Cải tiến Kỹ thuật & Vận hành
1. **Đồng bộ Bộ lọc & Phân trang lên URL (`useSearchParams`)**.
2. **Bổ sung `compression` (Gzip/Brotli) & `express-rate-limit`**.
3. **Streaming Excel (`ExcelJS WorkbookWriter` + MongoDB `.cursor()`)** cho báo cáo `> 50.000` dòng.
4. **Tích hợp MinIO Object Storage** khi kho minh chứng đa phương tiện vượt `> 100 GB`.

---

## Phần 2. Danh mục Thông tin Thực tế Còn Thiếu Cần Thu thập từ Phòng QLKH&XB

1. **Quy chế Quy đổi Giờ chuẩn NCKH thực tế của Trường (`M11`)**:
   - Bảng điểm/giờ chuẩn chính thức của từng loại sản phẩm KHCN.
   - Định mức giờ NCKH bắt buộc/năm theo từng chức danh giảng viên (để tính số giờ vượt/thiếu định mức).
   - Công thức chia đồng tác giả chính thức (tỷ lệ Chủ nhiệm/Chủ biên/Tác giả chính/Tác giả liên hệ; cách tính khi có tác giả ngoài trường).
   - Mốc chốt năm học (`01/09 -> 31/08` hay theo năm dương lịch).
2. **Làm rõ mục "Tài liệu đào tạo" & Các trường bôi đỏ trong bản trao đổi gốc (`F05–F09`)**:
   - Gộp "Tài liệu đào tạo" vào `M07 – Tài liệu giảng dạy` hay tách phân loại riêng?
   - Rà soát các trường bắt buộc/tùy chọn trên `F05` (SHTT), `F06` (Triển lãm), `F07` (Chuyên gia), `F08` (Nhóm NC), `F09` (Văn bản).
3. **Quy tắc Gắn Mã Hồ sơ & Bảo mật Thông tin Nhạy cảm**:
   - Giữ cơ chế gợi ý mã tự động + cho phép sửa tay hay khóa cứng?
   - Quyền xem cột Kinh phí & Xung đột lợi ích chuyên gia khi mở rộng tài khoản cho Khoa/Giảng viên.
4. **Biểu mẫu Xuất Báo cáo Chuẩn & Dữ liệu Excel Lịch sử**:
   - Xin file Excel báo cáo mẫu Phòng đang nộp cho Ban Giám hiệu / Bộ GD&ĐT / Kiểm định chất lượng.
   - Thu thập các file Excel theo dõi cũ (`2023–2026`) để import lên hệ thống.
5. **Hạ tầng Triển khai & Tiếp nhận Vận hành**:
   - Máy chủ nội bộ Trường hay Cloud VPS, tên miền chính thức (`qlkh.vhb.edu.vn`) và đầu mối CNTT phụ trách backup.

---

## Phần 3. Kịch bản Phỏng vấn Phòng QLKH&XB (60 – 75 Phút, Kèm Demo Trực tiếp)

- **Bước 0 (5 phút)**: Giới thiệu tổng quan bản chạy thật `v1.0.0` (11 phân hệ) và mục tiêu chốt 5 nhóm quy tắc thực tế.
- **Phiên 1 (15 phút)**: Demo `M02, M04, M07, M08–M10` -> Chốt quy tắc mã hồ sơ, mục "Tài liệu đào tạo", danh mục Khoa/Viện và các trường trên `F05–F09`.
- **Phiên 2 (20 phút)**: Demo `UC11` & `M11` -> Chốt 2 thang điểm Hội đồng, văn bản Quy chế quy đổi giờ NCKH, công thức đồng tác giả và định mức giờ chuẩn giảng viên.
- **Phiên 3 (10 phút)**: Demo Xuất/Nhập Excel -> Thu thập mẫu biểu báo cáo Excel định kỳ của Phòng và dữ liệu lịch sử cần chuyển đổi.
- **Phiên 4 (10 phút)**: Chốt phạm vi phân quyền giữa các chuyên viên trong Phòng và lộ trình mở cổng tra cứu cho Khoa/Giảng viên.
- **Phiên 5 (10 phút)**: Chốt phương án máy chủ, tên miền SSL và kế hoạch chạy thử nghiệm UAT 1–2 tuần.
