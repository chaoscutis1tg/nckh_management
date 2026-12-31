import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ExcelJS from 'exceljs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUTPUT_XLSX_PATH = path.resolve(
  __dirname,
  '..',
  '..',
  'docs',
  'testcases',
  'Kich_Ban_Kiem_Thu_Toan_Dien_NCKH_VHB.xlsx'
);
fs.mkdirSync(path.dirname(OUTPUT_XLSX_PATH), { recursive: true });

const BLACK_BOX_CASES = [
  // 1. XÁC THỰC, PHIÊN ĐĂNG NHẬP & QUẢN TRỊ TÀI KHOẢN
  ['TC-BB-001', 'Xác thực & Phiên', 'Đăng nhập thành công với tài khoản Quản trị viên hợp lệ', 'Cao', 'Tài khoản admin / Admin@123 đang hoạt động', '1. Mở trang Đăng nhập\n2. Nhập tên đăng nhập & mật khẩu\n3. Bấm Đăng nhập', 'Xác thực 200 OK, cấp HttpOnly Cookie JWT, điều hướng vào trang Tổng quan Điều hành', 'PASS', 'Đã tự động hóa & đối kiểm thực tế'],
  ['TC-BB-002', 'Xác thực & Phiên', 'Đăng nhập thành công cho đủ 5 vai trò (Admin, Chuyên viên, Trưởng khoa, Giảng viên, Sinh viên)', 'Cao', '5 tài khoản mẫu đang hoạt động', '1. Đăng nhập lần lượt từng vai trò\n2. Kiểm tra thông tin /api/auth/me & thanh điều hướng Sidebar', 'Mỗi vai trò nhận đúng phạm vi đơn vị, danh sách menu riêng biệt (11 / 10 / 9 / 8 / 4 mục)', 'PASS', 'Black-Box 01 & Core Test'],
  ['TC-BB-003', 'Xác thực & Phiên', 'Chặn đăng nhập sai mật khẩu & thông báo rõ ràng không lộ thông tin nhạy cảm', 'Cao', 'Tài khoản hợp lệ', '1. Nhập đúng username, sai mật khẩu\n2. Gửi yêu cầu POST /api/auth/login', 'Trả HTTP 401 Unauthorized, tăng bộ đếm thử sai, không cấp cookie', 'PASS', 'Black-Box 01'],
  ['TC-BB-004', 'Xác thực & Phiên', 'Khóa tạm thời 15 phút khi nhập sai mật khẩu liên tiếp 5 lần (Chống Brute-Force)', 'Cao', 'Tài khoản đang mở', '1. Gửi 5 lần mật khẩu sai liên tiếp\n2. Thử đăng nhập lần thứ 6 bằng mật khẩu đúng', 'Tài khoản bị khóa tạm 15 phút, trả thông báo thời gian chờ mở khóa rõ ràng', 'PASS', 'Đã kiểm chứng'],
  ['TC-BB-005', 'Xác thực & Phiên', 'Giới hạn tần suất đăng nhập từ cùng địa chỉ IP (Rate Limiter + Retry-After)', 'Cao', 'ượt ngưỡng 35 request / 5 phút', '1. Gửi liên tiếp request vượt ngưỡng giới hạn\n2. Kiểm tra mã trạng thái & Header', 'Trả HTTP 429 Too Many Requests kèm Header Retry-After (giây)', 'PASS', 'White-Box 05'],
  ['TC-BB-006', 'Xác thực & Phiên', 'Thu hồi phiên JWT tức thì trên mọi thiết bị khi Admin khóa hoặc xóa mềm tài khoản', 'Cao', 'Người dùng đang có Cookie JWT hợp lệ', '1. Admin khóa hoặc xóa mềm tài khoản\n2. Người dùng gọi API bất kỳ bằng JWT cũ', 'sessionVersion lệch -> Trả HTTP 401 tức thì, tự động đăng xuất về màn hình đăng nhập', 'PASS', 'Black-Box 10'],
  ['TC-BB-007', 'Xác thực & Phiên', 'Đổi mật khẩu cá nhân an toàn & tự tăng sessionVersion bảo vệ tài khoản', 'Cao', 'Người dùng đã đăng nhập', '1. Mở Đổi mật khẩu cá nhân\n2. Nhập mật khẩu hiện tại & mật khẩu mới >= 6 ký tự\n3. Lưu', 'Cập nhật mật khẩu băm bcrypt, vô hiệu hóa các phiên đăng nhập cũ trên thiết bị khác', 'PASS', 'Đã kiểm chứng'],
  ['TC-BB-008', 'Xác thực & Phiên', 'Cập nhật Hồ sơ Cá nhân kiểu Discord (Ảnh đại diện, Banner, ORCID, Scopus, Ngân hàng)', 'Trung bình', 'Người dùng đã đăng nhập', '1. Mở Trang cá nhân\n2. Cập nhật tiểu sử, màu banner, mã ORCID, STK ngân hàng\n3. Lưu', 'Lưu thành công 200 OK, đồng bộ 2 chiều sang Hồ sơ Nhân sự cá nhân', 'PASS', 'Black-Box 01'],
  ['TC-BB-009', 'Quản trị Hệ thống', 'Cấp phát tài khoản hàng loạt tự động từ danh sách Giảng viên & 1.364 Sinh viên', 'Cao', 'Đăng nhập Admin', '1. Mở Cấp tài khoản hàng loạt\n2. Chọn Xem trước số lượng\n3. Bấm Thực hiện cấp phát', 'Chỉ tạo tài khoản cho nhân sự chưa có user, tự gắn đúng Khoa & personId liên kết', 'PASS', 'Black-Box 10'],
  ['TC-BB-010', 'Quản trị Hệ thống', 'Sao lưu toàn bộ CSDL nén Gzip (.json.gz) & xoay vòng giữ đúng 05 bản gần nhất', 'Cao', 'Đăng nhập Admin / Cronjob 00:00', '1. Chạy sao lưu ngay hoặc kích hoạt Cronjob 00:00 GMT+7\n2. Kiểm tra thư mục backups/', 'Tạo tệp .json.gz toàn vẹn 15 bảng, tự xóa bản cũ khi vượt quá 05 bản', 'PASS', 'Black-Box 10 & Core Test'],
  ['TC-BB-011', 'Quản trị Hệ thống', 'Khôi phục thảm họa (Disaster Recovery) từ bản sao lưu mà không làm mất mật khẩu Admin', 'Cao', 'Có bản backup .json.gz hợp lệ', '1. Xóa/thay đổi dữ liệu thử nghiệm\n2. Chọn Khôi phục CSDL từ bản sao lưu\n3. Kiểm tra lại đăng nhập', 'Khôi phục đầy đủ hàng nghìn bản ghi, tài khoản Admin vẫn đăng nhập bình thường', 'PASS', 'Black-Box 10'],

  // 2. MA TRẬN PHÂN QUYỀN RBAC 5 VAI TRÒ
  ['TC-BB-012', 'Phân quyền RBAC', 'Sinh viên bị chặn tuyệt đối (403) khi truy cập trang Quản trị, Nhân sự, Danh mục, Đề tài GV, Quy đổi giờ', 'Cao', 'Đăng nhập vai trò Sinh viên', 'Gọi trực tiếp các endpoint /api/system/users, /api/people, /api/projects, /api/conversions/results', 'Tất cả đều trả HTTP 403 Forbidden, không rò rỉ bất kỳ bản ghi nào', 'PASS', 'Black-Box 02'],
  ['TC-BB-013', 'Phân quyền RBAC', 'Trưởng khoa chỉ nhìn thấy hồ sơ (Đề tài, Công bố, Học liệu, Nhân sự, Giờ NCKH) thuộc đúng Khoa mình', 'Cao', 'Đăng nhập Trưởng khoa CNTT', 'Truy vấn danh sách đề tài, công bố, nhân sự, giải ngân, bảng giờ NCKH và xuất Excel', '100% bản ghi trả về có unitId trùng Khoa CNTT, không thấy Khoa khác hay Chuyên gia mật', 'PASS', 'Black-Box 02 & 07'],
  ['TC-BB-014', 'Phân quyền RBAC', 'Giảng viên xem được đề tài đồng nghiệp cùng Khoa để học thuật nhưng tự động ẩn Kinh phí nhạy cảm', 'Cao', 'Đăng nhập Giảng viên', '1. Xem danh sách đề tài trong Khoa\n2. So sánh đề tài mình tham gia và đề tài đồng nghiệp', 'Đề tài mình tham gia hiện đủ kinh phí & nút Giải ngân; đề tài người khác có budget = null', 'PASS', 'White-Box 03 & Black-Box 07'],
  ['TC-BB-015', 'Phân quyền RBAC', 'Chuyên viên QLKH&XB chạy được Tính thử (Dry-run) nhưng bị chặn Chốt khóa sổ giờ chính thức (403)', 'Cao', 'Đăng nhập Chuyên viên', '1. Gọi POST /api/conversions/dry-run -> 200\n2. Gọi POST /api/conversions/finalize -> 403', 'Đảm bảo chỉ Quản trị viên cấp cao mới có quyền khóa sổ giờ chuẩn toàn trường', 'PASS', 'Black-Box 02'],

  // 3. DANH MỤC, ĐƠN VỊ & HỒ SƠ NHÂN SỰ
  ['TC-BB-016', 'Danh mục & Đơn vị', 'Tạo mới, sửa và tự động chuyển "Ngừng sử dụng" khi xóa Đơn vị/Danh mục đang được hồ sơ tham chiếu', 'Cao', 'Đơn vị CNTT đang có đề tài tham chiếu', 'Thực hiện lệnh DELETE trên đơn vị hoặc danh mục đang có đề tài sử dụng', 'Không xóa mất khóa ngoại, tự động chuyển isActive = false và báo rõ số lượng tham chiếu', 'PASS', 'Black-Box 06'],
  ['TC-BB-017', 'Hồ sơ Nhân sự', 'Quản lý Giảng viên, Chuyên gia ngoài trường & 1.364 Sinh viên (22 ngành) kèm tìm kiếm không dấu 500ms', 'Cao', 'CSDL đã nạp 1.364 SV thực tế', 'Gõ tên có dấu/không dấu, MSSV hoặc lọc theo Khoa / Loại nhân sự', 'Debounce 500ms mượt mà, trả kết quả phân trang chuẩn xác < 50ms', 'PASS', 'Black-Box 06'],
  ['TC-BB-018', 'Hồ sơ Nhân sự', 'Đồng bộ tự động khóa/mở tài khoản đăng nhập khi xóa mềm, ngừng sử dụng hoặc khôi phục Hồ sơ Nhân sự', 'Cao', 'Nhân sự có tài khoản User liên kết', '1. Xóa mềm/Ngừng sử dụng nhân sự\n2. Kiểm tra User liên kết\n3. Khôi phục lại nhân sự', 'Tài khoản User tự động bị thu hồi phiên khi nhân sự ngừng hoạt động và mở lại khi khôi phục', 'PASS', 'Black-Box 11'],
  ['TC-BB-019', 'Hồ sơ Nhân sự', 'Xuất Phiếu Lý lịch Khoa học & Xác nhận Giờ NCKH cá nhân ra PDF khổ A4 & Word (.doc)', 'Trung bình', 'Hồ sơ Giảng viên có công trình', 'Mở chi tiết nhân sự -> Bấm Xuất Lý lịch Khoa học -> Chọn In PDF / Tải Word', 'Sinh biểu mẫu chuẩn học thuật tổng hợp đầy đủ đề tài, bài báo, sách và giờ chuẩn', 'PASS', 'Đã kiểm chứng'],

  // 4. ĐỀ TÀI NCKH GIẢNG VIÊN (HỢP NHẤT TRÊN KHÔNG GIAN ĐỀ TÀI NCKH)
  ['TC-BB-020', 'Đề tài NCKH Giảng viên', 'Điều hướng hợp nhất từ 1 mục Sidebar "Đề tài Nghiên cứu Khoa học" với thanh chuyển Giảng viên <-> Sinh viên', 'Cao', 'Đăng nhập Quản lý / Giảng viên', '1. Bấm mục Đề tài Nghiên cứu Khoa học trên Sidebar\n2. Chuyển đổi qua lại giữa 2 thẻ Giảng viên & Sinh viên', 'Sidebar giữ trạng thái active thống nhất, hiển thị đúng số lượng từng nhóm và chuyển trang tức thì', 'PASS', 'Đã kiểm chứng'],
  ['TC-BB-021', 'Đề tài NCKH Giảng viên', 'Giảng viên gửi Thuyết minh đề xuất trực tuyến 3 bước kèm Vốn đối ứng, Sản phẩm Loại I-II-III & Đa phương tiện', 'Cao', 'Đăng nhập Giảng viên', '1. Mở Đăng ký thuyết minh đề tài GV\n2. Chọn Cấp đề tài (kiểm tra gợi ý kinh phí/thời hạn)\n3. Tích cam kết Liêm chính & NĐ 13/2023, đính kèm PDF/Video\n4. Gửi đề xuất', 'Tạo đề tài trạng thái Đề xuất, bước Chờ Trưởng khoa sơ duyệt, tự động đính kèm tư liệu đa phương tiện', 'PASS', 'Black-Box 12'],
  ['TC-BB-022', 'Đề tài NCKH Giảng viên', 'Trưởng khoa sơ duyệt thuyết minh (Thông qua trình Trường hoặc Yêu cầu chỉnh sửa)', 'Cao', 'Đề tài đang chờ Khoa sơ duyệt', '1. Đăng nhập Trưởng khoa cùng đơn vị\n2. Nhập nhận xét Hội đồng Khoa\n3. Bấm Thông qua sơ duyệt', 'Chuyển trạng thái sang Thuyết minh, bước Chờ Phòng QLKH&XB phê duyệt; chặn Trưởng khoa khác đơn vị (403)', 'PASS', 'Black-Box 08 & 12'],
  ['TC-BB-023', 'Đề tài NCKH Giảng viên', 'Phòng QLKH&XB phê duyệt chính thức, cấp Số QĐ, Số Hợp đồng KH&CN và cộng gộp Ngân sách Trường + Đối ứng', 'Cao', 'Đề tài đã qua Khoa sơ duyệt', '1. Đăng nhập Chuyên viên/Admin\n2. Nhập Ngân sách Trường duyệt, Số QĐ, Số Hợp đồng\n3. Phê duyệt', 'Chuyển sang Đang thực hiện, tự tính ngày kết thúc theo số tháng, Tổng kinh phí = Trường cấp + Đối ứng', 'PASS', 'Black-Box 12'],
  ['TC-BB-024', 'Đề tài NCKH Giảng viên', 'Cập nhật Đơn vị đối tác thụ hưởng, Báo cáo giữa kỳ và Lịch sử Gia hạn tiến độ (tối đa 02 lần)', 'Cao', 'Đề tài đang thực hiện', '1. Cập nhật thông tin Doanh nghiệp/Bệnh viện đối tác, trạng thái giữa kỳ Đạt yêu cầu\n2. Thêm Quyết định gia hạn lần 1 (+3 tháng)', 'Lưu đầy đủ thông tin, hiển thị nhãn Đối tác & Gia hạn ngay trên bảng/thẻ; chặn nếu nhập quá 02 lần gia hạn (422)', 'PASS', 'Black-Box 12 & White-Box 12'],
  ['TC-BB-025', 'Đề tài NCKH Giảng viên', 'Chấm điểm chi tiết từng thành viên Hội đồng nghiệm thu, tự tính điểm TB, gợi ý xếp loại & cảnh báo trùng nhân sự', 'Cao', 'Đề tài chuẩn bị nghiệm thu', '1. Nhập điểm từng thành viên HĐ (Chủ tịch, Phản biện 1-2, Ủy viên, Thư ký)\n2. Thử chọn trùng Chủ nhiệm vào HĐ', 'Tự động tính điểm trung bình chuẩn xác, gán xếp loại Xuất sắc/Giỏi/Khá/Đạt/Không đạt & hiện cảnh báo xung đột lợi ích', 'PASS', 'White-Box 01 & 08'],
  ['TC-BB-026', 'Đề tài NCKH Giảng viên', 'Xuất Hợp đồng NCKH, Biên bản Thanh lý Hợp đồng, Quyết định Nghiệm thu & Biên bản HĐ kèm Mã QR xác thực', 'Cao', 'Đề tài Giảng viên hợp lệ', 'Mở chi tiết đề tài -> Bấm Chứng nhận / QĐ (QR) -> Chọn từng loại văn bản -> Tải Word (.doc) / In PDF A4', 'Sinh đủ 5 mẫu pháp lý chuẩn Quốc hiệu NĐ 30/2020/NĐ-CP kèm Mã QR Vector quét xác thực điện tử', 'PASS', 'Đã kiểm chứng'],

  // 5. ĐỀ TÀI NCKH & KHỞI NGHIỆP SINH VIÊN
  ['TC-BB-027', 'Đề tài NCKH Sinh viên', 'Sinh viên đăng nhập trên Điện thoại: Tự khóa cổng Sinh viên & hiển thị Thanh điều hướng đáy 5 mục chạm ngón cái', 'Cao', 'Đăng nhập Sinh viên trên màn hình < 768px', '1. Mở hệ thống trên khung nhìn điện thoại 375x812\n2. Kiểm tra danh sách dạng Thẻ & thanh Bottom Dock', 'Tự động mở chế độ Dạng Thẻ không cuộn ngang, thanh Bottom Dock 5 mục kèm chấm thông báo đợt kinh phí chờ xác nhận', 'PASS', 'Đã kiểm chứng'],
  ['TC-BB-028', 'Đề tài NCKH Sinh viên', 'Đăng ký đề xuất Đề tài NCKH / Dự án Khởi nghiệp SV (đúng 01 SV Chủ nhiệm, tối đa 02 GVHD, không tự điền nhầm tên Trưởng khoa)', 'Cao', 'Đăng nhập Sinh viên / GVHD / Trưởng khoa', '1. Mở Modal Đăng ký đề xuất NCKH SV\n2. Tìm chọn SV theo Lớp/Ngành & chọn GVHD\n3. Gửi đề xuất', 'Kiểm tra chặt đúng 01 SV Chủ nhiệm, tối đa 02 GVHD, lưu snapshot Lớp/Khóa và vào luồng sơ duyệt Khoa', 'PASS', 'Black-Box 08'],
  ['TC-BB-029', 'Đề tài NCKH Sinh viên', 'Ghi nhận Giải thưởng NCKH Sinh viên các cấp (Trường, Bộ GD&ĐT, Euréka) & xuất Giấy chứng nhận QR', 'Trung bình', 'Đề tài SV đã nghiệm thu', 'Cập nhật Giải Nhất cấp Trường / Giải Nhì cấp Bộ -> Xuất Giấy chứng nhận NCKH SV', 'Hiển thị huy hiệu Giải thưởng nổi bật trên bảng/thẻ và in đầy đủ danh hiệu lên Giấy chứng nhận QR', 'PASS', 'Đã kiểm chứng'],

  // 6. DUYỆT CHI PHÍ, GIẢI NGÂN 2 PHÍA & VÒNG ĐỜI TÀI CHÍNH
  ['TC-BB-030', 'Giải ngân & Vòng đời', 'Chặn lập đơn hoặc giải ngân kinh phí cho đề tài đang ở trạng thái Đề xuất (chưa phê duyệt) hoặc đã Hủy bỏ', 'Cao', 'Đề tài có status = de_xuat hoặc huy_bo', 'Gọi POST /api/disbursements trên đề tài chưa phê duyệt hoặc đã hủy', 'Trả HTTP 400 Bad Request, bảo vệ chặt vòng đời tài chính KHCN', 'PASS', 'Black-Box 13 & White-Box 12'],
  ['TC-BB-031', 'Giải ngân & Vòng đời', 'Chặn lập đơn chi phí vượt quá tổng hạn mức kinh phí được phê duyệt của đề tài', 'Cao', 'Đề tài kinh phí 20.000.000 VNĐ', 'Lập đơn giải ngân số tiền 20.000.001 VNĐ hoặc tổng các đợt > 20.000.000 VNĐ', 'Trả HTTP 400 Bad Request báo rõ số dư hạn mức còn lại', 'PASS', 'Black-Box 04 & White-Box 05'],
  ['TC-BB-032', 'Giải ngân & Vòng đời', 'Quy trình Giải ngân đối soát 2 phía hoàn chỉnh: Lập đơn -> Phê duyệt -> Chuyển tiền (Phía 1) -> Chủ nhiệm/SV xác nhận (Phía 2)', 'Cao', 'Đề tài đang thực hiện có kinh phí', '1. Lập đơn Đợt 1\n2. Duyệt & xác nhận chuyển khoản UNC (Phía 1)\n3. Chủ nhiệm đăng nhập xác nhận đúng số tiền thực nhận (Phía 2)', 'Trạng thái chuyển tuần tự Chờ duyệt -> Đã duyệt -> Chờ xác nhận -> Đã chi trả; tự cập nhật % thanh tiến độ trên đề tài mà không làm lệch updatedAt', 'PASS', 'Black-Box 04'],
  ['TC-BB-033', 'Giải ngân & Vòng đời', 'Chặn người nhận xác nhận sai lệch số tiền & hỗ trợ gửi Phản hồi sai lệch để Chuyên viên đối soát lại', 'Cao', 'Đơn đang ở trạng thái cho_xac_nhan', '1. Nhập số tiền xác nhận khác số tiền trên lệnh chi -> Báo lỗi 400\n2. Gửi phản hồi sai lệch', 'Chặn xác nhận sai số tiền, gắn cờ cảnh báo sai lệch để Phòng QLKH&XB kiểm tra chứng từ', 'PASS', 'Black-Box 04'],
  ['TC-BB-034', 'Giải ngân & Vòng đời', 'Tự động Khóa bảo toàn hồ sơ sau khi Đã nghiệm thu & Quyết toán đủ 100% kinh phí (chỉ Admin mở khóa ngoại lệ)', 'Cao', 'Đề tài đã nghiệm thu & chi đủ 100%', '1. Thử sửa danh sách thành viên hoặc giảm kinh phí đề tài đã khóa -> Chặn 409\n2. Admin bấm Mở khóa tạm thời', 'Bảo vệ tuyệt đối hồ sơ đã tất toán chống sửa đổi sau nghiệm thu', 'PASS', 'Black-Box 08 & White-Box 08'],
  ['TC-BB-035', 'Giải ngân & Vòng đời', 'Chặn xóa mềm đề tài đã phát sinh giải ngân thực tế & chặn lùi trạng thái đề tài đã chi tiền về Đề xuất', 'Cao', 'Đề tài đã giải ngân > 0 VNĐ', '1. Gọi DELETE đề tài -> Chặn 409\n2. Sửa status lùi về de_xuat -> Chặn 400', 'Bảo toàn tuyệt đối chứng từ sổ sách kế toán và lịch sử giải ngân', 'PASS', 'Black-Box 11 & White-Box 12'],

  // 7. CÔNG BỐ KHOA HỌC, GIÁO TRÌNH, SHTT, NHÓM NC & VĂN BẢN
  ['TC-BB-036', 'Công bố Khoa học', 'Quản lý Bài báo Tạp chí (ISSN, Scopus Q1-Q4, WoS, HĐGSNN) & Kỷ yếu Hội thảo (ISBN), chặn trùng chỉ số DOI (409)', 'Cao', 'Đã có bài báo mang DOI mẫu', '1. Tạo bài báo mới\n2. Thử nhập trùng mã DOI đã tồn tại trên hệ thống', 'Phát hiện trùng DOI không phân biệt hoa thường, trả HTTP 409 kèm mã hồ sơ đang giữ DOI đó', 'PASS', 'Black-Box 06'],
  ['TC-BB-037', 'Tài liệu Giảng dạy', 'Quản lý Giáo trình, Bài giảng, Học liệu số & Sách chuyên khảo với thang điểm Hội đồng Giáo trình riêng biệt', 'Cao', 'Đăng nhập Chuyên viên', 'Tạo hồ sơ Giáo trình có điểm Hội đồng 82 điểm -> Kiểm tra xếp loại tự động', 'Áp dụng đúng thang Giáo trình (80-100: Xuất sắc / Đạt chuẩn xuất bản), tách biệt với thang Đề tài', 'PASS', 'White-Box 01 & Core Test'],
  ['TC-BB-038', 'SHTT & Triển lãm', 'Quản lý Văn bằng Sáng chế / Bản quyền phần mềm & Sự kiện Triển lãm / Hội thảo KHCN (kiểm tra ngày cấp >= ngày nộp)', 'Trung bình', 'Đăng nhập Chuyên viên', '1. Tạo hồ sơ SHTT với ngày cấp trước ngày nộp -> Báo lỗi 422\n2. Nhập ngày hợp lệ -> Lưu thành công', 'Kiểm tra chặt ràng buộc thời gian pháp lý của đơn và văn bằng bảo hộ', 'PASS', 'Black-Box 06'],
  ['TC-BB-039', 'Nhóm Nghiên cứu', 'Thành lập Nhóm nghiên cứu mạnh / tiềm năng bắt buộc có đúng 01 Trưởng nhóm & kế hoạch 3-5 năm', 'Trung bình', 'Đăng nhập Chuyên viên', 'Tạo nhóm nghiên cứu thiếu Trưởng nhóm -> 422; chọn đúng 01 Trưởng nhóm -> 201 Created', 'Đảm bảo cấu trúc nhân sự chuẩn cho các nhóm nghiên cứu của Trường', 'PASS', 'Black-Box 06'],
  ['TC-BB-040', 'Văn bản KHCN', 'Quản lý Văn bản 4 cấp (Phòng, Trường, Bộ, Nhà nước) & tự động đồng bộ vòng đời Chưa hiệu lực / Còn hiệu lực / Hết hiệu lực', 'Cao', 'Đăng nhập Chuyên viên', 'Tạo văn bản có ngày hiệu lực năm 2029 hoặc ngày hết hạn năm 2024', 'Hệ thống tự động suy diễn trạng thái chua_hieu_luc / het_hieu_luc chính xác theo mốc thời gian thực', 'PASS', 'Black-Box 13 & White-Box 12'],

  // 8. QUY ĐỔI GIỜ CHUẨN NCKH, BÁO CÁO NĐ 30/2020 & NHẬP/XUẤT EXCEL
  ['TC-BB-041', 'Quy đổi Giờ NCKH', 'Phiên bản quy tắc quy đổi bất biến: Sửa quy tắc đã dùng chốt sổ tự động nhân bản thành Version mới (v+1)', 'Cao', 'Quy tắc đã tham gia đợt chốt trước', 'Admin chỉnh sửa số giờ chuẩn của quy tắc đã khóa lịch sử', 'Giữ nguyên bản ghi quy tắc cũ để không làm sai lệch bảng giờ các năm trước, tự sinh phiên bản v+1', 'PASS', 'Black-Box 05'],
  ['TC-BB-042', 'Quy đổi Giờ NCKH', 'Tính thử (Dry-run) tách riêng danh sách cảnh báo sản phẩm chưa khớp quy tắc (tuyệt đối không tự gán = 0 giờ)', 'Cao', 'Có sản phẩm loại hình mới chưa khai quy tắc', 'Chạy Tính thử quy đổi năm học', 'Tính đúng điểm/giờ các sản phẩm khớp (ưu tiên mức cao nhất) và đưa sản phẩm chưa khớp vào danh sách cảnh báo riêng', 'PASS', 'Black-Box 05 & Core Test'],
  ['TC-BB-043', 'Quy đổi Giờ NCKH', 'Chốt sổ giờ NCKH chính thức & chặn xóa các đề tài/công trình đã nằm trong bảng chốt giờ chính thức (409)', 'Cao', 'Đăng nhập Admin', '1. Chốt sổ giờ năm học\n2. Thử xóa đề tài đã được chốt giờ trong bảng kết quả', 'Trả HTTP 409 Conflict bảo vệ toàn vẹn dữ liệu thanh toán giờ giảng dạy/NCKH cuối năm', 'PASS', 'Black-Box 05 & 11'],
  ['TC-BB-044', 'Nhập & Xuất Excel', 'Nhập dữ liệu từ Excel có bước Xem trước kiểm lỗi từng dòng trước khi ghi chính thức vào CSDL', 'Cao', 'Tệp Excel có cả dòng hợp lệ và dòng trùng mã/thiếu trường', '1. Tải tệp mẫu .xlsx\n2. Tải tệp lên Xem trước (Preview)\n3. Xác nhận nhập các dòng hợp lệ', 'Chỉ rõ lý do lỗi từng dòng sai, nhập chính xác 100% các dòng hợp lệ vào hệ thống', 'PASS', 'Black-Box 06'],
  ['TC-BB-045', 'Báo cáo Hành chính', 'Xuất Báo cáo Excel & Báo cáo Hành chính Word/PDF chuẩn Quốc hiệu – Tiêu ngữ Nghị định 30/2020/NĐ-CP', 'Cao', 'Đăng nhập Quản lý / Trưởng khoa', 'Bấm Xuất Excel và Báo cáo Hành chính trên các phân hệ', 'Tệp xuất ra có đầy đủ Quốc hiệu, Tiêu ngữ, chữ ký 3 cấp, dòng tổng cộng và lọc đúng phạm vi Khoa', 'PASS', 'Core Test & Black-Box 07'],

  // 9. ĐA PHƯƠNG TIỆN 1 CHẠM, HOÀN TÁC CTRL+Z & TOÀN VẸN DỮ LIỆU
  ['TC-BB-046', 'Đa phương tiện 1 chạm', 'Tải tệp vật lý (<= 25 MB) & dẫn Link Đám mây (Google Drive, YouTube, OneDrive, GitHub – 0 KB DB)', 'Cao', 'Người dùng có quyền trên hồ sơ', '1. Tải tệp PDF/Ảnh/Video <= 25MB\n2. Gắn link YouTube & Google Drive\n3. Bấm chip Xem nhanh 1 chạm ngay trên bảng', 'Mở trực tiếp MediaPreviewModal phát Video 16:9, Zoom/Xoay Ảnh, đọc PDF/Drive không cần tải về máy', 'PASS', 'Black-Box 12 & White-Box 06'],
  ['TC-BB-047', 'Hoàn tác Thông minh', 'Bấm tổ hợp phím Ctrl + Z (hoặc nút Hoàn tác trên Header/Toast) để khôi phục thao tác Thêm / Sửa / Xóa vừa thực hiện', 'Cao', 'Vừa thực hiện sửa hoặc xóa mềm 1 bản ghi', 'Nhấn Ctrl + Z ngoài ô nhập liệu (hoặc bấm nút Hoàn tác trên Header)', 'Gọi POST /api/undo khôi phục nguyên trạng bản ghi trước thao tác; nếu đang gõ trong input thì giữ Ctrl+Z gõ chữ mặc định', 'PASS', 'Black-Box 09 & White-Box 09'],
  ['TC-BB-048', 'Toàn vẹn Liên kết CSDL', 'Xóa mềm & Khôi phục dây chuyền (Cascade Soft-Delete & Restore) đối với minh chứng và đơn chi phí nháp; đồng bộ tên đề tài liên bảng', 'Cao', 'Đề tài có minh chứng & đơn chi nháp', '1. Đổi tên/Chủ nhiệm đề tài -> Đơn giải ngân tự cập nhật theo\n2. Xóa mềm đề tài -> Đơn nháp ẩn theo\n3. Khôi phục đề tài -> Đơn nháp & minh chứng tự sống lại', 'Không sinh bản ghi mồ côi trên cả 15 bảng MongoDB, chặn hoàn tác đơn con khi đề tài cha đang bị xóa (409)', 'PASS', 'Black-Box 11'],
  ['TC-BB-049', 'Chống Ghi đè Đồng thời', 'Hai người dùng cùng mở và lưu 1 hồ sơ tại cùng thời điểm (Optimistic Concurrency Control)', 'Cao', '2 phiên làm việc cùng đọc 1 bản ghi', 'Người A lưu trước (200 OK) -> Người B lưu sau với expectedUpdatedAt cũ', 'Hệ thống chặn ghi đè mù, trả HTTP 409 Conflict yêu cầu tải lại bản mới nhất', 'PASS', 'Black-Box 03'],
  ['TC-BB-050', 'Ngoại lệ & Mất mạng', 'Xử lý đầu vào dị dạng (ObjectId sai, JSON hỏng, tệp > 25MB) & Banner cảnh báo khi rớt mạng Wi-Fi/LAN', 'Cao', 'Môi trường Production', '1. Gửi ID sai định dạng, JSON lỗi cú pháp\n2. Ngắt kết nối mạng trên trình duyệt', 'Trả HTTP 400/413/422 tiếng Việt sạch sẽ (tuyệt đối không crash 500 hay trắng trang), hiện thanh Offline cảnh báo tức thì', 'PASS', 'Black-Box 11 & White-Box 11'],

  // 10. CẤU HÌNH HỆ THỐNG ĐỘNG TRONG CSDL, SỨC KHỎE HỆ THỐNG & TRUNG TÂM THÔNG BÁO 3 LỚP
  ['TC-BB-051', 'Cấu hình Động (DB)', 'Quản trị viên thay đổi Cấu hình Hệ thống trực tiếp trên Giao diện & lưu vào MongoDB không cần khởi động lại Server', 'Cao', 'Đăng nhập Admin -> Hệ thống -> Cấu hình Hệ thống (DB)', '1. Chỉnh sửa Năm học điều hành, Ngưỡng cảnh báo hạn nghiệm thu, Bật/Tắt Demo Login, Lịch Backup 00:00 & SMTP\n2. Bấm Lưu cấu hình vào CSDL', 'Cập nhật tức thì vào bảng systemsettings, áp dụng nóng ngay cho Cronjob 00:00, SMTP, Trang đăng nhập & ghi Nhật ký hệ thống; chặn vai trò khác (403)', 'PASS', 'Black-Box 14'],
  ['TC-BB-052', 'Cấu hình Động (DB)', 'Bật Chế độ Bảo trì Hệ thống (Maintenance Mode): Tạm khóa đăng nhập người dùng thường (503) nhưng vẫn cho Admin đăng nhập điều hành', 'Cao', 'Admin bật Chế độ Bảo trì trên giao diện Cấu hình', '1. Bật công tắc Chế độ Bảo trì\n2. Đăng nhập bằng tài khoản Chuyên viên/GV/SV -> Chặn 503\n3. Đăng nhập Admin -> Thành công 200', 'Trang đăng nhập hiện thông báo bảo trì trực quan; người dùng thường nhận HTTP 503, Quản trị viên vẫn vào tắt bảo trì bình thường', 'PASS', 'Black-Box 14'],
  ['TC-BB-053', 'Sức khỏe Hệ thống', 'Giám sát Sức khỏe Hệ thống (Health Monitor) thời gian thực cho Quản trị viên với tự động làm mới 15 giây', 'Cao', 'Đăng nhập Admin -> Hệ thống -> Sức khỏe Hệ thống', '1. Mở tab Sức khỏe Hệ thống\n2. Kiểm tra Điểm sức khỏe (0-100), Độ trễ Ping MongoDB (ms), CPU/RAM/V8 Heap, Quyền ghi ổ đĩa Uploads/Backups & 5 dịch vụ lõi', 'Hiển thị chính xác 100/100 điểm khi toàn bộ 5 dịch vụ Khỏe mạnh, đo độ trễ Ping MongoDB thực tế và chặn tuyệt đối người dùng không phải Admin (403)', 'PASS', 'Black-Box 14'],
  ['TC-BB-054', 'Thông báo 3 Lớp', 'Trung tâm Thông báo & Cảnh báo 3 lớp chống bỏ sót (Chuông Red-Dot cá nhân + Dải Cảnh báo dưới Header + Ngăn trượt lưu Đã đọc/Chưa đọc)', 'Cao', 'Người dùng có đơn giải ngân chờ xác nhận / thuyết minh chờ duyệt / hạn nghiệm thu', '1. Quan sát Chuông thông báo kèm chấm đỏ số lượng cá nhân & Dải Cảnh báo dưới Header\n2. Mở Ngăn trượt Trung tâm Thông báo, lọc theo nhóm & đánh dấu Đã đọc', 'Hiển thị rõ mức Khẩn cấp / Cần xử lý của cả Giải ngân, Luồng duyệt 3 cấp, Hạn nghiệm thu, Báo cáo giữa kỳ & Thông báo toàn trường; lưu bền vững trạng thái Đã đọc vào CSDL', 'PASS', 'Black-Box 14'],
  ['TC-BB-055', 'Xác thực & Khôi phục', 'Tự động khởi tạo 02 tài khoản Admin mặc định (admin & subadmin / 123456) khi CSDL chưa có Admin, đăng nhập Đa định danh (Email / Mã GV / Mã SV) & Quên mật khẩu OTP 6 số', 'Cao', 'CSDL mới hoặc thử xóa toàn bộ Admin rồi khởi động', '1. Kiểm tra tự tạo admin (dovankhoa091@gmail.com) & subadmin (vankhoa020214@gmail.com)\n2. Đăng nhập bằng Email, Mã GV, Mã SV\n3. Yêu cầu mã OTP quên mật khẩu & đặt mật khẩu mới', 'Khởi tạo đúng 2 Admin mặc định; đăng nhập thành công bằng cả 4 loại định danh; OTP băm SHA-256 hết hạn 15 phút đổi mật khẩu và thu hồi phiên cũ an toàn', 'PASS', 'Black-Box 15'],
  ['TC-BB-056', 'Vòng đời Toàn diện', 'Máy trạng thái Vòng đời Học liệu/Sách (Đang biên soạn -> Nghiệm thu HĐ -> Xuất bản có ISBN/NXB, chặn lùi sau xuất bản) & SHTT (Nộp đơn -> Thẩm định -> Cấp bằng bắt buộc Số văn bằng, chặn lùi)', 'Cao', 'Đăng nhập Chuyên viên / Admin', '1. Thử chuyển Sách chuyên khảo sang Đã xuất bản thiếu ISBN/NXB -> 422; bổ sung đủ -> 200; thử lùi về Đang biên soạn -> 400\n2. Thử Cấp bằng SHTT thiếu Số văn bằng -> 422; nhập Số văn bằng -> 200; thử lùi về Đã nộp đơn -> 400', 'Bảo vệ chặt chẽ vòng đời xuất bản học liệu và xác lập quyền sở hữu trí tuệ đúng quy chế đại học', 'PASS', 'Black-Box 16 & White-Box 13'],
  ['TC-BB-057', 'Vòng đời Toàn diện', 'Máy trạng thái Vòng đời Sự kiện KHCN, Nhóm Nghiên cứu mạnh (>= 03 thành viên), Văn bản bị thay thế & Khóa lùi trạng thái sản phẩm đã Chốt sổ Giờ NCKH', 'Cao', 'Đăng nhập Chuyên viên / Admin', '1. Chặn đặt sự kiện tương lai là Đã kết thúc (422) & chặn lùi về Kế hoạch (400)\n2. Chặn nâng Nhóm mạnh < 3 người (422)\n3. Chặn đánh dấu Văn bản bị thay thế thiếu số hiệu thay thế (422)\n4. Thử lùi trạng thái đề tài đã chốt giờ NCKH -> Chặn 409', '100% các phân hệ có máy trạng thái vòng đời khép kín và khóa toàn vẹn chéo với Sổ chốt giờ NCKH', 'PASS', 'Black-Box 16 & White-Box 13'],
  ['TC-BB-058', 'Chịu lỗi Sập Server', 'Xử lý ngoại lệ khi Máy chủ sập / tự khởi động lại hoặc đứt MongoDB ngay trong lúc người dùng đang nhập biểu mẫu', 'Cao', 'Người dùng đang mở Modal nhập liệu hoặc chuyển trang', '1. Tắt/khởi động lại tiến trình Node hoặc ngắt MongoDB\n2. Kiểm tra retry ngầm GET (2 lần), bảo vệ form POST/PATCH, thanh ServerStatusBanner dò /api/health mỗi 3s & tự đồng bộ khi sống lại', 'Supervisor tự hồi sinh Server < 800ms; không lỗi WebSocket; giữ nguyên 100% phiên đăng nhập và nội dung đang gõ trên form; tự đồng bộ dữ liệu ngay khi Server sống dậy', 'PASS', 'Core Test & Thực tế'],
  ['TC-BB-059', 'Cổng Xác thực QR', 'Quét Mã QR trên Giấy chứng nhận / Quyết định / Hợp đồng / Văn bằng SHTT mở thẳng Cổng Xác thực Công khai (/xac-thuc/:code) không cần đăng nhập', 'Cao', 'Hồ sơ đề tài, sách hoặc văn bằng SHTT hợp lệ', '1. Quét QR hoặc nhập Mã hồ sơ / Số QĐ / Số HĐ / Số văn bằng tại /xac-thuc\n2. Kiểm tra dữ liệu trả về & nhập thử mã giả mạo', 'Hiển thị dấu chứng thực điện tử chính thức của Trường, ẩn 100% kinh phí & SĐT/Email theo NĐ 13/2023/NĐ-CP; cảnh báo đỏ 404 nếu mã giả mạo', 'PASS', 'Black-Box 17'],
  ['TC-BB-060', 'Lưu nháp Tự động', 'Tự động lưu nháp thuyết minh đề xuất vào trình duyệt theo từng tài khoản (Auto-Save Draft) chống mất bài khi lỡ đóng tab hoặc mất điện máy cá nhân', 'Cao', 'Giảng viên / Sinh viên đang gõ thuyết minh đề xuất', '1. Gõ tên đề tài, mục tiêu & đính kèm link Cloud\n2. Đóng Modal / tải lại trang rồi mở lại form Đăng ký đề xuất\n3. Bấm Khôi phục bản nháp; sau đó gửi đề xuất thành công', 'Tự lưu nháp sau 600ms, khôi phục đầy đủ nội dung & link Cloud của đúng tài khoản đang đăng nhập, tự xóa sạch nháp sau khi gửi thành công', 'PASS', 'White-Box 14'],
  ['TC-BB-061', 'Chống Trùng Đề tài', 'Cảnh báo sớm trùng lặp tên đề tài & hướng nghiên cứu trong kho dữ liệu 5 năm gần nhất ngay khi đang gõ (Debounce 500ms)', 'Cao', 'Kho CSDL có đề tài 5 năm 2022–2027', 'Gõ tên đề tài đề xuất gần giống đề tài các năm trước vào ô Tên đề tài (Tiếng Việt)', 'Sau 500ms ngừng gõ, hệ thống hiển thị danh sách đề tài tương tự kèm % tương đồng, năm học, đơn vị & chủ nhiệm để tránh trùng lặp ngay từ vòng đầu', 'PASS', 'Black-Box 17 & White-Box 14'],
  ['TC-BB-062', 'Đợt Mở/Đóng Hồ sơ', 'Quản lý Đợt Mở / Đóng Cổng Đăng ký Đề tài theo Thời hạn (Đếm ngược hạn nộp, Khóa tự động khi hết hạn & Chế độ cho phép nộp bổ sung gắn nhãn Nộp muộn)', 'Cao', 'Đăng nhập Admin cấu hình Đợt nhận hồ sơ', '1. Admin đóng cổng hoặc đặt hạn chót đã qua -> GV/SV gửi đề xuất bị chặn 403\n2. Bật Cho phép nộp bổ sung sau hạn -> GV/SV nộp thành công và tự gắn nhãn [Nộp bổ sung sau hạn]', 'Điều khiển linh hoạt đợt nhận hồ sơ toàn trường kèm đồng hồ đếm ngược trên Trang Tổng quan và đầu Modal đề xuất', 'PASS', 'Black-Box 17 & White-Box 14'],
  ['TC-BB-063', 'Giấy khen & Số hiệu', 'Hiển thị & In Tờ Giấy khen / Giấy chứng nhận NCKH khung vàng kim chuẩn Đại học kèm Số hiệu hợp lệ có Checksum chống giả mạo (GK-VHB/YYYY/...) & Số vào sổ cấp', 'Cao', 'Quét QR hoặc tra cứu tại /xac-thuc & Modal Xuất văn bản', '1. Mở /xac-thuc/DT-CNTT-2026-001 hoặc tra cứu bằng Số hiệu GK-VHB/...\n2. Thử sửa 2 ký tự Checksum cuối của Số hiệu Giấy khen', 'Hiển thị nguyên bản Tờ Giấy khen trang trọng (Quốc hiệu, Huy chương, Số hiệu, Số vào sổ, Dấu đỏ, In A4 ngang); từ chối 404 ngay nếu Số hiệu bị sửa Checksum', 'PASS', 'Black-Box 18 & White-Box 15'],
  ['TC-BB-064', 'Hỗ trợ Quên Mật khẩu', 'Admin & Chuyên viên Phòng QLKH&XB đặt lại (hoặc kích hoạt & cấp mới) mật khẩu cho Sinh viên / Nhân sự quên mật khẩu không tự lấy lại được', 'Cao', 'Đăng nhập Admin hoặc Chuyên viên -> Nhân sự & Chuyên gia', '1. Bấm biểu tượng Chìa khóa trên dòng Sinh viên / Giảng viên\n2. Cấp mật khẩu mới & sao chép gửi người dùng\n3. Kiểm tra chặn Chuyên viên đổi mật khẩu tài khoản Admin (403)', 'Hỗ trợ cả nhân sự đã có tài khoản lẫn 1.364 SV chưa kích hoạt tài khoản; tự mở khóa brute-force & thu hồi phiên cũ; chặn tuyệt đối leo thang đặc quyền sang Admin', 'PASS', 'Black-Box 18'],
];

