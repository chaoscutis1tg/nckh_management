import nodemailer from 'nodemailer';
import { env } from '../../config/env.js';
import {
  DEFAULT_EMAIL_TRIGGERS,
  EMAIL_TEMPLATE_CATALOG,
  renderVhbIrisEmailTemplate,
} from './emailTemplates.service.js';
import { getRuntimeSettings } from './systemSetting.service.js';

// Lưu tối đa 100 email gần nhất trong bộ nhớ tiến trình để kiểm tra nhanh trên Trung tâm Email
const recentOutboxHistory = [];
const MAX_OUTBOX_ITEMS = 100;

let cachedTransporter = null;
let cachedTransporterKey = '';

export function resetEmailTransporterCache() {
  cachedTransporter = null;
  cachedTransporterKey = '';
}

function isRealSmtpConfigured(cfg = env) {
  return Boolean(cfg?.smtpHost && String(cfg.smtpHost).trim());
}

function getSmtpTransporter(cfg = env) {
  if (!isRealSmtpConfigured(cfg)) return null;
  const sig = `${cfg.smtpHost}|${cfg.smtpPort}|${cfg.smtpSecure}|${cfg.smtpUser}|${cfg.smtpPass}`;
  if (!cachedTransporter || cachedTransporterKey !== sig) {
    cachedTransporterKey = sig;
    cachedTransporter = nodemailer.createTransport({
      host: String(cfg.smtpHost).trim(),
      port: Number(cfg.smtpPort) || 587,
      secure: Boolean(cfg.smtpSecure) || Number(cfg.smtpPort) === 465,
      ...(cfg.smtpUser
        ? {
            auth: {
              user: cfg.smtpUser,
              pass: cfg.smtpPass,
            },
          }
        : {}),
    });
  }
  return cachedTransporter;
}

function pushOutboxEntry(entry) {
  recentOutboxHistory.unshift(entry);
  if (recentOutboxHistory.length > MAX_OUTBOX_ITEMS) {
    recentOutboxHistory.length = MAX_OUTBOX_ITEMS;
  }
}

/**
 * Kiểm tra xem một sự kiện gửi Email tự động có đang được Admin BẬT trên thanh trượt hay không.
 */
export function isEmailTriggerEnabled(triggerKey, runtimeCfg = {}) {
  if (!triggerKey) return true;
  if (triggerKey === 'smtp_test') return true;
  if (runtimeCfg.emailMasterEnabled === false) return false;
  const triggers = {
    ...DEFAULT_EMAIL_TRIGGERS,
    ...(runtimeCfg.emailTriggers || {}),
  };
  if (Object.prototype.hasOwnProperty.call(triggers, triggerKey)) {
    return Boolean(triggers[triggerKey]);
  }
  return true;
}

/**
 * Gửi một email thông báo (SMTP thực nếu đã cấu hình SMTP_HOST, hoặc Simulated Outbox khi chạy nội bộ).
 */
