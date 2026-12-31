import nodemailer from 'nodemailer';
import { env } from '../../config/env.js';
import { getRuntimeSettings } from './systemSetting.service.js';

// Lưu tối đa 100 email gần nhất trong bộ nhớ tiến trình để kiểm tra nhanh khi chạy chế độ Simulated Outbox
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
 * Gửi một email thông báo (SMTP thực nếu đã cấu hình SMTP_HOST trong .env,
 * hoặc tự động chuyển sang chế độ Simulated Outbox an toàn khi chạy nội bộ / kiểm thử).
 */
export async function sendSystemEmail({ to, recipientName = '', subject, html, text, category = 'general' }) {
  const runtimeCfg = await getRuntimeSettings();
  const normalizedTo = String(to || '').trim();
  const timestamp = new Date().toISOString();

  if (!normalizedTo || !normalizedTo.includes('@')) {
    const skipped = {
      status: 'skipped_no_email',
      mode: isRealSmtpConfigured(runtimeCfg) ? 'smtp' : 'simulated_outbox',
      to: normalizedTo,
      recipientName,
      subject,
      category,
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
        category,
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
        category,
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
    category,
    sentAt: timestamp,
  };
  pushOutboxEntry(simulated);
  return simulated;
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
    recentCount: recentOutboxHistory.length,
    recentOutbox: recentOutboxHistory.slice(0, 20),
  };
}

export function getEmailServiceStatus() {
  return {
    smtpConfigured: isRealSmtpConfigured(),
    mode: isRealSmtpConfigured() ? 'smtp' : 'simulated_outbox',
    smtpHost: env.smtpHost || null,
    from: env.smtpFrom,
    recentCount: recentOutboxHistory.length,
    recentOutbox: recentOutboxHistory.slice(0, 20),
  };
}

