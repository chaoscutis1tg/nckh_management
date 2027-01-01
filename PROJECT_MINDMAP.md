# Bản đồ Tư duy Kiến trúc (Project Mindmap) – Hệ thống VHB IRIS (`vhbiris.io.vn`)

> **Dành cho AI Agent**: Đọc tệp này đầu tiên để nắm toàn bộ cấu trúc dự án **VHB IRIS** (*Integrated Research & Innovation System* – Tên miền chính thức: `https://vhbiris.io.vn`) trong **1 lần đọc**, đi thẳng tới tệp cần sửa mà không cần quét thư mục hay đọc lặp lại các module khác.

---

## 1. Sơ đồ Kiến trúc Tổng thể (System Mindmap)

```mermaid
flowchart LR
  subgraph FE["Frontend (React 19 · Vite 6 · Tailwind v4 · Unified Port 3005)"]
    SHELL["src/layouts/MainLayout.jsx\n(Fixed Collapsible Sidebar 100dvh\n+ Ctrl+Z Undo & Ctrl+K Header + Profile Menu)"]
    UIKIT["Shared UI & Domain Kit\nsrc/components/index.js\n(DataTable FullScreen · Pagination\nSearchFilterBar 500ms · MediaPreviewModal)"]
    STATE["State & Query Layer\nZustand (auth, ui, toast)\nTanStack Query v5 (keepPreviousData)"]
    PAGES["13 Feature Workspaces\nsrc/features/*/pages/*Page.jsx"]
    SHELL --> PAGES
    UIKIT --> PAGES
    STATE --> PAGES
  end

  subgraph BE["Backend + Frontend Host (Node.js ESM · Express 4 · Mongoose 9 · Port 3005)"]
    GW["API Router (/api)\nsrc/routes/index.js"]
    MW["Middlewares\nauth (JWT HttpOnly) · RBAC\nvalidate (Zod) · upload (<=25MB)"]
    BASE["Shared Core\nBaseRepository.paginate (.lean, maxTimeMS)\nsubSchemas (Snapshot, Council, SoftDelete ESR)\nexcel.service · codeGenerator · grading"]
    MODS["11 Domain Modules\nsrc/modules/*/*.routes.js"]
    GW --> MW --> MODS --> BASE
  end

  subgraph DB["MongoDB (nckh_vhb)"]
    COLL["16 Collections\nESR Compound Indexes ({deletedAt:1, ...})\n$facet Native Aggregations"]
  end

  PAGES <-->|"Axios /api (Cookie JWT)"| GW
  BASE <-->|"Pool (max 20)"| COLL
```

---

## 2. Bảng Định tuyến Nhanh 11 Phân hệ (Zero-Search File Lookup)