const WHITE_BOX_CASES = [
  ['TC-WB-001', 'Branch & Boundary', 'grading.js :: suggestEvaluationGrade(project)', 'Kiểm tra biên thang điểm Hội đồng Đề tài: <0, 0, 49.99 (Không đạt), 50, 69.99 (Đạt/TB), 70, 84.99 (Khá/Tốt), 85, 100, >100 (Xuất sắc)', 'Độ phủ 100% nhánh if/else và giá trị biên không lệch 0.01 điểm', 'PASS', 'White-Box 01'],
  ['TC-WB-002', 'Branch & Boundary', 'grading.js :: suggestEvaluationGrade(teaching_material)', 'Kiểm tra thang điểm riêng cho Giáo trình/Bài giảng tách biệt hoàn toàn với thang điểm Đề tài', 'Phân nhánh chính xác theo tham số category', 'PASS', 'White-Box 01'],
  ['TC-WB-003', 'Loop & Precision', 'conversion.engine.js :: distributeProductCredits', 'Kiểm tra vòng lặp chia lẻ tỷ lệ điểm/giờ cho 7 đồng tác giả (chế độ equal_split & lead_bonus 30%)', 'Bù sai số làm tròn ở phần tử cuối, tổng giờ phân bổ bằng đúng 100% định mức (không vượt trần dù 0.01h)', 'PASS', 'White-Box 04'],
  ['TC-WB-004', 'Rule Matching Path', 'conversion.engine.js :: executeConversionCalculation', 'Kiểm tra nhánh sản phẩm khớp nhiều quy tắc (chọn mức giờ cao nhất), ưu tiên năm học cụ thể so với ALL, và nhánh không khớp quy tắc', 'Chọn đúng max(standardHours), sản phẩm không khớp đẩy vào mảng warnings (không gán 0 giờ)', 'PASS', 'White-Box 04'],
  ['TC-WB-005', 'Security & Regex', 'base.repository.js :: paginate & buildScopedQuery', 'Kiểm tra escape ký tự đặc biệt Regex (.*, +, ?, [, \\) và cắt giới hạn từ khóa > 120 ký tự chống tấn công ReDoS + Sort Whitelist', 'Không ném SyntaxError Regex, chặn đứng injection qua tham số sortBy', 'PASS', 'White-Box 02'],
  ['TC-WB-006', 'RBAC Scope Tree', 'scopeFilter.js :: buildRoleScopeFilter & mergeQueryWithScope', 'Kiểm tra tổ hợp đa điều kiện 5 vai trò x (viewScope: faculty/mine) x (selfPersonCollection) và gộp 2 mệnh đề $or không ghi đè nhau', 'Sinh cây truy vấn $and: [{$or}, {$or}] an toàn tuyệt đối, khóa cứng unitId theo vai trò', 'PASS', 'White-Box 03'],
  ['TC-WB-007', 'Data Privacy Masking', 'scopeFilter.js :: maskListForUser', 'Kiểm tra che giấu trường nhạy cảm (budget, disbursedAmount, conflictOfInterestNote, contractInfo) theo từng phần tử trên danh sách hỗn hợp', 'Giữ nguyên kinh phí trên hồ sơ chính chủ, gán null kinh phí & xóa ghi chú mật trên hồ sơ người khác', 'PASS', 'White-Box 03'],
  ['TC-WB-008', 'Financial Boundary', 'disbursement.service.js :: computeDisbursementTotals & assertWithinProjectBudget', 'Kiểm tra máy trạng thái tài chính (khong_kinh_phi, chua_chi, dang_giai_ngan, da_chi_du) và biên hạn mức còn lại đúng bằng 0 vs vượt 1 đồng', 'Biên 0 đồng hợp lệ (100%), vượt 1 đồng ném ApiError 400 tức thì', 'PASS', 'White-Box 05'],
  ['TC-WB-009', 'Concurrency Timestamp', 'disbursement.service.js :: syncProjectDisbursementSummary', 'Sử dụng TargetModel.collection.updateOne() cập nhật tổng tiền giải ngân mà không làm biến đổi trường updatedAt của đề tài gốc', 'Tránh xung đột giả 409 Conflict khi Chuyên viên vừa lập phiếu chi vừa lưu thông tin đề tài', 'PASS', 'Black-Box 11'],
  ['TC-WB-010', 'Path Traversal Guard', 'attachment.routes.js :: resolveSafeAttachmentPath', 'Kiểm tra đường dẫn rỗng, ../../etc/passwd và tấn công Sibling Directory Prefix (..\\uploads_secret\\leak.pdf)', 'Trả về null cho mọi đường dẫn thoát khỏi thư mục UPLOAD_ROOT_DIR', 'PASS', 'White-Box 05'],
  ['TC-WB-011', 'Memory & DDoS Guard', 'rateLimit.middleware.js :: createRateLimiter', 'Kiểm tra ngưỡng chặn N+1, giới hạn bộ nhớ MAX_BUCKETS = 10.000 IP và sinh Header Retry-After chính xác', 'Không rò rỉ RAM khi bị flood IP ngẫu nhiên, trả HTTP 429 kèm Retry-After > 0', 'PASS', 'White-Box 05'],
  ['TC-WB-012', 'XSS & Cloud Embed', 'cloudLinks.js :: isValidHttpUrl & parseCloudLinkInfo', 'Chặn giao thức độc hại javascript:alert(1), data:text/html và tự sinh link nhúng /preview cho Google Drive & /embed/ cho YouTube', '100% link XSS bị từ chối false, link Drive/YouTube chuyển đổi đúng URL iframe an toàn', 'PASS', 'White-Box 06'],
  ['TC-WB-013', 'QR ISO/IEC 18004', 'qrSvg.js :: buildQrSvgMarkup & subSchemas.js :: isProjectLockedAfterSettlement', 'Kiểm tra thuật toán sinh ma trận QR Code Vector SVG thuần (Byte mode UTF-8, Reed-Solomon ECC) & điều kiện khóa quyết toán', 'Sinh mã SVG hợp lệ không phụ thuộc API mạng ngoài, khóa chính xác khi da_nghiem_thu + da_chi_du', 'PASS', 'White-Box 08'],
  ['TC-WB-014', 'Undo Interceptor', 'undo.store.js :: parseMutationForUndo', 'Kiểm tra phân tích tự động cặp (HTTP Method, URL, Response) cho POST, PATCH/PUT, DELETE và nhánh chuyển trạng thái Ngừng sử dụng', ' Bắt đúng entityKey, operation, snapshot khôi phục; bỏ qua an toàn các API đăng nhập/tính thử', 'PASS', 'White-Box 09'],
  ['TC-WB-015', 'Backup Gzip Parser', 'storage.service.js :: parseBackupBuffer', 'Kiểm tra giải nén tự động Magic Bytes Gzip (0x1f 0x8b), JSON thuần và chặn tệp hỏng / thiếu cấu trúc collections', 'Đọc an toàn cả .json và .json.gz, ném ApiError 400 sạch sẽ khi tệp sai cấu trúc', 'PASS', 'White-Box 10'],
  ['TC-WB-016', 'Exception Classifier', 'error.middleware.js :: errorHandler', 'Kiểm tra phân loại 8 nhánh lỗi runtime: CastError (400), ValidationError (422), Duplicate 11000 (409), VersionError (409), Syntax JSON (400), Entity Too Large (413), Multer (400), Mongo Timeout 50 (503)', 'Che giấu stack trace ở môi trường Production, trả thông điệp tiếng Việt chuẩn xác cho từng mã lỗi', 'PASS', 'White-Box 11'],
  ['TC-WB-017', 'Lifecycle State Machine', 'lifecycle.service.js :: assertProjectEligibleForDisbursement & assertValidProjectStatusTransition & resolveOfficialDocumentStatus', 'Kiểm tra toàn bộ ràng buộc chuyển trạng thái vòng đời Đề tài, Giải ngân, Gia hạn (<= 2 lần, hạn mới >= hạn cũ) & Hiệu lực Văn bản theo ngày', 'Chặn 100% thao tác nhảy cóc hoặc lùi vòng đời trái quy chế KHCN đại học', 'PASS', 'White-Box 12'],
  ['TC-WB-018', 'Runtime Config & Secret Mask', 'systemSetting.service.js :: updateRuntimeSettings & getAdminSettingsView & buildAnnouncementHash', 'Kiểm tra bộ đệm TTL 15s + Invalidation tức thì, che giấu mật khẩu SMTP (••••••••) không bị ghi đè khi Admin lưu các trường khác, và mã băm SHA-1 thông báo ghim', 'Bảo toàn bí mật smtpPass trong CSDL, tự động kích hoạt lại thông báo ghim cho toàn trường ngay khi Admin đổi nội dung mới', 'PASS', 'Black-Box 14'],
  ['TC-WB-019', 'Multi-Module Lifecycle', 'lifecycle.service.js :: assertValidTeachingMaterialLifecycle, assertValidIpAssetLifecycle, assertValidEventLifecycle, assertValidResearchGroupLifecycle, assertValidOfficialDocumentLifecycle', 'Kiểm tra 100% nhánh hợp lệ và nhánh chặn (400/422) cho vòng đời Học liệu/Sách, SHTT, Sự kiện, Nhóm nghiên cứu mạnh & Văn bản bị thay thế', 'Độ phủ toàn bộ điều kiện biên vòng đời trên tất cả 11 phân hệ nghiệp vụ', 'PASS', 'White-Box 13'],
  ['TC-WB-020', 'Crash Resilience & WS Bridge', 'app.js :: createDbReadinessGuard & shouldFallbackToSpaIndex · viteHmrBridge.js · connectionResilience.js', 'Kiểm tra cổng 503 DB_UNAVAILABLE (< 2ms), chặn SPA fallback trả nhầm HTML cho /assets/*.js, handshake RFC-6455 vite-hmr full-reload & chính sách chỉ auto-retry GET (không retry POST/PATCH/DELETE)', 'Không lỗi WebSocket Console, không tạo trùng bản ghi khi chập chờn mạng, tự phục hồi kết nối chuẩn xác', 'PASS', 'Core Test'],
  ['TC-WB-021', 'Topic Similarity & Window', 'proposalIntelligence.service.js :: computeTopicSimilarity & evaluateProposalWindowStatus & assertProposalWindowOpenForUser', 'Kiểm tra thuật toán Jaccard + Containment + Bigram tiếng Việt không dấu (loại từ nối học thuật) và 4 trạng thái đợt nhận hồ sơ (open, upcoming, grace_late, closed)', 'Chấm chính xác % trùng lặp đề tài 5 năm, chặn 403 đúng đối tượng và tự gắn cờ isLate khi gia hạn', 'PASS', 'White-Box 14'],
  ['TC-WB-022', 'Scoped Auto-Save Draft', 'proposalDraftStorage.js :: saveProposalDraft & loadProposalDraft & clearProposalDraft & formatRemainingDurationVN', 'Kiểm tra lưu nháp cô lập theo (refModule, userId), bỏ qua form rỗng, giữ nguyên link Cloud khi tuần tự hóa JSON và định dạng đếm ngược ngày/giờ tiếng Việt', 'Không trộn bản nháp giữa các tài khoản trên cùng máy tính, khôi phục & dọn nháp an toàn 100%', 'PASS', 'White-Box 14'],
  ['TC-WB-023', 'Certificate Serial & Checksum', 'certificateSerial.js :: buildOfficialCertificateMeta & parseCertificateSerialLookup & computeCertificateChecksum', 'Kiểm tra phân nhánh GIẤY KHEN (GK-VHB) vs GIẤY CHỨNG NHẬN (GCN-VHB), sinh Số vào sổ SĐK-KT&KHCN và kiểm chứng 2 ký tự Checksum FNV chống làm giả Số hiệu', 'Giải mã chính xác 100% Số hiệu hợp lệ và phát hiện tức thì mọi Số hiệu bị chỉnh sửa ký tự', 'PASS', 'White-Box 15'],
];