export async function sendSystemEmail({
  to,
  recipientName = '',
  subject,
  html,
  text,
  category = 'general',
  triggerKey = '',
  force = false,
}) {
  const runtimeCfg = await getRuntimeSettings();
  const normalizedTo = String(to || '').trim();
  const timestamp = new Date().toISOString();

  // Kiểm tra công tắc Thanh trượt giới hạn gửi Email (trừ khi Admin chủ động bấm Gửi thử `force: true`)
  if (!force && triggerKey && !isEmailTriggerEnabled(triggerKey, runtimeCfg)) {
    const suppressed = {
      status: 'skipped_trigger_off',
      mode: isRealSmtpConfigured(runtimeCfg) ? 'smtp' : 'simulated_outbox',
      to: normalizedTo,
      recipientName,
      subject,
      category: triggerKey || category,
      sentAt: timestamp,
    };
    pushOutboxEntry(suppressed);
    return suppressed;
  }

  if (!normalizedTo || !normalizedTo.includes('@')) {
    const skipped = {
      status: 'skipped_no_email',
      mode: isRealSmtpConfigured(runtimeCfg) ? 'smtp' : 'simulated_outbox',
      to: normalizedTo,
      recipientName,
      subject,
      category: triggerKey || category,
      sentAt: timestamp,
    };
    pushOutboxEntry(skipped);
    return skipped;
  }

  const transporter = getSmtpTransporter(runtimeCfg);
  if (transporter) {
    try {
      const info = await transporter.sendMail({
        from: runtimeCfg.smtpFrom || env.smtpFrom,
        to: recipientName ? `"${recipientName.replace(/"/g, '')}" <${normalizedTo}>` : normalizedTo,
        subject,
        text,
        html,
      });
      const sent = {
        status: 'sent',
        mode: 'smtp',
        messageId: info.messageId || '',
        to: normalizedTo,
        recipientName,
        subject,
        category: triggerKey || category,
        sentAt: timestamp,
      };
      pushOutboxEntry(sent);
      return sent;
    } catch (err) {
      const failed = {
        status: 'smtp_fallback_outbox',
        mode: 'simulated_outbox',
        error: err.message,
        to: normalizedTo,
        recipientName,
        subject,
        category: triggerKey || category,
        sentAt: timestamp,
      };
      pushOutboxEntry(failed);
      return failed;
    }
  }

  const simulated = {
    status: 'queued_outbox',
    mode: 'simulated_outbox',
    messageId: `vhb-outbox-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    to: normalizedTo,
    recipientName,
    subject,
    category: triggerKey || category,
    sentAt: timestamp,
  };
  pushOutboxEntry(simulated);
  return simulated;
}

/**
 * Render mẫu chuẩn VHB IRIS và gửi Email theo đúng công tắc Thanh trượt `triggerKey`.
 * Dùng cho các luồng nghiệp vụ tự động (không làm chậm API nếu gọi bất đồng bộ).
 */
export async function sendTriggeredTemplateEmail({
  triggerKey,
  templateKey = triggerKey,
  to,
  recipientName = '',
  payload = {},
  force = false,
}) {
  const runtimeCfg = await getRuntimeSettings();
  if (!force && triggerKey && !isEmailTriggerEnabled(triggerKey, runtimeCfg)) {
    return {
      status: 'skipped_trigger_off',
      triggerKey,
      to: String(to || '').trim(),
    };
  }

  const rendered = renderVhbIrisEmailTemplate(
    templateKey,
    { ...payload, recipientName: recipientName || payload.recipientName },
    runtimeCfg
  );

  return sendSystemEmail({
    to,
    recipientName: recipientName || payload.recipientName || '',
    subject: rendered.subject,
    text: rendered.text,
    html: rendered.html,
    category: triggerKey || templateKey,
    triggerKey: force ? '' : triggerKey,
    force,
  });
}

/**
 * Bắn Email tự động ở chế độ không chặn luồng HTTP (fire-and-forget an toàn).
 */
export function dispatchTriggeredEmailInBackground(options) {
  Promise.resolve()
    .then(() => sendTriggeredTemplateEmail(options))
    .catch((err) => {
      console.warn('[EmailDispatch] Lỗi gửi email nền:', err?.message || err);
    });
}

export async function getEmailServiceStatusAsync() {
  const cfg = await getRuntimeSettings();
  const real = isRealSmtpConfigured(cfg);
  return {
    smtpConfigured: real,
    mode: real ? 'smtp' : 'simulated_outbox',
    smtpHost: cfg.smtpHost || null,
    smtpPort: cfg.smtpPort || 587,
    from: cfg.smtpFrom || env.smtpFrom,
    emailMasterEnabled: cfg.emailMasterEnabled !== false,
    emailTriggers: {
      ...DEFAULT_EMAIL_TRIGGERS,
      ...(cfg.emailTriggers || {}),
    },
    templateCount: EMAIL_TEMPLATE_CATALOG.length,
    recentCount: recentOutboxHistory.length,
    recentOutbox: recentOutboxHistory.slice(0, 30),
  };
}

export function getEmailServiceStatus() {
  return {
    smtpConfigured: isRealSmtpConfigured(),
    mode: isRealSmtpConfigured() ? 'smtp' : 'simulated_outbox',
    smtpHost: env.smtpHost || null,
    from: env.smtpFrom,
    recentCount: recentOutboxHistory.length,
    recentOutbox: recentOutboxHistory.slice(0, 30),
  };
}

// ==================== CÁC HÀM BUILD TEMPLATE TƯƠNG THÍCH NGƯỢC ====================

export function buildDeadlineReminderTemplate({
  recipientName,
  items = [],
  baseUrl = env.publicBaseUrl || `https://${env.publicDomain}`,
  settings = {},
}) {
  return renderVhbIrisEmailTemplate(
    'deadline_reminder',
    { recipientName, items },
    { ...settings, publicBaseUrl: settings.publicBaseUrl || baseUrl }
  );
}

export function buildDisbursementReminderTemplate({
  recipientName,
  items = [],
  baseUrl = env.publicBaseUrl || `https://${env.publicDomain}`,
  settings = {},
}) {
  return renderVhbIrisEmailTemplate(
    'disbursement_confirm_request',
    { recipientName, items },
    { ...settings, publicBaseUrl: settings.publicBaseUrl || baseUrl }
  );
}

export function buildPasswordResetOtpTemplate({
  recipientName,
  username,
  identifierLabel = '',
  otpCode,
  expiresInMinutes = 10,
  settings = {},
}) {
  return renderVhbIrisEmailTemplate(
    'password_reset_otp',
    { recipientName, username, identifierLabel, otpCode, expiresInMinutes },
    settings
  );
}