| Mã | Phân hệ & Biểu mẫu | Route Frontend | Tệp Trang Frontend (`frontend/src/features/...`) | Tệp API Backend (`backend/src/modules/...`) | Model & Collection | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **DASH** | Tổng quan, Đối sánh 5 Năm, Cảnh báo Định mức & Nhắc hạn Email SMTP (UC14) | `/` | `dashboard/pages/DashboardPage.jsx` | `system/system.routes.js`, `system/email.service.js` (`/dashboard/summary`, `/dashboard/analytics`, `/notifications/*`) | Tổng hợp `$facet` đa bảng | Hoàn thành |
| **M01** | Không gian Điều hành & Quản trị Hệ thống (Sidebar Admin Console riêng biệt): Giám sát Sức khỏe (`Health Monitor`), Cấu hình Động (DB), **Trung tâm Email & 13 Mẫu thư VHB IRIS kèm Thanh trượt Bật/Tắt True/False**, Auth tức thì (`sessionVersion`), Cấp tài khoản hàng loạt, Hoàn tác `Ctrl+Z`, Khôi phục Backup & Cronjob 00:00 (UC01–03, UC15) | `/dang-nhap`, `/he-thong?tab=health\|settings\|emails\|users\|audits\|storage` | `auth/pages/LoginPage.jsx`, `system/pages/SystemPage.jsx`, `system/components/SystemSettingsAndHealthPanels.jsx`, `system/components/EmailTemplateStudioPanel.jsx` | `system/auth.routes.js`, `system/users.routes.js` (`/system/settings`, `/system/email-templates/*`, `/system/health-monitor`), `system/emailTemplates.service.js`, `system/emailWorkflowNotifications.js`, `system/systemSetting.service.js`, `system/undo.routes.js`, `system/storage.service.js`, `system/backup.cron.js` | `systemSetting.model.js` (`systemsettings`), `user.model.js` (`users`), `auditLog.model.js` (`auditlogs`) | Hoàn thành |
| **M02** | Đơn vị & Danh mục chuẩn | `/danh-muc` | `catalogs/pages/CatalogsPage.jsx` | `catalogs/catalogs.routes.js` | `unit.model.js` (`units`), `catalog.model.js` (`catalogs`) | Hoàn thành |
| **M03** | Hồ sơ Nhân sự, Chuyên gia & Hỗ trợ Cấp/Đặt lại Mật khẩu SV/GV (**F07**) | `/ho-so-nhan-su` | `people/pages/PeoplePage.jsx`, `people/components/PersonPasswordResetModal.jsx` | `people/people.routes.js` (`/:id/account-status`, `/:id/reset-account-password`) | `person.model.js` (`people`: `lecturer`, `expert`, `student`) | Hoàn thành |
| **M04** | Đề tài NCKH Giảng viên + Hợp đồng/Thuyết minh/Đối ứng/Gia hạn + Duyệt chi 2 phía (**F01**, UC11) | `/de-tai` | `projects/pages/ProjectsPage.jsx`, `projects/components/DisbursementWorkspace.jsx` | `projects/projects.routes.js`, `disbursements/disbursements.routes.js` | `project.model.js` (`projects`), `disbursement.model.js` (`disbursements`) | Hoàn thành |
| **M05** | Đề tài NCKH Sinh viên + Khởi nghiệp SV + Duyệt chi 2 phía (**F02**, UC11) | `/nckh-sinh-vien` | `student-projects/pages/StudentProjectsPage.jsx` | `student-projects/studentProjects.routes.js`, `disbursements/disbursements.routes.js` | `studentProject.model.js` (`studentprojects`), `disbursements` | Hoàn thành |
| **M06** | Công bố Khoa học (**F03**) | `/cong-bo` | `publications/pages/PublicationsPage.jsx` | `publications/publications.routes.js` | `publication.model.js` (`publications` discriminator: `journal`, `proceeding`) | Hoàn thành |
| **M07** | Tài liệu Giảng dạy & Sách (**F04**) | `/tai-lieu-giang-day` | `teaching-materials/pages/TeachingMaterialsPage.jsx` | `teaching-materials/teachingMaterials.routes.js` | `teachingMaterial.model.js` (`teachingmaterials`) | Hoàn thành |
| **M08** | SHTT (**F05**) & Triển lãm (**F06**) | `/shtt-trien-lam` | `ip-events/pages/IpEventsPage.jsx` | `ip-events/ipEvents.routes.js` | `ipAsset.model.js` (`ipassets`), `event.model.js` (`events`) | Hoàn thành |
| **M09** | Nhóm Nghiên cứu (**F08**) | `/nhom-nghien-cuu` | `research-groups/pages/ResearchGroupsPage.jsx` | `research-groups/researchGroups.routes.js` | `researchGroup.model.js` (`researchgroups`) | Hoàn thành |
| **M10** | Văn bản Quản lý 4 cấp (**F09**) | `/van-ban` | `documents/pages/DocumentsPage.jsx` | `documents/documents.routes.js` | `document.model.js` (`officialdocuments`) | Hoàn thành |
| **M11** | Quy đổi Điểm/Giờ & Báo cáo Excel (UC12–14) | `/quy-doi-bao-cao` | `conversions/pages/ConversionsPage.jsx` | `conversions/conversions.routes.js`, `conversion.engine.js` | `conversionRule.model.js` (`conversionrules`), `conversionResult.model.js` (`conversionresults`) | Hoàn thành |
| **UC08** | Tệp Minh chứng & Đa phương tiện (`<=25MB`) | *(Nhúng trong Drawer M03–M10)* | `components/shared/EvidenceManager.jsx` | `attachments/attachment.routes.js` | `attachment.model.js` (`attachments`) | Hoàn thành |
| **VERIFY** | Cổng Tra cứu Giấy khen / Giấy chứng nhận Khung Vàng Kim & Xác thực Mã QR Công khai (`Số hiệu GK-VHB/...` có Checksum chống giả mạo + `Số vào sổ SĐK`) | `/xac-thuc`, `/xac-thuc/:code` | `verification/pages/PublicVerifyPage.jsx`, `components/shared/OfficialMeritCertificateView.jsx` | `system/verification.service.js`, `shared/utils/certificateSerial.js` (`/public-verify/:code`) | Tra cứu liên bảng (`projects`, `studentprojects`, `publications`, `teachingmaterials`, `ipassets`, `officialdocuments`) | Hoàn thành |
| **KIT** | Thư viện UI & Trình diễn Media | `/ui-kit` | `ui-kit/pages/UiKitShowcasePage.jsx` | — | — | Hoàn thành |