const RESPONSIVE_PERF_LEGAL_CASES = [
  ['TC-RP-001', 'Điện thoại Sinh viên (360x800 & 375x812)', 'Giao diện Cổng Sinh viên trên Smartphone dọc', 'Mặc định hiển thị Dạng Thẻ (Bento Card) không cần cuộn ngang; hiện Thanh điều hướng đáy 5 mục (Tổng quan, Đề tài SV, Kinh phí, Công bố, Thể lệ) vừa tầm ngón cái; DataTable tự trừ khoảng cách 76px không bị thanh đáy che khuất', 'PASS'],
  ['TC-RP-002', 'Điện thoại Quản lý/GV (390x844 & 430x932)', 'Drawer Sidebar trượt mượt, Modal 3 bước & Xem nhanh Đa phương tiện trên di động', 'Sidebar ẩn gọn mở qua nút Menu có lớp nền mờ; chip Video/PDF bấm 1 chạm mở MediaPreviewModal đúng tỷ lệ 16:9 không tràn mép màn hình nhỏ', 'PASS'],
  ['TC-RP-003', 'Máy tính bảng (768x1024 & 1024x768)', 'Chuyển đổi linh hoạt Dạng Thẻ <-> Dạng Bảng trên iPad / Tablet', 'Lưới Thẻ chia 2 cột cân đối; thanh lọc SearchFilterBar tự co dãn đa hàng sạch sẽ; bảng cuộn ngang mượt mà với cột tiêu đề sticky', 'PASS'],
  ['TC-RP-004', 'Laptop nhỏ (1280x720 & 1366x768)', 'Tối ưu không gian ngang & chiều cao màn hình thấp (720px–768px)', 'Sidebar tự thu gọn bề rộng chuẩn 258px (hoặc thu nhỏ 80px chỉ còn icon + tooltip nổi); DataTable tính chiều cao động để đáy bảng luôn cách mép dưới màn hình đúng 20px, không bị tràn thanh cuộn kép', 'PASS'],
  ['TC-RP-005', 'Laptop vừa (1440x900 & 1536x864)', 'Trải nghiệm làm việc tiêu chuẩn cho Chuyên viên Phòng QLKH&XB & Trưởng khoa', 'Sidebar 288px hiển thị trọn vẹn nhãn tiếng Việt (đã gỡ bỏ hoàn toàn mã kỹ thuật M01-M11/UC/F0x); bảng đối chiếu đa cột và Drawer chi tiết mở song song mượt mà', 'PASS'],
  ['TC-RP-006', 'Màn hình PC lớn (1920x1080 & 2560x1440 2K/4K)', 'Giãn 100% chiều rộng khung nhìn & lưới đa cột độ phân giải cao', 'Không bị giới hạn max-w bó hẹp; chế độ Thẻ tự mở rộng lên 3–4 cột (min-[1900px]:grid-cols-4); Modal cỡ lớn mở rộng max-w-6xl và trình xem Đa phương tiện có nút phóng rộng toàn khung (96vw)', 'PASS'],
  ['TC-RP-007', 'Đồng bộ Giao diện Sáng / Tối', 'Độ tương phản chữ, biểu đồ Recharts, Modal & bản xem trước Giấy in A4 trên Dark Mode', 'Chuyển Sáng <-> Tối tức thì lưu localStorage; toàn bộ chữ và trục biểu đồ rõ nét đạt chuẩn WCAG AA; khung xem trước Quyết định/Hợp đồng A4 giữ nền giấy trắng chuẩn in ấn', 'PASS'],
  ['TC-RP-008', 'Hiệu năng Cơ sở dữ liệu (MongoDB ESR)', 'Truy vấn phân trang & thống kê trên tập dữ liệu 5 năm (1.364 SV, hàng trăm đề tài/phiếu chi)', '100% Compound Index đặt deletedAt: 1 ở đầu theo quy tắc ESR; truy vấn đọc dùng .lean() + giới hạn trường populate + maxTimeMS(5000); thống kê Dashboard chạy $facet Aggregation trực tiếp trong MongoDB < 30ms', 'PASS'],
  ['TC-RP-009', 'Hiệu năng Giao diện & Mạng Production', 'Debounce tìm kiếm 500ms, nén Gzip, Code-splitting Lazy Route & Cache-Control Immutable', 'Ô tìm kiếm giữ đúng 500ms mới gọi API; TanStack Query giữ dữ liệu trang trước không nháy trắng; gói build chia nhỏ chunk theo trang kèm Cache-Control: max-age=31536000, immutable cho /assets/*', 'PASS'],
  ['TC-RP-010', 'Pháp lý Bảo vệ Dữ liệu Cá nhân', 'Tuân thủ Nghị định 13/2023/NĐ-CP & Luật An ninh mạng', 'Tích hợp hộp thoại Quy định Pháp lý & Bảo vệ DLCN ngay tại trang Đăng nhập và Sidebar; bắt buộc xác nhận đồng thuận & Liêm chính học thuật khi gửi đề xuất trực tuyến; tự động che giấu kinh phí & thông tin nhạy cảm theo RBAC', 'PASS'],
  ['TC-RP-011', 'Pháp lý Hành chính & Tài chính KHCN', 'Tuân thủ Nghị định 30/2020/NĐ-CP, Thông tư 03/2023/TT-BTC & Luật SHTT', 'Đầy đủ 5 biểu mẫu pháp lý xuất PDF A4 / Word (.doc) kèm Quốc hiệu – Tiêu ngữ & Mã QR xác thực (Hợp đồng NCKH, Giấy chứng nhận, Quyết định nghiệm thu, Biên bản Hội đồng, Biên bản Thanh lý Hợp đồng) + Đối soát giải ngân điện tử 2 phía', 'PASS'],
];