export function buildDeadlineReminderTemplate({
  recipientName,
  items = [],
  baseUrl = env.publicBaseUrl || `https://${env.publicDomain}`,
}) {
  const portalUrl = String(baseUrl || 'https://vhbiris.io.vn').replace(/\/+$/, '');
  const rowsHtml = items
    .map((it) => {
      const badgeText =
        it.daysRemaining < 0
          ? `Quá hạn ${Math.abs(it.daysRemaining)} ngày`
          : it.daysRemaining === 0
            ? 'Đến hạn hôm nay'
            : `Còn ${it.daysRemaining} ngày`;
      const badgeColor = it.daysRemaining < 0 ? '#DC2626' : '#D97706';
      return `
        <tr>
          <td style="padding:8px 10px;border:1px solid #E2E8F0;font-family:monospace;font-weight:700;color:#1C2766;">${it.code}</td>
          <td style="padding:8px 10px;border:1px solid #E2E8F0;">${it.title}</td>
          <td style="padding:8px 10px;border:1px solid #E2E8F0;text-align:center;">${it.endDateFormatted}</td>
          <td style="padding:8px 10px;border:1px solid #E2E8F0;text-align:center;font-weight:700;color:${badgeColor};">${badgeText}</td>
        </tr>`;
    })
    .join('');

  const subject = `[VHB IRIS] Nhắc tiến độ nghiệm thu (${items.length} hồ sơ cần hoàn tất)`;
  const text = [
    `Kính gửi ${recipientName || 'Thầy/Cô/Anh/Chị'},`,
    '',
    'Hệ thống VHB IRIS (Quản lý Nghiên cứu Khoa học, Đổi mới Sáng tạo & Xuất bản – Trường Đại học Victoria Hòa Bình) trân trọng thông báo các hồ sơ sắp đến hạn hoặc quá hạn nghiệm thu:',
    ...items.map(
      (it) =>
        `- [${it.code}] ${it.title} (Hạn: ${it.endDateFormatted} – ${
          it.daysRemaining < 0
            ? `Quá hạn ${Math.abs(it.daysRemaining)} ngày`
            : `Còn ${it.daysRemaining} ngày`
        })`
    ),
    '',
    `Vui lòng đăng nhập Hệ thống VHB IRIS (${portalUrl}) để cập nhật báo cáo tổng kết và minh chứng nghiệm thu.`,
    'Trân trọng,',
    'Phòng Quản lý Khoa học và Xuất bản – Trường ĐH Victoria Hòa Bình',
  ].join('\n');

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:680px;margin:0 auto;border:1px solid #CBD5E1;border-radius:12px;overflow:hidden;">
      <div style="background:#1C2766;color:#FFFFFF;padding:16px 20px;">
        <div style="font-size:11px;letter-spacing:0.6px;text-transform:uppercase;opacity:0.85;">VHB IRIS · Trường Đại học Victoria Hòa Bình · Phòng QLKH &amp; Xuất bản</div>
        <h2 style="margin:6px 0 0;font-size:17px;">Thông báo Nhắc Tiến độ Nghiệm thu Hồ sơ KH&amp;CN</h2>
      </div>
      <div style="padding:20px;color:#1E293B;font-size:13.5px;line-height:1.6;">
        <p>Kính gửi <strong>${recipientName || 'Thầy/Cô / Anh/Chị'}</strong>,</p>
        <p>Hệ thống <strong>VHB IRIS</strong> ghi nhận <strong>${items.length}</strong> hồ sơ do Thầy/Cô/Nhóm phụ trách đang sắp đến hạn hoặc đã quá hạn nghiệm thu:</p>
        <table style="width:100%;border-collapse:collapse;font-size:12.5px;margin:14px 0;">
          <thead>
            <tr style="background:#F1F5F9;color:#1E293B;">
              <th style="padding:8px 10px;border:1px solid #E2E8F0;text-align:left;">Mã hồ sơ</th>
              <th style="padding:8px 10px;border:1px solid #E2E8F0;text-align:left;">Tên đề tài / giáo trình</th>
              <th style="padding:8px 10px;border:1px solid #E2E8F0;">Hạn nghiệm thu</th>
              <th style="padding:8px 10px;border:1px solid #E2E8F0;">Tình trạng</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <p>Đề nghị Chủ nhiệm / Chủ biên truy cập cổng <a href="${portalUrl}" style="color:#3447A5;font-weight:700;">VHB IRIS (${portalUrl.replace(/^https?:\/\//i, '')})</a> để nộp hồ sơ nghiệm thu hoặc gửi đề nghị gia hạn đúng quy định.</p>
        <p style="margin-top:18px;font-size:12px;color:#64748B;">Trân trọng,<br/><strong>Phòng Quản lý Khoa học và Xuất bản – Trường Đại học Victoria Hòa Bình</strong></p>
      </div>
    </div>
  `;

  return { subject, text, html };
}

export function buildDisbursementReminderTemplate({
  recipientName,
  items = [],
  baseUrl = env.publicBaseUrl || `https://${env.publicDomain}`,
}) {
  const portalUrl = String(baseUrl || 'https://vhbiris.io.vn').replace(/\/+$/, '');
  const rowsHtml = items
    .map(
      (it) => `
        <tr>
          <td style="padding:8px 10px;border:1px solid #E2E8F0;font-family:monospace;font-weight:700;color:#1C2766;">${it.requestCode}</td>
          <td style="padding:8px 10px;border:1px solid #E2E8F0;"><strong>${it.projectCode}</strong> – ${it.installmentLabel}</td>
          <td style="padding:8px 10px;border:1px solid #E2E8F0;text-align:right;font-weight:700;color:#059669;">${Number(it.amount || 0).toLocaleString('vi-VN')} VNĐ</td>
        </tr>`
    )
    .join('');

  const subject = `[VHB IRIS] Đề nghị xác nhận đã nhận kinh phí giải ngân (${items.length} đợt chi)`;
  const text = [
    `Kính gửi ${recipientName || 'Chủ nhiệm đề tài'},`,
    '',
    'Phòng Quản lý Khoa học & Xuất bản đã thực hiện chuyển khoản các đợt kinh phí NCKH sau và đang chờ xác nhận Phía 2 từ người thụ hưởng:',
    ...items.map(
      (it) =>
        `- [${it.requestCode}] ${it.projectCode} (${it.installmentLabel}): ${Number(
          it.amount || 0
        ).toLocaleString('vi-VN')} VNĐ`
    ),
    '',
    `Vui lòng đăng nhập Hệ thống VHB IRIS (${portalUrl}) để bấm "Xác nhận đã nhận đủ tiền" hoặc phản hồi nếu có sai lệch.`,
    'Trân trọng,',
    'Phòng Quản lý Khoa học và Xuất bản – Trường ĐH Victoria Hòa Bình',
  ].join('\n');

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:680px;margin:0 auto;border:1px solid #CBD5E1;border-radius:12px;overflow:hidden;">
      <div style="background:#1C2766;color:#FFFFFF;padding:16px 20px;">
        <div style="font-size:11px;letter-spacing:0.6px;text-transform:uppercase;opacity:0.85;">VHB IRIS · Trường Đại học Victoria Hòa Bình · Giải ngân Kinh phí 2 Phía</div>
        <h2 style="margin:6px 0 0;font-size:17px;">Đề nghị Xác nhận Đã nhận Kinh phí Giải ngân NCKH</h2>
      </div>
      <div style="padding:20px;color:#1E293B;font-size:13.5px;line-height:1.6;">
        <p>Kính gửi <strong>${recipientName || 'Chủ nhiệm đề tài'}</strong>,</p>
        <p>Nhà trường đã hoàn tất chuyển kinh phí (Phía 1) cho <strong>${items.length}</strong> đợt đề xuất chi dưới đây và đang chờ xác nhận đối ứng (Phía 2):</p>
        <table style="width:100%;border-collapse:collapse;font-size:12.5px;margin:14px 0;">
          <thead>
            <tr style="background:#F1F5F9;color:#1E293B;">
              <th style="padding:8px 10px;border:1px solid #E2E8F0;text-align:left;">Mã phiếu chi</th>
              <th style="padding:8px 10px;border:1px solid #E2E8F0;text-align:left;">Đề tài &amp; Đợt giải ngân</th>
              <th style="padding:8px 10px;border:1px solid #E2E8F0;text-align:right;">Số tiền</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <p>Vui lòng đăng nhập <a href="${portalUrl}" style="color:#3447A5;font-weight:700;">VHB IRIS (${portalUrl.replace(/^https?:\/\//i, '')})</a> để xác nhận đã nhận tiền nhằm khép kín hồ sơ quyết toán.</p>
        <p style="margin-top:18px;font-size:12px;color:#64748B;">Trân trọng,<br/><strong>Phòng Quản lý Khoa học và Xuất bản – Trường Đại học Victoria Hòa Bình</strong></p>
      </div>
    </div>
  `;

  return { subject, text, html };
}

export function buildPasswordResetOtpTemplate({
  recipientName,
  username,
  otpCode,
  expiresInMinutes = 10,
}) {
  const subject = `[VHB IRIS] Mã xác thực đặt lại mật khẩu: ${otpCode}`;
  const text = [
    `Kính gửi ${recipientName || username || 'Quý Thầy/Cô / Anh/Chị'},`,
    '',
    `Hệ thống VHB IRIS – Trường Đại học Victoria Hòa Bình nhận được yêu cầu đặt lại mật khẩu cho tài khoản "${username}".`,
    `Mã xác thực OTP (6 chữ số) của bạn là: ${otpCode}`,
    `Thời hạn hiệu lực: ${expiresInMinutes} phút kể từ thời điểm gửi thư.`,
    '',
    'Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email này; tài khoản của bạn vẫn được bảo vệ an toàn.',
    'Trân trọng,',
    'Phòng Quản lý Khoa học và Xuất bản – Trường Đại học Victoria Hòa Bình',
  ].join('\n');

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;border:1px solid #CBD5E1;border-radius:14px;overflow:hidden;">
      <div style="background:linear-gradient(135deg,#141B45,#1C2766,#3447A5);color:#FFFFFF;padding:18px 22px;">
        <div style="font-size:11px;letter-spacing:0.6px;text-transform:uppercase;opacity:0.88;">VHB IRIS · Trường Đại học Victoria Hòa Bình</div>
        <h2 style="margin:6px 0 0;font-size:18px;">Xác thực Đặt lại Mật khẩu Tài khoản</h2>
      </div>
      <div style="padding:22px;color:#1E293B;font-size:14px;line-height:1.6;">
        <p>Xin chào <strong>${recipientName || username}</strong>,</p>
        <p>Hệ thống <strong>VHB IRIS</strong> vừa nhận được yêu cầu khôi phục mật khẩu cho tài khoản <strong style="color:#1C2766;">${username}</strong>. Vui lòng nhập mã xác thực 6 chữ số dưới đây trên màn hình đặt lại mật khẩu:</p>
        <div style="margin:18px 0;padding:16px;border-radius:12px;background:#EEF1FB;border:1px dashed #3447A5;text-align:center;">
          <div style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#3447A5;font-weight:700;">Mã xác thực OTP của bạn</div>
          <div style="margin-top:6px;font-family:monospace;font-size:30px;font-weight:800;letter-spacing:8px;color:#141B45;">${otpCode}</div>
          <div style="margin-top:6px;font-size:12px;color:#64748B;">Hiệu lực trong vòng <strong>${expiresInMinutes} phút</strong></div>
        </div>
        <p style="font-size:12.5px;color:#64748B;">Lưu ý bảo mật: Tuyệt đối không chia sẻ mã OTP này cho bất kỳ ai. Nếu bạn không yêu cầu đặt lại mật khẩu, hãy bỏ qua thư này.</p>
        <p style="margin-top:18px;font-size:12px;color:#64748B;">Trân trọng,<br/><strong>Phòng Quản lý Khoa học và Xuất bản – Trường Đại học Victoria Hòa Bình</strong></p>
      </div>
    </div>
  `;

  return { subject, text, html };
}