---

## 3. Danh mục Shared Components & Hooks (`frontend/src/`)

Luôn import từ barrel `frontend/src/components/index.js`:

- **Bố cục & Dữ liệu chuẩn bắt buộc**:
  - `ErrorBoundary` (`src/components/shared/ErrorBoundary.jsx`): Bảo vệ chống trắng màn hình mức toàn ứng dụng và hướng dẫn tải lại gói giao diện khi nâng cấp phiên bản Production mới.
  - `DataTable` + `ViewModeToggle` + `useListViewMode` (`src/hooks/useListViewMode.js`): Hỗ trợ **2 chế độ hiển thị danh sách song song (`Dạng Thẻ Card` ↔ `Dạng Bảng Table`)** trên toàn bộ 11 phân hệ — tự động mặc định **`Dạng Thẻ (Card)` trên Điện thoại (`< 768px`)** (không cần cuộn ngang, đọc trọn tiêu đề & nút bấm) và **`Dạng Bảng (Table)` trên Laptop/PC (`>= 768px`)**, đồng thời cho phép người dùng bấm chuyển đổi tức thì và lưu riêng lựa chọn theo loại thiết bị. Mặc định `fillScreen={true}` & `bottomGap={20}` (đáy khung cách đáy màn hình đúng `20px`), luôn gắn `Pagination` ở đáy.
  - `Pagination`: Chọn `10 | 20 | 50 | 100` dòng/trang, nhảy số trang `1 … N`, nút Đầu/Trước/Sau/Cuối, chế độ `compact` cho danh sách con.
  - `SearchFilterBar`: Ô tìm kiếm kèm huy hiệu giữ `500ms` khi đang gõ + nút xóa nhanh + bộ lọc `Select`.
  - `useDebounce(value, 500)` (`src/hooks/useDebounce.js`): Hook trì hoãn mặc định **500ms** cho toàn bộ tìm kiếm & autocomplete.
  - `useUrlState(paramKey, defaultValue)` (`src/hooks/useUrlState.js`): Đồng bộ bộ lọc, tab và số trang lên thanh URL (`?page=2&unit=...`).
  - `ScientificCvModal` (`src/features/people/components/ScientificCvModal.jsx`): Xuất Phiếu Lý lịch Khoa học & Xác nhận Giờ NCKH cá nhân ra **PDF (In khổ A4)** hoặc **Word (`.doc`)** tại `M03`.