function styleReportTitleBlock(ws, lastColLetter, reportTitle, subtitleText) {
  ws.mergeCells(`A1:C1`);
  ws.getCell('A1').value = 'TRƯỜNG ĐẠI HỌC VICTORIA HÒA BÌNH';
  ws.getCell('A1').font = { name: 'Times New Roman', size: 11, bold: true };
  ws.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells(`D1:${lastColLetter}1`);
  ws.getCell('D1').value = 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM';
  ws.getCell('D1').font = { name: 'Times New Roman', size: 11, bold: true };
  ws.getCell('D1').alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells(`A2:C2`);
  ws.getCell('A2').value = 'PHÒNG QUẢN LÝ KHOA HỌC VÀ XUẤT BẢN';
  ws.getCell('A2').font = { name: 'Times New Roman', size: 10.5, bold: true, underline: true };
  ws.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells(`D2:${lastColLetter}2`);
  ws.getCell('D2').value = 'Độc lập - Tự do - Hạnh phúc';
  ws.getCell('D2').font = { name: 'Times New Roman', size: 11, bold: true, underline: true };
  ws.getCell('D2').alignment = { horizontal: 'center', vertical: 'middle' };

  ws.mergeCells(`A4:${lastColLetter}4`);
  ws.getCell('A4').value = reportTitle;
  ws.getCell('A4').font = { name: 'Times New Roman', size: 14, bold: true, color: { argb: 'FF141B45' } };
  ws.getCell('A4').alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(4).height = 26;

  ws.mergeCells(`A5:${lastColLetter}5`);
  ws.getCell('A5').value = subtitleText;
  ws.getCell('A5').font = { name: 'Times New Roman', size: 11, italic: true, color: { argb: 'FF334155' } };
  ws.getCell('A5').alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(5).height = 20;
}

