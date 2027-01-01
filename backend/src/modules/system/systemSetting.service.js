import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { env } from '../../config/env.js';
import { DEFAULT_EMAIL_TRIGGERS } from './emailTemplates.service.js';
import { evaluateProposalWindowStatus } from './proposalIntelligence.service.js';
import { SystemSetting } from './systemSetting.model.js';

export const MASKED_SECRET_PLACEHOLDER = '••••••••';

const DEFAULT_RUNTIME_SETTINGS = {
  key: 'global',
  systemName: env.systemName || 'VHB IRIS',
  publicBaseUrl: `https://${env.publicDomain || 'vhbiris.io.vn'}`,
  schoolName: 'Trường Đại học Victoria Hòa Bình',
  departmentName: 'Phòng Quản lý Khoa học và Xuất bản',
  contactEmail: 'dovankhoa091@gmail.com',
  contactPhone: '0867.094.975',
  currentAcademicYear: '2026-2027',
  announcementEnabled: true,
  announcementTitle: 'Thông báo Đợt tiếp nhận Thuyết minh & Đối soát Giải ngân NCKH 2026–2027',
  announcementMessage:
    'Phòng QLKH&XB đề nghị Chủ nhiệm đề tài Giảng viên, nhóm Sinh viên NCKH và Lãnh đạo các Khoa theo dõi sát Trung tâm Thông báo để phê duyệt thuyết minh, nộp báo cáo nghiệm thu đúng hạn và xác nhận kinh phí giải ngân 2 phía.',
  announcementVariant: 'info',
  maintenanceMode: false,
  maintenanceMessage:
    'Hệ thống đang tạm bảo trì nâng cấp định kỳ theo kế hoạch của Phòng QLKH&XB. Vui lòng quay lại sau ít phút.',
  showDemoAccountsOnLogin: env.nodeEnv !== 'production',
  maxFailedLoginAttempts: 5,
  lockoutDurationMinutes: 15,
  sessionDurationHours: 8,
  deadlineWarningDays: 30,
  maxUploadMb: Number(env.maxUploadMb) || 25,
  backupCronEnabled: env.backupCronEnabled,
  backupMaxFiles: Number(env.backupMaxFiles) || 5,
  proposalWindowEnabled: true,
  proposalWindowName: 'Đợt 1 – Tiếp nhận Đề xuất Đề tài NCKH Năm học 2026–2027',
  proposalOpenAt: null,
  proposalDeadlineAt: null,
  proposalAllowLateSubmission: false,
  proposalClosedNote:
    'Đợt tiếp nhận thuyết minh đề xuất trực tuyến hiện đã khép lại. Vui lòng liên hệ Phòng QLKH&XB nếu cần hỗ trợ ngoại lệ.',
  smtpHost: env.smtpHost || '',
  smtpPort: Number(env.smtpPort) || 587,
  smtpSecure: Boolean(env.smtpSecure),
  smtpUser: env.smtpUser || '',
  smtpPass: env.smtpPass || '',
  smtpFrom:
    env.smtpFrom ||
    '"VHB IRIS – Phòng QLKH & Xuất bản" <qlkh@vhbiris.io.vn>',
  emailMasterEnabled: true,
  emailSignatureTitle: 'Phòng Quản lý Khoa học và Xuất bản',
  emailFooterNote:
    'Thư điện tử này được gửi tự động từ Hệ thống Quản lý KH&CN VHB IRIS. Nếu cần hỗ trợ nghiệp vụ, vui lòng liên hệ đầu mối Phòng QLKH&XB.',
  emailTriggers: { ...DEFAULT_EMAIL_TRIGGERS },
};

let cachedSettings = null;
let cachedAt = 0;
const CACHE_TTL_MS = 15 * 1000;

export function buildAnnouncementHash(settings = DEFAULT_RUNTIME_SETTINGS) {
  if (!settings.announcementEnabled || !settings.announcementMessage) return '';
  const raw = `${settings.announcementTitle || ''}|${settings.announcementMessage || ''}|${settings.announcementVariant || 'info'}`;
  return `ann:${crypto.createHash('sha1').update(raw).digest('hex').slice(0, 12)}`;
}