- **Nghiệp vụ dùng chung**:
  - `CurrencyInput`: Ô nhập tiền tệ chuẩn Việt Nam (`100.000` + nhãn `VNĐ`), tự tách dấu chấm hàng nghìn khi gõ, chống lỗi số `0` đứng đầu và gợi ý nhanh mệnh giá (`100.000 VNĐ`, `1.000.000 VNĐ`...).
  - `Select`: Custom Popover Dropdown chuẩn Royal Indigo (Portal, tự bật ô lọc nhanh không dấu khi `>= 7` mục như Lĩnh vực nghiên cứu / Đơn vị).
  - `PersonSnapshotPicker`: Tìm chọn nhân sự (debounce `500ms` gọi `/api/people/autocomplete`) hoặc nhập tay ngoài trường, gắn vai trò (`chu_nhiem`, `chu_bien`, `tac_gia_chinh`...).
  - `CouncilEvaluationSection`: Quản lý hội đồng nghiệm thu (UC11), phiếu chấm điểm chi tiết từng thành viên (`Chủ tịch`, `Phản biện 1–2`, `Ủy viên`, `Thư ký`) tự động tính điểm trung bình, cảnh báo trùng thành viên đề tài, tự gợi ý xếp loại (thang riêng cho Đề tài M04/M05 và Giáo trình M07).
  - `ProposalWorkflowPanel` + `OnlineProposalModal` + `CertificateAndDecisionModal` (`src/components/shared/ProjectGovernanceModals.jsx`, `src/lib/proposalDraftStorage.js` & `src/lib/qrSvg.js`): Quy trình đăng ký đề xuất trực tuyến 3 cấp (`Giảng viên / Nhóm SV` → `Trưởng khoa sơ duyệt` → `Phòng QLKH&XB phê duyệt & cấp kinh phí`), tích hợp **Tự động lưu nháp thuyết minh vào trình duyệt (`Auto-Save Draft` theo tài khoản)**, **Cảnh báo sớm trùng lặp tên đề tài trong kho 5 năm (`500ms` debounce gọi `/api/proposals/check-similarity`)**, **Quản lý Đợt Mở / Đóng Cổng Đăng ký theo Thời hạn (kèm đồng hồ đếm ngược & gắn nhãn nộp bổ sung sau hạn)**, cơ chế tự khóa hồ sơ sau quyết toán 100%, và xuất **Giấy chứng nhận NCKH**, **Quyết định nghiệm thu**, **Biên bản HĐ**, **Hợp đồng NCKH**, **Biên bản Thanh lý** ra PDF A4 & Word (`.doc`) tích hợp **Mã QR Vector dẫn thẳng tới Cổng Xác thực Công khai `/xac-thuc/:code`**.
  - `FormEvidenceSection` + `EvidenceManager` + `FileUploadBox` + `MediaPreviewModal` (+ `lib/evidenceUpload.js`, `lib/cloudLinks.js`): Hỗ trợ song song **Tải tệp vật lý `<= 25 MB`** (`PDF, DOCX, XLSX, JPG, PNG, WEBP, MP4, WEBM, MP3`) VÀ **Dẫn link lưu trữ đám mây `0 KB` DB** (`Google Drive, Google Docs, OneDrive, SharePoint, Dropbox, iCloud, Box, Git, YouTube...`) trực tiếp ngay trong mọi Form Thêm/Sửa (`F01`–`F09`) lẫn Drawer chi tiết (`M03`–`M10`), xem trước trực tiếp Ảnh (Zoom/Xoay), Video `16:9`, Audio, PDF và Google Drive Preview.
  - `ExcelActionBar` + `ExcelImportModal` + `OfficialReportModal`: Tải tệp mẫu `.xlsx`, xem trước kiểm lỗi từng dòng (`preview`) trước khi ghi DB (`commit` – UC09/UC10), xuất Excel kèm Quốc hiệu – Tiêu ngữ và hộp thoại Báo cáo Hành chính chuẩn Nghị định 30/2020/NĐ-CP (Word `.doc` & In PDF A4 trình cấp trên).