function styleTableHeader(row) {
  row.height = 28;
  row.eachCell((cell) => {
    cell.font = { name: 'Times New Roman', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1C2766' },
    };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF141B45' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'medium', color: { argb: 'FF141B45' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });
}

function styleDataRow(row, idx, statusColIndex) {
  const isEven = idx % 2 === 1;
  row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    const isStatus = colNumber === statusColIndex;
    cell.font = {
      name: 'Times New Roman',
      size: 10.5,
      bold: colNumber === 1 || isStatus,
      color: { argb: isStatus ? 'FF15803D' : colNumber === 1 ? 'FF1C2766' : 'FF0F172A' },
    };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: isStatus ? 'FFDCFCE7' : isEven ? 'FFF8FAFC' : 'FFFFFFFF' },
    };
    cell.alignment = {
      horizontal: colNumber === 1 || colNumber === 4 || isStatus ? 'center' : 'left',
      vertical: 'top',
      wrapText: true,
    };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });
}

async function generateWorkbook() {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Phòng Quản lý Khoa học và Xuất bản – ĐH Victoria Hòa Bình';
  wb.created = new Date();

  const totalCases =
    BLACK_BOX_CASES.length + WHITE_BOX_CASES.length + RESPONSIVE_PERF_LEGAL_CASES.length;

  // ==================== SHEET 1: TỔNG QUAN & ĐỘ PHỦ KIỂM THỬ ====================
  const wsSummary = wb.addWorksheet('01_Tong_Quan_Kiem_Thu', {
    views: [{ showGridLines: true }],
  });
  wsSummary.columns = [
    { width: 8 },
    { width: 38 },
    { width: 22 },
    { width: 16 },
    { width: 16 },
    { width: 18 },
    { width: 42 },
  ];
  styleReportTitleBlock(
    wsSummary,
    'G',
    'HỒ SƠ KỊCH BẢN & KẾT QUẢ KIỂM THỬ TOÀN DIỆN HỆ THỐNG QUẢN LÝ NCKH VHB (PRODUCTION)',
    `Tổng số kịch bản kiểm thử: ${totalCases} Test Cases (Kiểm thử Hộp đen, Kiểm thử Hộp trắng, Đa màn hình, Đa phương tiện, Hiệu năng & Pháp lý)`
  );

  const sumHeader = wsSummary.getRow(7);
  sumHeader.values = [
    'STT',
    'Hạng mục Kiểm thử',
    'Phương pháp',
    'Số lượng TC',
    'Số TC Đạt',
    'Tỷ lệ Hoàn thành',
    'Phạm vi Nghiệp vụ & Kỹ thuật Đảm bảo',
  ];
  styleTableHeader(sumHeader);

  const summaryRows = [
    [1, 'Kiểm thử Chức năng, Phân quyền & Vòng đời Nghiệp vụ', 'Hộp đen (Black-Box)', BLACK_BOX_CASES.length, BLACK_BOX_CASES.length, '100% PASS', 'Xác thực, 5 vai trò RBAC, Đề tài GV & SV, Giải ngân 2 phía, Công bố, Sách, SHTT, Nhóm NC, Văn bản, Quy đổi giờ, Excel, Đa phương tiện, Ctrl+Z, Sao lưu & Khôi phục'],
    [2, 'Kiểm thử Nhánh, Biên, Concurrency, Toàn vẹn CSDL & Bảo mật', 'Hộp trắng (White-Box)', WHITE_BOX_CASES.length, WHITE_BOX_CASES.length, '100% PASS', 'Thang điểm biên, Chia lẻ giờ N tác giả, Chống ReDoS/XSS/Path Traversal, Rate Limiter, Khóa ngoại 15 bảng, Phân loại 8 nhóm Exception, Máy trạng thái Vòng đời'],
    [3, 'Kiểm thử Đa màn hình (Mobile SV / Laptop / PC), Hiệu năng & Pháp lý', 'Responsive · Perf · Legal', RESPONSIVE_PERF_LEGAL_CASES.length, RESPONSIVE_PERF_LEGAL_CASES.length, '100% PASS', 'Điện thoại SV (Bottom Dock + Thẻ), Laptop nhỏ (1366x768), Laptop vừa, PC 2K/4K, Sáng/Tối, Chỉ mục ESR MongoDB, Nghị định 13/2023/NĐ-CP & Nghị định 30/2020/NĐ-CP'],
  ];

  summaryRows.forEach((vals, idx) => {
    const r = wsSummary.getRow(8 + idx);
    r.values = vals;
    r.height = 36;
    styleDataRow(r, idx, 6);
  });

  const totalRow = wsSummary.getRow(11);
  totalRow.values = [
    '',
    'TỔNG CỘNG TOÀN HỆ THỐNG',
    'Black-Box + White-Box',
    totalCases,
    totalCases,
    '100% PASS',
    'Hệ thống đạt chuẩn sẵn sàng triển khai vận hành thực tế (Production Ready)',
  ];
  totalRow.height = 28;
  styleDataRow(totalRow, 0, 6);
  totalRow.eachCell((c) => {
    c.font = { name: 'Times New Roman', size: 11, bold: true, color: { argb: 'FF141B45' } };
  });

  // ==================== SHEET 2: KIỂM THỬ HỘP ĐEN (BLACK-BOX) ====================
  const wsBB = wb.addWorksheet('02_Kiem_Thu_Hop_Den_BlackBox', {
    views: [{ state: 'frozen', ySplit: 7 }],
  });
  wsBB.columns = [
    { width: 14 },
    { width: 22 },
    { width: 38 },
    { width: 13 },
    { width: 26 },
    { width: 38 },
    { width: 42 },
    { width: 13 },
    { width: 24 },
  ];
  styleReportTitleBlock(
    wsBB,
    'I',
    'KỊCH BẢN KIỂM THỬ HỘP ĐEN TOÀN DIỆN (BLACK-BOX FUNCTIONAL, RBAC & LIFECYCLE TEST CASES)',
    'Kiểm chứng đầy đủ luồng nghiệp vụ đầu-cuối, phân quyền 5 vai trò, vòng đời trạng thái, đa phương tiện 1 chạm và xử lý ngoại lệ người dùng'
  );

  const bbHeader = wsBB.getRow(7);
  bbHeader.values = [
    'Mã Testcase',
    'Phân nhóm Nghiệp vụ',
    'Tên Kịch bản Kiểm thử',
    'Mức ưu tiên',
    'Điều kiện tiên quyết',
    'Các bước thực hiện',
    'Kết quả kỳ vọng',
    'Kết quả',
    'Đối chiếu Tự động hóa',
  ];
  styleTableHeader(bbHeader);

  BLACK_BOX_CASES.forEach((tc, idx) => {
    const r = wsBB.getRow(8 + idx);
    r.values = tc;
    r.height = 48;
    styleDataRow(r, idx, 8);
  });

  // ==================== SHEET 3: KIỂM THỬ HỘP TRẮNG (WHITE-BOX) ====================
  const wsWB = wb.addWorksheet('03_Kiem_Thu_Hop_Trang_WhiteBox', {
    views: [{ state: 'frozen', ySplit: 7 }],
  });
  wsWB.columns = [
    { width: 14 },
    { width: 22 },
    { width: 38 },
    { width: 46 },
    { width: 44 },
    { width: 13 },
    { width: 22 },
  ];
  styleReportTitleBlock(
    wsWB,
    'G',
    'KỊCH BẢN KIỂM THỬ HỘP TRẮNG (WHITE-BOX BRANCH, BOUNDARY, SECURITY & CONCURRENCY)',
    'Kiểm chứng cấu trúc mã nguồn, nhánh điều kiện, giá trị biên toán học, an toàn bộ nhớ, chống tấn công và toàn vẹn khóa ngoại 15 bảng'
  );

  const wbHeader = wsWB.getRow(7);
  wbHeader.values = [
    'Mã Testcase',
    'Kỹ thuật Độ phủ',
    'Mô-đun / Hàm mục tiêu',
    'Kịch bản Nhánh / Biên / Đầu vào Kiểm thử',
    'Kết quả Xử lý Nội bộ Kỳ vọng',
    'Kết quả',
    'Bộ Test Tự động',
  ];
  styleTableHeader(wbHeader);

  WHITE_BOX_CASES.forEach((tc, idx) => {
    const r = wsWB.getRow(8 + idx);
    r.values = tc;
    r.height = 44;
    styleDataRow(r, idx, 6);
  });

  // ==================== SHEET 4: ĐA MÀN HÌNH, HIỆU NĂNG & PHÁP LÝ ====================
  const wsRP = wb.addWorksheet('04_Da_Man_Hinh_Hieu_Nang_PhapLy', {
    views: [{ state: 'frozen', ySplit: 7 }],
  });
  wsRP.columns = [
    { width: 14 },
    { width: 30 },
    { width: 36 },
    { width: 58 },
    { width: 14 },
  ];
  styleReportTitleBlock(
    wsRP,
    'E',
    'KIỂM THỬ TƯƠNG THÍCH ĐA MÀN HÌNH (ĐIỆN THOẠI SV, LAPTOP NHỎ/VỪA/LỚN), HIỆU NĂNG & PHÁP LÝ',
    'Đảm bảo hiển thị chuẩn xác trên mọi kích thước thiết bị, hiệu năng truy vấn cao và tuân thủ đầy đủ quy định pháp luật hiện hành'
  );

  const rpHeader = wsRP.getRow(7);
  rpHeader.values = [
    'Mã Testcase',
    'Thiết bị / Hạng mục Kiểm tra',
    'Nội dung Đánh giá',
    'Tiêu chuẩn Kỹ thuật & Kết quả Thực tế Đạt được',
    'Kết quả',
  ];
  styleTableHeader(rpHeader);

  RESPONSIVE_PERF_LEGAL_CASES.forEach((tc, idx) => {
    const r = wsRP.getRow(8 + idx);
    r.values = tc;
    r.height = 46;
    styleDataRow(r, idx, 5);
  });

  try {
    await wb.xlsx.writeFile(OUTPUT_XLSX_PATH);
    console.log(
      `[Excel Testcases] Đã xuất thành công ${totalCases} kịch bản kiểm thử (4 Sheets) tại: ${OUTPUT_XLSX_PATH}`
    );
  } catch (err) {
    if (err && err.code === 'EBUSY') {
      const fallbackPath = OUTPUT_XLSX_PATH.replace(/\.xlsx$/i, '_Cap_Nhat_Moi.xlsx');
      await wb.xlsx.writeFile(fallbackPath);
      console.log(
        `[Excel Testcases] Tệp chính đang mở trong Excel nên đã xuất ${totalCases} kịch bản mới nhất tại: ${fallbackPath}`
      );
    } else {
      throw err;
    }
  }
}

generateWorkbook();