export async function getRuntimeSettings({ forceRefresh = false } = {}) {
  const now = Date.now();
  if (!forceRefresh && cachedSettings && now - cachedAt < CACHE_TTL_MS) {
    return cachedSettings;
  }

  if (mongoose.connection.readyState !== 1) {
    return cachedSettings || { ...DEFAULT_RUNTIME_SETTINGS };
  }

  try {
    let doc = await SystemSetting.findOne({ key: 'global' }).lean();
    if (!doc) {
      const created = await SystemSetting.findOneAndUpdate(
        { key: 'global' },
        { $setOnInsert: DEFAULT_RUNTIME_SETTINGS },
        { upsert: true, returnDocument: 'after' }
      ).lean();
      doc = created;
    }
    const merged = {
      ...DEFAULT_RUNTIME_SETTINGS,
      ...(doc || {}),
      emailTriggers: {
        ...DEFAULT_EMAIL_TRIGGERS,
        ...(doc?.emailTriggers || {}),
      },
    };
    if (!String(merged.systemName || '').trim()) {
      merged.systemName = DEFAULT_RUNTIME_SETTINGS.systemName;
    }
    if (!String(merged.publicBaseUrl || '').trim()) {
      merged.publicBaseUrl = DEFAULT_RUNTIME_SETTINGS.publicBaseUrl;
    }
    merged.publicBaseUrl = String(merged.publicBaseUrl).trim().replace(/\/+$/, '');
    // Nếu trong CSDL chưa điền SMTP nhưng tệp .env có cấu hình SMTP thì tự động kế thừa từ .env
    if (!String(merged.smtpHost || '').trim() && String(env.smtpHost || '').trim()) {
      merged.smtpHost = env.smtpHost;
      merged.smtpPort = Number(env.smtpPort) || 587;
      merged.smtpSecure = Boolean(env.smtpSecure);
      merged.smtpUser = env.smtpUser || '';
      merged.smtpPass = env.smtpPass || '';
      if (env.smtpFrom) merged.smtpFrom = env.smtpFrom;
    }
    cachedSettings = merged;
    cachedAt = now;
    return cachedSettings;
  } catch {
    return cachedSettings || { ...DEFAULT_RUNTIME_SETTINGS };
  }
}

export async function getPublicSettingsView() {
  const s = await getRuntimeSettings();
  return {
    systemName: s.systemName || DEFAULT_RUNTIME_SETTINGS.systemName,
    publicBaseUrl: s.publicBaseUrl || DEFAULT_RUNTIME_SETTINGS.publicBaseUrl,
    publicDomain: String(s.publicBaseUrl || DEFAULT_RUNTIME_SETTINGS.publicBaseUrl)
      .replace(/^https?:\/\//i, '')
      .replace(/\/+$/, ''),
    schoolName: s.schoolName,
    departmentName: s.departmentName,
    contactEmail: s.contactEmail,
    contactPhone: s.contactPhone,
    currentAcademicYear: s.currentAcademicYear,
    showDemoAccountsOnLogin: Boolean(s.showDemoAccountsOnLogin),
    maintenanceMode: Boolean(s.maintenanceMode),
    maintenanceMessage: s.maintenanceMessage,
    announcementEnabled: Boolean(s.announcementEnabled),
    announcementKey: buildAnnouncementHash(s),
    announcementTitle: s.announcementTitle,
    announcementMessage: s.announcementMessage,
    announcementVariant: s.announcementVariant || 'info',
    deadlineWarningDays: Number(s.deadlineWarningDays) || 30,
    maxUploadMb: Number(s.maxUploadMb) || 25,
    proposalWindow: evaluateProposalWindowStatus(s),
  };
}

export async function getAdminSettingsView() {
  const s = await getRuntimeSettings({ forceRefresh: true });
  return {
    ...s,
    hasSmtpPass: Boolean(s.smtpPass),
    smtpPass: s.smtpPass ? MASKED_SECRET_PLACEHOLDER : '',
  };
}

export async function updateRuntimeSettings(patch = {}, actorId = null) {
  const current = await getRuntimeSettings({ forceRefresh: true });
  const nextUpdate = { ...patch };

  // Bảo toàn mật khẩu SMTP đã lưu nếu Admin không nhập mật khẩu mới (vẫn để chuỗi '••••••••')
  if (
    nextUpdate.smtpPass === undefined ||
    nextUpdate.smtpPass === MASKED_SECRET_PLACEHOLDER
  ) {
    nextUpdate.smtpPass = current.smtpPass || '';
  }

  if (nextUpdate.emailTriggers && typeof nextUpdate.emailTriggers === 'object') {
    nextUpdate.emailTriggers = {
      ...DEFAULT_EMAIL_TRIGGERS,
      ...(current.emailTriggers || {}),
      ...nextUpdate.emailTriggers,
    };
  }

  if (actorId) {
    nextUpdate.updatedBy = actorId;
  }

  const saved = await SystemSetting.findOneAndUpdate(
    { key: 'global' },
    { $set: { ...DEFAULT_RUNTIME_SETTINGS, ...current, ...nextUpdate, key: 'global' } },
    { upsert: true, returnDocument: 'after' }
  ).lean();

  cachedSettings = {
    ...DEFAULT_RUNTIME_SETTINGS,
    ...(saved || {}),
    emailTriggers: {
      ...DEFAULT_EMAIL_TRIGGERS,
      ...(saved?.emailTriggers || {}),
    },
  };
  cachedAt = Date.now();
  return cachedSettings;
}