- **Stores (`src/stores/`) & Hạ tầng (`src/lib/`)**:
  - `auth.store.js`: Phiên người dùng, `isAdmin()`, `isStaff()`, `isFacultyLeader()`, `isLecturer()`, `isStudent()`, `canWriteRecords()`, `canFilterByUnit()`, `canRunConversionDryRun()`, `canExportReports()`, `canViewConversions()`, `canViewBudget()`, `canViewExpertSecrets()`.
  - `LegalComplianceModal` (`src/components/shared/LegalComplianceModal.jsx`): Hộp thoại Quy định Pháp lý 4 phân mục (Bảo vệ Dữ liệu Cá nhân **Nghị định 13/2023/NĐ-CP**, Liêm chính Học thuật, Quyền SHTT & Thể thức hành chính **Nghị định 30/2020/NĐ-CP** + **Thông tư 03/2023/TT-BTC**), tích hợp cam kết khi gửi đề xuất và xuất **Hợp đồng NCKH / Biên bản Thanh lý Hợp đồng** kèm Mã QR.
  - `ResearchProjectHubBar` (`src/components/shared/ResearchProjectHubBar.jsx`) + `QuickMediaStrip` (`src/components/shared/QuickMediaStrip.jsx`): Hợp nhất gọn 01 mục **Đề tài Nghiên cứu Khoa học** trên Sidebar kèm thanh chuyển đổi thông minh `[Đề tài NCKH Giảng viên <-> Đề tài NCKH Sinh viên]` hiển thị số lượng trực tiếp (Sinh viên tự khóa vào cổng SV kèm **Thanh điều hướng đáy 5 mục trên Điện thoại**), tích hợp **Xem nhanh Đa phương tiện 1 chạm** (phát Video Demo 16:9 / YouTube, phóng to Ảnh, đọc PDF / Google Drive ngay trên dòng bảng, thẻ điện thoại và đầu Drawer chi tiết).
  - `config/permissions.js` & `config/navigation.js`: Ma trận phân hóa thanh điều hướng Sidebar sạch mã kỹ thuật & khóa `ProtectedRoute` riêng biệt cho 5 vai trò (`admin`: 10 mục Nghiệp vụ + **Sidebar Điều hành Hệ thống `ADMIN_CONSOLE_NAV_GROUPS` riêng biệt 7 mục**, `staff`: 10 mục, `faculty_leader`: 9 mục theo Khoa, `lecturer`: 8 mục cá nhân Giảng viên, `student`: 4 mục cổng NCKH Sinh viên).
  - `ui.store.js`: `sidebarOpen` (mobile drawer), `sidebarCollapsed` (thu gọn Sidebar desktop ổn định `296px <-> 80px`), `themeMode` (`light | dark` – đồng bộ 2 giao diện Sáng / Tối toàn hệ thống), lưu `localStorage`.
  - `layouts/components/NotificationCenter.jsx`, `UserProfileMenu.jsx`, `UserWorkspaceDialogs.jsx` & `QuickCommandModal.jsx`: Trung tâm Thông báo & Cảnh báo 3 lớp chống bỏ sót (Chuông Radar Ping + Dải Cảnh báo Khẩn cấp & Thông báo Ghim toàn trường dưới Header + Ngăn trượt Thông báo phân loại lưu trạng thái Đã đọc/Chưa đọc vào CSDL), Dropdown Profile đồng bộ 2 giao diện Sáng / Tối, Hồ sơ kiểu Discord (`max-w-4xl`), và hộp thoại **Tìm nhanh chức năng `Ctrl + K`**.
  - `layouts/components/ServerStatusBanner.jsx`, `stores/connection.store.js` & `lib/connectionResilience.js`: Hệ thống **Chịu lỗi Sập Máy chủ & Tự phục hồi Thời gian thực** — tự động thử lại ngầm 2 lần (`650ms` → `1400ms`) cho truy vấn `GET` khi máy chủ tự hồi sinh nhanh; giữ nguyên 100% phiên đăng nhập và nội dung đang nhập trên biểu mẫu/modal khi sập server hoặc đứt MongoDB (`503 DB_UNAVAILABLE`); hiển thị thanh cảnh báo trực tiếp kèm bộ dò nhịp tim `/api/health` mỗi `3 giây` và tự động đồng bộ lại toàn bộ bảng (`invalidateQueries`) ngay khi máy chủ sống dậy.
  - `undo.store.js` & `lib/httpClient.js`: Hệ thống **Hoàn tác & Quay lại thông minh (`Ctrl + Z` + Nút trên Header + Nút Hoàn tác ngay trên Toast)** — tự động bắt các thao tác Thêm / Sửa / Xóa mềm / Ngừng sử dụng trên toàn bộ phân hệ để gọi `POST /api/undo` khôi phục dữ liệu về trạng thái trước đó, hoặc tự động quay lại màn hình làm việc trước đó khi chưa có thao tác dữ liệu (tôn trọng `Ctrl + Z` gõ chữ mặc định khi đang đứng trong `input` / `textarea`).
  - `queryClient.js`: TanStack Query v5 bật `placeholderData: keepPreviousData`, `staleTime: 30s`, `gcTime: 10m`.

