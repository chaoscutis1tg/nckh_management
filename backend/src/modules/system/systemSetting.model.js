import mongoose from 'mongoose';
import { env } from '../../config/env.js';

export const ANNOUNCEMENT_VARIANTS = ['info', 'warning', 'urgent'];

const systemSettingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'global',
    },
    // 1. Thông tin Hệ thống VHB IRIS, Đơn vị Chủ quản & Năm học điều hành
    systemName: {
      type: String,
      trim: true,
      default: env.systemName || 'VHB IRIS',
    },
    publicBaseUrl: {
      type: String,
      trim: true,
      default: `https://${env.publicDomain || 'vhbiris.io.vn'}`,
    },
    schoolName: {
      type: String,
      trim: true,
      default: 'Trường Đại học Victoria Hòa Bình',
    },
    departmentName: {
      type: String,
      trim: true,
      default: 'Phòng Quản lý Khoa học và Xuất bản',
    },
    contactEmail: {
      type: String,
      trim: true,
      default: 'qlkh@vhb.edu.vn',
    },
    contactPhone: {
      type: String,
      trim: true,
      default: '02183.858.888',
    },
    currentAcademicYear: {
      type: String,
      trim: true,
      default: '2026-2027',
    },

    // 2. Thông báo Ghim Toàn Trường & Chế độ Bảo trì Hệ thống
    announcementEnabled: {
      type: Boolean,
      default: true,
    },
    announcementTitle: {
      type: String,
      trim: true,
      default: 'Thông báo Đợt tiếp nhận Thuyết minh & Đối soát Giải ngân NCKH 2026–2027',
    },
    announcementMessage: {
      type: String,
      trim: true,
      default:
        'Phòng QLKH&XB đề nghị Chủ nhiệm đề tài Giảng viên, nhóm Sinh viên NCKH và Lãnh đạo các Khoa theo dõi sát Trung tâm Thông báo để phê duyệt thuyết minh, nộp báo cáo nghiệm thu đúng hạn và xác nhận kinh phí giải ngân 2 phía.',
    },
    announcementVariant: {
      type: String,
      enum: ANNOUNCEMENT_VARIANTS,
      default: 'info',
    },
    maintenanceMode: {
      type: Boolean,
      default: false,
    },
    maintenanceMessage: {
      type: String,
      trim: true,
      default:
        'Hệ thống đang tạm bảo trì nâng cấp định kỳ theo kế hoạch của Phòng QLKH&XB. Vui lòng quay lại sau ít phút.',
    },

    // 3. Bảo mật Đăng nhập & Chính sách Phiên
    showDemoAccountsOnLogin: {
      type: Boolean,
      default: env.nodeEnv !== 'production',
    },
    maxFailedLoginAttempts: {
      type: Number,
      min: 3,
      max: 15,
      default: 5,
    },
    lockoutDurationMinutes: {
      type: Number,
      min: 1,
      max: 120,
      default: 15,
    },
    sessionDurationHours: {
      type: Number,
      min: 1,
      max: 72,
      default: 8,
    },

    // 4. Ngưỡng Cảnh báo Nghiệp vụ, Lưu trữ & Sao lưu Tự động 00:00
    deadlineWarningDays: {
      type: Number,
      min: 3,
      max: 180,
      default: 30,
    },
    maxUploadMb: {
      type: Number,
      min: 1,
      max: 50,
      default: Number(env.maxUploadMb) || 25,
    },
    backupCronEnabled: {
      type: Boolean,
      default: env.backupCronEnabled,
    },
    backupMaxFiles: {
      type: Number,
      min: 1,
      max: 30,
      default: Number(env.backupMaxFiles) || 5,
    },

    // 4.5. Quản lý Đợt Mở / Đóng Cổng Đăng ký Đề tài Trực tuyến theo Thời hạn
    proposalWindowEnabled: {
      type: Boolean,
      default: true,
    },
    proposalWindowName: {
      type: String,
      trim: true,
      default: 'Đợt 1 – Tiếp nhận Đề xuất Đề tài NCKH Năm học 2026–2027',
    },
    proposalOpenAt: {
      type: Date,
      default: null,
    },
    proposalDeadlineAt: {
      type: Date,
      default: null,
    },
    proposalAllowLateSubmission: {
      type: Boolean,
      default: false,
    },
    proposalClosedNote: {
      type: String,
      trim: true,
      default:
        'Đợt tiếp nhận thuyết minh đề xuất trực tuyến hiện đã khép lại. Vui lòng liên hệ Phòng QLKH&XB nếu cần hỗ trợ ngoại lệ.',
    },

    // 5. Cấu hình Máy chủ Email Nhắc việc (SMTP động từ giao diện Admin)
    smtpHost: {
      type: String,
      trim: true,
      default: env.smtpHost || '',
    },
    smtpPort: {
      type: Number,
      min: 1,
      max: 65535,
      default: Number(env.smtpPort) || 587,
    },
    smtpSecure: {
      type: Boolean,
      default: Boolean(env.smtpSecure),
    },
    smtpUser: {
      type: String,
      trim: true,
      default: env.smtpUser || '',
    },
    smtpPass: {
      type: String,
      default: env.smtpPass || '',
    },
    smtpFrom: {
      type: String,
      trim: true,
      default:
        env.smtpFrom ||
        '"VHB IRIS – Phòng QLKH & Xuất bản" <qlkh@vhbiris.io.vn>',
    },

    // 6. Công tắc Thanh trượt Giới hạn Gửi Email Tự động & Tùy biến Chân thư VHB IRIS
    emailMasterEnabled: {
      type: Boolean,
      default: true,
    },
    emailSignatureTitle: {
      type: String,
      trim: true,
      default: 'Phòng Quản lý Khoa học và Xuất bản',
    },
    emailFooterNote: {
      type: String,
      trim: true,
      default:
        'Thư điện tử này được gửi tự động từ Hệ thống Quản lý KH&CN VHB IRIS. Nếu cần hỗ trợ nghiệp vụ, vui lòng liên hệ đầu mối Phòng QLKH&XB.',
    },
    emailTriggers: {
      password_reset_otp: { type: Boolean, default: true },
      account_provisioned: { type: Boolean, default: false },
      admin_password_reset: { type: Boolean, default: true },
      proposal_submitted: { type: Boolean, default: true },
      proposal_faculty_reviewed: { type: Boolean, default: true },
      proposal_office_approved: { type: Boolean, default: true },
      project_accepted_certificate: { type: Boolean, default: true },
      disbursement_review_result: { type: Boolean, default: false },
      disbursement_confirm_request: { type: Boolean, default: true },
      disbursement_discrepancy_alert: { type: Boolean, default: true },
      deadline_reminder: { type: Boolean, default: true },
      campus_announcement: { type: Boolean, default: true },
    },

    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export const SystemSetting = mongoose.model('SystemSetting', systemSettingSchema);