---

## 4. Hạ tầng Backend & Tối ưu Cơ sở dữ liệu (`backend/src/`)

- **Phân quyền RBAC 5 Vai trò & Phạm vi Khoa thực tế (`config/permissions.js`, `shared/middlewares/auth.middleware.js`, `shared/utils/scopeFilter.js`, `shared/utils/contributorFilter.js`)**:
  - JWT lưu trong `HttpOnly` cookie (`access_token`), kết hợp nén `compression.middleware.js` (Gzip) và `rateLimit.middleware.js`.
  - 5 vai trò hoạt động đúng thực tế đại học:
    - `admin` (Toàn quyền) & `staff` (Chuyên viên QLKH&XB – toàn trường).
    - `faculty_leader` (Trưởng khoa / Lãnh đạo Khoa): **Khóa cứng 100% trong Khoa/Viện của mình (`unitId`)** trên tất cả phân hệ (tuyệt đối không thấy Khoa khác và không lộ Chuyên gia ngoài trường), tích hợp **Bộ lọc Đối tượng (`Tất cả trong Khoa` / `Giảng viên` / `Sinh viên`)** xuyên suốt `M04` Đề tài (gộp cả `M04` GV + `M05` SV của Khoa), `M06` Công bố, `M08` SHTT & Triển lãm, `M09` Nhóm nghiên cứu, `Đơn duyệt chi & Giải ngân` và `M11` Quy đổi Điểm/Giờ (tách định mức Giảng viên với Sinh viên `student_exempt`).
    - `lecturer` & `student` (Giảng viên & Sinh viên): **Khóa cứng phạm vi đề tài/công trình trong đúng Khoa của mình (`unitId`)** trên `M04–M09` kèm bộ lọc `Phạm vi trong Khoa` (`Tất cả trong Khoa` ↔ `Đề tài/Hồ sơ tôi tham gia`), tự động **ẩn Kinh phí & ẩn nút Giải ngân/Tải minh chứng** trên hồ sơ của đồng nghiệp/nhóm khác trong Khoa nhưng giữ đầy đủ Kinh phí & Xác nhận 2 phía trên chính đề tài mình tham gia.
- **Thông tin Tài khoản Mặc định & Đăng nhập Đa Định danh (Username / Email / Mã GV / Mã SV)**:
  - Quản trị viên tự động khởi tạo khi CSDL chưa có Admin: `admin` (`dovankhoa091@gmail.com` / `123456`) · `subadmin` (`vankhoa020214@gmail.com` / `123456`).
  - Tài khoản mẫu các vai trò: `chuyenvien` (`qlkh@vhb.edu.vn` / `Vhb@12345`) · `truongkhoa` (`truongkhoa.cntt@vhb.edu.vn` / `Vhb@12345`) · `giangvien` (`GV-CNTT-2026-001` · `an.nv@vhb.edu.vn` / `Vhb@12345`) · `sinhvien` (`SV-CNTT-2026-001` · `khoa.dv@sv.vhb.edu.vn` / `Vhb@12345`).
- **Lớp Dữ liệu Nền (`shared/base/`)**:
  - `BaseRepository` (`base.repository.js`):
    - `buildScopedQuery({ filters, keyword, searchFields, includeDeleted, user })`: Dùng chung cho cả danh sách, chi tiết `findByIdOrFail` và xuất Excel (`/excel/export`) để đảm bảo phạm vi RBAC (`faculty_leader` theo Khoa, `lecturer`/`student` theo cá nhân).
    - `paginate({ page, limit, keyword, searchFields, filters, sort, select, populate, includeDeleted, user })`: Tự đặt `deletedAt: null` đứng đầu query khớp chỉ mục ESR, chuẩn hóa tìm kiếm không dấu chống ReDoS (`<=120` ký tự), giới hạn `.maxTimeMS(5000)`, trả `.lean()`.
    - `updateById(id, payload, { actorId, expectedUpdatedAt })`: Kiểm tra xung đột sửa đồng thời (UC06 → HTTP `409`).
    - `softDelete(id, actorId)` & `restore(id, actorId)`: Xóa mềm và khôi phục (UC07).
  - `subSchemas.js` & `shared/services/relationalIntegrity.service.js`:
    - `auditAndSoftDeletePlugin`: Gắn `createdBy`, `updatedBy`, `deletedAt`, `deletedBy` và chỉ mục kép mặc định `{ deletedAt: 1, createdAt: -1 }`.
    - `personSnapshotSchema`, `councilEvaluationSchema`, `detectCouncilMemberConflicts()`, `isProjectLockedAfterSettlement()`, `assertSettlementLockNotViolated()`.
    - `relationalIntegrity.service.js`: Bảo vệ toàn vẹn tham chiếu khóa ngoại 15 bảng — chặn xóa đề tài đã phát sinh giải ngân thực tế hoặc đã chốt giờ `M11`; xóa mềm & khôi phục dây chuyền (`cascade soft-delete / restore`) tệp minh chứng & đơn chi phí nháp; đồng bộ tự động Mã/Tên/Chủ nhiệm đề tài sang phiếu Giải ngân, Tên/Mã Đơn vị sang Sổ quy đổi, và khóa/mở đồng bộ Tài khoản `User M01` khi xóa/ngừng sử dụng/khôi phục Hồ sơ `Person M03`.
- **Tiện ích Dùng chung (`shared/utils/`)**:
  - `vietnamese.js` (`normalizeVietnamese`), `codeGenerator.js` (`suggestNextCodeForModel`), `grading.js` (`suggestEvaluationGrade`), `excel.service.js` (`buildExcelBuffer`, `renderOfficialReportWorksheet` chuẩn Quốc hiệu NĐ 30/2020/NĐ-CP, `parseAndValidateExcelBuffer`), `apiResponse.js` (`sendSuccess`, `ApiError`).
- **Tự phục hồi Máy chủ & Cầu nối WebSocket (`scripts/supervisor.js`, `shared/utils/viteHmrBridge.js`, `app.js`, `config/db.js`)**:
  - `npm start` chạy qua **Process Watchdog Supervisor** (`backend/scripts/supervisor.js`) tự động hồi sinh máy chủ trong `< 800ms` nếu gặp sự cố crash bất ngờ, phục vụ bản build nén Gzip từ `frontend/dist` (`0` WebSocket), kèm cầu nối RFC-6455 tự chuyển các tab Vite Dev cũ sang Production SPA và `createDbReadinessGuard` trả `503 DB_UNAVAILABLE` tức thì khi MongoDB tạm gián đoạn.
- **Thông tin Môi trường Phát triển**:
  - MongoDB: `mongodb://127.0.0.1:27017/nckh_vhb` (Seed dữ liệu mẫu: `npm run seed` tại `backend/`).
  - Tài khoản mẫu: Quản trị viên `admin` (`dovankhoa091@gmail.com` / `123456`) · Phó Quản trị `subadmin` (`vankhoa020214@gmail.com` / `123456`) · Chuyên viên `chuyenvien` / `Vhb@12345`.
