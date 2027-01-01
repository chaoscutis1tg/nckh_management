import { env } from '../../config/env.js';

function esc(raw = '') {
  return String(raw ?? '')
    .normalize('NFC')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtVnd(amount = 0) {
  return `${Number(amount || 0).toLocaleString('vi-VN')} VNĐ`;
}

/**
 * Bảng màu ngữ cảnh đồng bộ chuẩn thiết kế Royal Indigo VHB IRIS.
 * Sử dụng bảng HTML & Inline CSS thuần để hiển thị đồng nhất 100% trên Gmail Web, Gmail Di động, Outlook & Apple Mail.
 */
export const EMAIL_TONE_PALETTES = {
  indigo: {
    key: 'indigo',
    label: 'Thông tin & Xác thực (Royal Indigo)',
    accentBar: '#3447A5',
    badgeBg: '#EEF1FB',
    badgeBorder: '#C9D3F8',
    badgeText: '#1C2766',
    calloutBg: '#F5F7FE',
    calloutBorder: '#3447A5',
    buttonBg: '#253280',
  },
  emerald: {
    key: 'emerald',
    label: 'Phê duyệt, Giải ngân & Vinh danh (Emerald)',
    accentBar: '#059669',
    badgeBg: '#ECFDF5',
    badgeBorder: '#A7F3D0',
    badgeText: '#065F46',
    calloutBg: '#F0FDF4',
    calloutBorder: '#059669',
    buttonBg: '#059669',
  },
  amber: {
    key: 'amber',
    label: 'Nhắc hạn & Yêu cầu Bổ sung (Amber)',
    accentBar: '#D97706',
    badgeBg: '#FFFBEB',
    badgeBorder: '#FDE68A',
    badgeText: '#92400E',
    calloutBg: '#FFFDF5',
    calloutBorder: '#D97706',
    buttonBg: '#B45309',
  },
  rose: {
    key: 'rose',
    label: 'Khẩn cấp, Quá hạn & Cảnh báo Đối soát (Crimson)',
    accentBar: '#DC2626',
    badgeBg: '#FEF2F2',
    badgeBorder: '#FECACA',
    badgeText: '#991B1B',
    calloutBg: '#FFF5F5',
    calloutBorder: '#DC2626',
    buttonBg: '#B91C1C',
  },
};

export const DEFAULT_EMAIL_TRIGGERS = {
  password_reset_otp: true,
  account_provisioned: false,
  admin_password_reset: true,
  proposal_submitted: true,
  proposal_faculty_reviewed: true,
  proposal_office_approved: true,
  project_accepted_certificate: true,
  disbursement_review_result: false,
  disbursement_confirm_request: true,
  disbursement_discrepancy_alert: true,
  deadline_reminder: true,
  campus_announcement: true,
};

export const EMAIL_TEMPLATE_CATALOG = [
  // 1. NHÓM TÀI KHOẢN & BẢO MẬT
  {
    key: 'password_reset_otp',
    group: 'security',
    groupLabel: 'Tài khoản & Bảo mật',
    title: 'Mã OTP Quên mật khẩu',
    description: 'Gửi mã xác thực 6 chữ số khi người dùng yêu cầu đặt lại mật khẩu tại màn hình Đăng nhập.',
    recipientHint: 'Người dùng yêu cầu khôi phục mật khẩu',
    tone: 'indigo',
    triggerable: true,
    defaultEnabled: true,
  },
  {
    key: 'account_provisioned',
    group: 'security',
    groupLabel: 'Tài khoản & Bảo mật',
    title: 'Cấp mới Tài khoản Đăng nhập',
    description: 'Thông báo thông tin đăng nhập ban đầu khi tạo tài khoản mới hoặc cấp phát tài khoản từ hồ sơ nhân sự.',
    recipientHint: 'Giảng viên / Sinh viên vừa được tạo tài khoản (Tắt mặc định để tránh gửi ồ ạt khi cấp hàng loạt)',
    tone: 'emerald',
    triggerable: true,
    defaultEnabled: false,
  },
  {
    key: 'admin_password_reset',
    group: 'security',
    groupLabel: 'Tài khoản & Bảo mật',
    title: 'Hỗ trợ Đặt lại Mật khẩu bởi Quản trị / Chuyên viên',
    description: 'Thông báo mật khẩu mới khi Admin hoặc Chuyên viên Phòng QLKH&XB đặt lại mật khẩu hỗ trợ SV/GV.',
    recipientHint: 'Giảng viên / Sinh viên được đặt lại mật khẩu',
    tone: 'emerald',
    triggerable: true,
    defaultEnabled: true,
  },
  {
    key: 'smtp_test',
    group: 'security',
    groupLabel: 'Tài khoản & Bảo mật',
    title: 'Kiểm tra Kết nối Máy chủ Email (SMTP)',
    description: 'Mẫu thư chẩn đoán kỹ thuật xác nhận máy chủ SMTP và tên miền vhbiris.io.vn hoạt động thông suốt.',
    recipientHint: 'Email Quản trị viên nhập khi bấm Kiểm thử',
    tone: 'indigo',
    triggerable: false,
    defaultEnabled: true,
  },

  // 2. NHÓM ĐỀ TÀI NCKH, XÉT DUYỆT & GIẤY KHEN
  {
    key: 'proposal_submitted',
    group: 'projects',
    groupLabel: 'Đề tài NCKH & Nghiệm thu',
    title: 'Xác nhận Nộp Thuyết minh Đề xuất Đề tài',
    description: 'Xác nhận đã tiếp nhận hồ sơ thuyết minh trực tuyến và thông báo chờ Lãnh đạo Khoa sơ duyệt.',
    recipientHint: 'Chủ nhiệm đề tài (GV/SV) & Trưởng khoa phụ trách đơn vị',
    tone: 'indigo',
    triggerable: true,
    defaultEnabled: true,
  },
  {
    key: 'proposal_faculty_reviewed',
    group: 'projects',
    groupLabel: 'Đề tài NCKH & Nghiệm thu',
    title: 'Kết quả Sơ duyệt Thuyết minh Cấp Khoa',
    description: 'Thông báo Hội đồng Khoa đã thông qua chuyển Trường hoặc đề nghị chỉnh sửa bổ sung thuyết minh.',
    recipientHint: 'Chủ nhiệm đề tài (Giảng viên / Sinh viên)',
    tone: 'emerald',
    variants: [
      { value: 'approved', label: 'Khoa thông qua sơ duyệt (Xanh Ngọc)' },
      { value: 'revision', label: 'Khoa yêu cầu chỉnh sửa (Vàng Cam)' },
    ],
    triggerable: true,
    defaultEnabled: true,
  },
  {
    key: 'proposal_office_approved',
    group: 'projects',
    groupLabel: 'Đề tài NCKH & Nghiệm thu',
    title: 'Quyết định Phê duyệt Đề tài Cấp Trường',
    description: 'Thông báo Phòng QLKH&XB phê duyệt giao nhiệm vụ, cấp Số Quyết định, Hợp đồng và Kinh phí (hoặc yêu cầu bổ sung).',
    recipientHint: 'Chủ nhiệm đề tài (Giảng viên / Sinh viên)',
    tone: 'emerald',
    variants: [
      { value: 'approved', label: 'Phê duyệt chính thức & cấp kinh phí (Xanh Ngọc)' },
      { value: 'revision', label: 'Trả hồ sơ yêu cầu hoàn thiện (Vàng Cam)' },
    ],
    triggerable: true,
    defaultEnabled: true,
  },
  {
    key: 'project_accepted_certificate',
    group: 'projects',
    groupLabel: 'Đề tài NCKH & Nghiệm thu',
    title: 'Nghiệm thu Thành công & Cấp Giấy khen Điện tử (QR)',
    description: 'Chúc mừng đề tài đã nghiệm thu chính thức kèm Số hiệu Giấy khen/GCN và nút mở xem Giấy khen A4 trực tuyến.',
    recipientHint: 'Chủ nhiệm đề tài khi hồ sơ chuyển sang Đã nghiệm thu',
    tone: 'emerald',
    triggerable: true,
    defaultEnabled: true,
  },

  // 3. NHÓM TÀI CHÍNH & GIẢI NGÂN 2 PHÍA
  {
    key: 'disbursement_review_result',
    group: 'finance',
    groupLabel: 'Tài chính & Giải ngân 2 Phía',
    title: 'Kết quả Xét duyệt Đơn Đề nghị Chi phí',
    description: 'Thông báo đơn đề nghị giải ngân theo đợt đã được phê duyệt chờ chuyển khoản hoặc bị từ chối kèm lý do.',
    recipientHint: 'Chủ nhiệm đề tài / Sinh viên thụ hưởng',
    tone: 'emerald',
    variants: [
      { value: 'approved', label: 'Đơn chi phí được phê duyệt (Xanh Ngọc)' },
      { value: 'rejected', label: 'Đơn chi phí bị từ chối (Đỏ Hồng)' },
    ],
    triggerable: true,
    defaultEnabled: false,
  },
  {
    key: 'disbursement_confirm_request',
    group: 'finance',
    groupLabel: 'Tài chính & Giải ngân 2 Phía',
    title: 'Thông báo Đã Chuyển khoản & Đề nghị Xác nhận Phía 2',
    description: 'Thông báo Nhà trường đã giải ngân (Phía 1) và mời người thụ hưởng đăng nhập xác nhận thực nhận (Phía 2).',
    recipientHint: 'Chủ nhiệm đề tài / Sinh viên nhận kinh phí',
    tone: 'emerald',
    triggerable: true,
    defaultEnabled: true,
  },
  {
    key: 'disbursement_discrepancy_alert',
    group: 'finance',
    groupLabel: 'Tài chính & Giải ngân 2 Phía',
    title: 'Cảnh báo Phản hồi Sai lệch Kinh phí Giải ngân',
    description: 'Cảnh báo gửi tới Email hỗ trợ Phòng QLKH&XB khi Giảng viên/Sinh viên báo chưa nhận đủ hoặc lệch số tiền.',
    recipientHint: 'Email thường trực Phòng QLKH&XB / Quản trị viên',
    tone: 'rose',
    triggerable: true,
    defaultEnabled: true,
  },

  // 4. NHÓM NHẮC VIỆC & ĐIỀU HÀNH TOÀN TRƯỜNG
  {
    key: 'deadline_reminder',
    group: 'reminders',
    groupLabel: 'Nhắc hạn & Điều hành Toàn trường',
    title: 'Nhắc Tiến độ Sắp đến hạn / Quá hạn Nghiệm thu',
    description: 'Bảng tổng hợp các hồ sơ đề tài, giáo trình sắp đến hạn hoặc đã quá hạn cần nộp báo cáo tổng kết.',
    recipientHint: 'Chủ nhiệm đề tài / Chủ biên có hồ sơ sắp đến hạn hoặc quá hạn',
    tone: 'amber',
    variants: [
      { value: 'upcoming', label: 'Sắp đến hạn nghiệm thu (Vàng Hổ phách)' },
      { value: 'overdue', label: 'Đã quá hạn nghiệm thu (Đỏ Khẩn cấp)' },
    ],
    triggerable: true,
    defaultEnabled: true,
  },
  {
    key: 'campus_announcement',
    group: 'reminders',
    groupLabel: 'Nhắc hạn & Điều hành Toàn trường',
    title: 'Thông báo Đợt Đăng ký NCKH / Công văn Toàn trường',
    description: 'Mẫu thư thông báo chính thức phát động đợt nộp thuyết minh hoặc hướng dẫn nghiệp vụ gửi theo Khoa/Vai trò.',
    recipientHint: 'Nhóm Vai trò / Khoa được Admin chọn khi phát thông báo',
    tone: 'indigo',
    triggerable: true,
    defaultEnabled: true,
  },
];

function buildInfoRowsHtml(rows = []) {
  const valid = rows.filter((r) => r && r.label && r.value !== undefined && r.value !== '');
  if (valid.length === 0) return '';
  const trs = valid
    .map(
      (r, idx) => `
        <tr>
          <td style="padding:10px 14px;${idx > 0 ? 'border-top:1px solid #E6ECF8;' : ''}color:#64748B;font-size:12.5px;width:38%;vertical-align:top;">
            ${esc(r.label)}
          </td>
          <td style="padding:10px 14px;${idx > 0 ? 'border-top:1px solid #E6ECF8;' : ''}color:${r.highlightColor || '#0F172A'};font-size:13px;font-weight:${r.bold === false ? '500' : '700'};${r.mono ? 'font-family:Consolas,Menlo,monospace;' : ''}vertical-align:top;">
            ${esc(r.value)}
          </td>
        </tr>`
    )
    .join('');

  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0;border:1px solid #DCE4F5;border-radius:12px;background-color:#F8FAFF;border-collapse:separate;overflow:hidden;">
      <tbody>${trs}</tbody>
    </table>`;
}

export function renderVhbIrisEmailShell({
  tone = 'indigo',
  categoryBadge = 'Thông báo Hệ thống',
  heading = '',
  recipientName = 'Quý Thầy/Cô / Anh/Chị',
  introHtml = '',
  infoRows = [],
  bodyHtml = '',
  calloutHtml = '',
  ctaLabel = '',
  ctaUrl = '',
  secondaryNote = '',
  settings = {},
}) {
  const palette = EMAIL_TONE_PALETTES[tone] || EMAIL_TONE_PALETTES.indigo;
  const systemName = settings.systemName || env.systemName || 'VHB IRIS';
  const schoolName = settings.schoolName || 'Trường Đại học Victoria Hòa Bình';
  const departmentName = settings.departmentName || 'Phòng Quản lý Khoa học và Xuất bản';
  const signatureTitle = settings.emailSignatureTitle || departmentName;
  const footerNote =
    settings.emailFooterNote ||
    'Thư điện tử này được gửi tự động từ Hệ thống Quản lý KH&CN VHB IRIS. Nếu cần hỗ trợ nghiệp vụ, vui lòng liên hệ đầu mối Phòng QLKH&XB bên dưới.';
  const contactEmail = settings.contactEmail || 'qlkh@vhbiris.io.vn';
  const contactPhone = settings.contactPhone || '0867.094.975';
  const publicBaseUrl = String(
    settings.publicBaseUrl || env.publicBaseUrl || 'https://vhbiris.io.vn'
  ).replace(/\/+$/, '');
  const domainDisplay = publicBaseUrl.replace(/^https?:\/\//i, '');
  const finalCtaUrl = ctaUrl || publicBaseUrl;

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F1F4FB;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1E293B;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#F1F4FB;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;background-color:#FFFFFF;border:1px solid #D8E0F2;border-radius:16px;overflow:hidden;box-shadow:0 12px 32px rgba(20,27,69,0.08);">
          <!-- HEADER ROYAL INDIGO VHB IRIS -->
          <tr>
            <td style="background:linear-gradient(135deg,#141B45 0%,#1C2766 52%,#3447A5 100%);background-color:#1C2766;padding:22px 26px;color:#FFFFFF;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td vertical-align="middle">
                    <span style="display:inline-block;padding:3px 9px;border-radius:6px;background-color:rgba(255,255,255,0.16);border:1px solid rgba(255,255,255,0.25);font-size:11px;font-weight:800;letter-spacing:1.2px;color:#FFFFFF;text-transform:uppercase;">
                      ${esc(systemName)}
                    </span>
                    <span style="display:inline-block;margin-left:8px;font-size:11.5px;color:#CBD5F5;font-weight:600;">
                      ${esc(domainDisplay)}
                    </span>
                    <div style="margin-top:8px;font-size:15px;font-weight:700;color:#FFFFFF;letter-spacing:0.2px;">
                      ${esc(schoolName)}
                    </div>
                    <div style="margin-top:2px;font-size:12px;color:#C7D2FE;">
                      ${esc(departmentName)}
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- DẢI NHẤN MÀU NGỮ CẢNH (TONE BAR) -->
          <tr>
            <td style="height:5px;background-color:${palette.accentBar};font-size:0;line-height:0;">&nbsp;</td>
          </tr>

          <!-- NỘI DUNG CHÍNH -->
          <tr>
            <td style="padding:26px 26px 20px;">
              <div style="margin-bottom:12px;">
                <span style="display:inline-block;padding:4px 11px;border-radius:999px;background-color:${palette.badgeBg};border:1px solid ${palette.badgeBorder};color:${palette.badgeText};font-size:11.5px;font-weight:700;letter-spacing:0.3px;">
                  ${esc(categoryBadge)}
                </span>
              </div>

              <h1 style="margin:0 0 16px;font-size:20px;line-height:1.35;font-weight:800;color:#141B45;">
                ${esc(heading)}
              </h1>

              <p style="margin:0 0 12px;font-size:14px;line-height:1.65;color:#1E293B;">
                Kính gửi <strong style="color:#141B45;">${esc(recipientName || 'Quý Thầy/Cô / Anh/Chị')}</strong>,
              </p>

              ${introHtml ? `<div style="font-size:14px;line-height:1.68;color:#334155;">${introHtml}</div>` : ''}

              ${buildInfoRowsHtml(infoRows)}

              ${bodyHtml ? `<div style="font-size:13.5px;line-height:1.65;color:#334155;margin:14px 0;">${bodyHtml}</div>` : ''}

              ${
                calloutHtml
                  ? `<div style="margin:16px 0;padding:14px 16px;border-radius:11px;background-color:${palette.calloutBg};border-left:4px solid ${palette.calloutBorder};font-size:13px;line-height:1.6;color:#1E293B;">
                      ${calloutHtml}
                    </div>`
                  : ''
              }

              ${
                ctaLabel
                  ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 14px;">
                      <tr>
                        <td align="center" style="border-radius:10px;background-color:${palette.buttonBg};">
                          <a href="${esc(finalCtaUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 22px;font-size:13.5px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:10px;">
                            ${esc(ctaLabel)} &rarr;
                          </a>
                        </td>
                      </tr>
                    </table>`
                  : ''
              }

              ${
                secondaryNote
                  ? `<p style="margin:12px 0 0;font-size:12.5px;line-height:1.6;color:#64748B;">${esc(secondaryNote)}</p>`
                  : ''
              }

              <!-- CHỮ KÝ ĐƠN VỊ -->
              <div style="margin-top:22px;padding-top:16px;border-top:1px dashed #E2E8F0;font-size:13px;line-height:1.6;color:#475569;">
                Trân trọng,<br />
                <strong style="color:#141B45;">${esc(signatureTitle)}</strong><br />
                <span style="font-size:12px;color:#64748B;">${esc(schoolName)}</span>
              </div>
            </td>
          </tr>

          <!-- CHÂN THƯ CHUẨN ĐẠI HỌC -->
          <tr>
            <td style="background-color:#F6F8FD;border-top:1px solid #E4E9F5;padding:16px 26px;font-size:11.5px;line-height:1.6;color:#64748B;">
              <div style="margin-bottom:6px;color:#475569;">
                <strong>Liên hệ hỗ trợ:</strong> Email <a href="mailto:${esc(contactEmail)}" style="color:#3447A5;text-decoration:none;font-weight:600;">${esc(contactEmail)}</a>
                &nbsp;&middot;&nbsp; Điện thoại: <strong>${esc(contactPhone)}</strong>
                &nbsp;&middot;&nbsp; Cổng trực tuyến: <a href="${esc(publicBaseUrl)}" style="color:#3447A5;text-decoration:none;font-weight:600;">${esc(domainDisplay)}</a>
              </div>
              <div style="color:#94A3B8;font-size:11px;">
                ${esc(footerNote)}
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Dữ liệu mẫu thực tế để Admin xem trước trực quan cả 13 mẫu Email ngay trong Trung tâm Email.
 */
export function getSamplePayloadForTemplate(templateKey, variant = '') {
  switch (templateKey) {
    case 'password_reset_otp':
      return {
        recipientName: 'TS. Nguyễn Văn An',
        username: 'giangvien',
        identifierLabel: 'GV-CNTT-2026-001',
        otpCode: '482916',
        expiresInMinutes: 10,
      };
    case 'account_provisioned':
      return {
        recipientName: 'Đỗ Văn Khoa',
        username: 'sv-cntt-2026-001',
        personCode: 'SV-CNTT-2026-001',
        roleLabel: 'Sinh viên NCKH & Khởi nghiệp',
        unitName: 'Khoa Công nghệ Thông tin',
        temporaryPassword: 'Vhb@12345',
      };
    case 'admin_password_reset':
      return {
        recipientName: 'Phạm Đức Khải',
        username: '523cnt1015',
        personCode: '523CNT1015',
        roleLabel: 'Sinh viên',
        newPassword: 'VhbReset@2027',
        actorName: 'Chuyên viên Phòng QLKH&XB',
      };
    case 'smtp_test':
      return {
        recipientName: 'Quản trị viên Hệ thống',
        targetEmail: 'dovankhoa091@gmail.com',
        smtpHost: 'smtp.gmail.com:587 (STARTTLS)',
      };
    case 'proposal_submitted':
      return {
        recipientName: 'TS. Nguyễn Văn An',
        projectCode: 'DX-CNTT-2027-018',
        projectTitle:
          'Nghiên cứu ứng dụng mô hình ngôn ngữ lớn hỗ trợ tra cứu học liệu số và quy chế đào tạo tại ĐH Victoria Hòa Bình',
        categoryLabel: 'Đề tài NCKH Giảng viên (Cấp Trường)',
        unitName: 'Khoa Công nghệ Thông tin',
        academicYear: '2026-2027',
        proposedBudget: 45_000_000,
        leaderName: 'TS. Nguyễn Văn An',
      };
    case 'proposal_faculty_reviewed':
      return {
        recipientName: 'TS. Nguyễn Văn An',
        decision: variant === 'revision' ? 'revision_requested' : 'approved',
        projectCode: 'DX-CNTT-2027-018',
        projectTitle:
          'Nghiên cứu ứng dụng mô hình ngôn ngữ lớn hỗ trợ tra cứu học liệu số và quy chế đào tạo tại ĐH Victoria Hòa Bình',
        unitName: 'Khoa Công nghệ Thông tin',
        reviewerName: 'Trưởng Khoa Công nghệ Thông tin',
        comment:
          variant === 'revision'
            ? 'Đề nghị bổ sung làm rõ phương pháp đánh giá độ chính xác trên tập dữ liệu tiếng Việt và chi tiết dự toán máy chủ thử nghiệm.'
            : 'Hội đồng Khoa đánh giá cao tính ứng dụng thực tiễn, thống nhất thông qua sơ duyệt và kính chuyển Phòng QLKH&XB thẩm định kinh phí.',
      };
    case 'proposal_office_approved':
      return {
        recipientName: 'TS. Nguyễn Văn An',
        decision: variant === 'revision' ? 'revision_requested' : 'approved',
        projectCode: 'DT-CNTT-2027-018',
        projectTitle:
          'Nghiên cứu ứng dụng mô hình ngôn ngữ lớn hỗ trợ tra cứu học liệu số và quy chế đào tạo tại ĐH Victoria Hòa Bình',
        approvedBudget: 45_000_000,
        officialDecisionNo: '168/QĐ-VHB-QLKH',
        contractNumber: '18/2027/HĐ-KHCN-VHB',
        reviewerName: 'Phòng Quản lý Khoa học và Xuất bản',
        comment:
          variant === 'revision'
            ? 'Đề nghị Chủ nhiệm hoàn thiện lại bảng thuyết minh dự toán theo định mức Thông tư 03/2023/TT-BTC trước khi ký hợp đồng.'
            : 'Phê duyệt giao nhiệm vụ KH&CN cấp Trường năm học 2026–2027. Đề nghị Chủ nhiệm triển khai đúng tiến độ và sản phẩm cam kết.',
      };
    case 'project_accepted_certificate':
      return {
        recipientName: 'TS. Nguyễn Văn An',
        projectCode: 'DT-CNTT-2026-001',
        projectTitle:
          'Nghiên cứu xây dựng nền tảng số hóa và quản lý dữ liệu Khoa học Công nghệ tập trung tại Trường ĐH Victoria Hòa Bình',
        teamMembersText: 'TS. Hoàng Minh Tuấn, ThS. Đặng Thu Trang',
        unitName: 'Khoa Công nghệ Thông tin',
        decisionNumber: '142/QĐ-VHB-QLKH',
        gradeLabel: 'Xuất sắc',
        averageScore: 92.5,
        honorHeading: 'GIẤY KHEN',
        certificateSerial: 'GK-VHB/2026/DTCNTT-001-R9',
        registryBookNo: '001/2026/SĐK-KT&KHCN-CNTT',
      };
    case 'disbursement_review_result':
      return {
        recipientName: 'TS. Nguyễn Văn An',
        decision: variant === 'rejected' ? 'rejected' : 'approved',
        requestCode: 'GN-DT-CNTT-2026-001-D2',
        projectCode: 'DT-CNTT-2026-001',
        projectTitle:
          'Nghiên cứu xây dựng nền tảng số hóa và quản lý dữ liệu Khoa học Công nghệ tập trung tại Trường ĐH Victoria Hòa Bình',
        installmentLabel: 'Đợt 2 – Thanh toán theo báo cáo giữa kỳ (40%)',
        amount: 26_000_000,
        note:
          variant === 'rejected'
            ? 'Thiếu chữ ký xác nhận trên bảng kê chứng từ hóa đơn điện tử đính kèm. Vui lòng bổ sung và gửi lại đơn.'
            : 'Đơn đề nghị thanh toán hợp lệ, đã chuyển bộ phận Tài chính thực hiện lệnh chuyển khoản.',
      };
    case 'disbursement_confirm_request':
      return {
        recipientName: 'TS. Nguyễn Văn An',
        items: [
          {
            requestCode: 'GN-DT-CNTT-2026-001-D2',
            projectCode: 'DT-CNTT-2026-001',
            installmentLabel: 'Đợt 2 – Tạm ứng triển khai thực nghiệm',
            amount: 26_000_000,
            voucherNo: 'UNC-2027-0189',
          },
        ],
      };
    case 'disbursement_discrepancy_alert':
      return {
        recipientName: 'Phòng Quản lý Khoa học và Xuất bản',
        reporterName: 'TS. Nguyễn Văn An',
        requestCode: 'GN-DT-CNTT-2026-001-D2',
        projectCode: 'DT-CNTT-2026-001',
        installmentLabel: 'Đợt 2 – Tạm ứng triển khai thực nghiệm',
        amount: 26_000_000,
        issueNote:
          'Tài khoản thụ hưởng mới nhận được 20.000.000 VNĐ ngày 01/01, nhờ Phòng QLKH&XB kiểm tra lại chứng từ ủy nhiệm chi.',
      };
    case 'deadline_reminder':
      return {
        recipientName: 'PGS.TS. Trần Thị Minh Châu',
        items:
          variant === 'overdue'
            ? [
                {
                  code: 'DT-KTQT-2026-005',
                  title: 'Phát triển chuỗi cung ứng nông sản số tỉnh Hòa Bình',
                  endDateFormatted: '15/12/2026',
                  daysRemaining: -16,
                },
              ]
            : [
                {
                  code: 'DT-KTQT-2026-002',
                  title:
                    'Nghiên cứu mô hình quản trị tài chính số và khởi nghiệp xanh cho sinh viên Trường ĐH Victoria Hòa Bình',
                  endDateFormatted: '15/01/2027',
                  daysRemaining: 14,
                },
              ],
      };
    case 'campus_announcement':
    default:
      return {
        recipientName: 'Quý Thầy/Cô Giảng viên và Sinh viên NCKH',
        badgeText: 'Thông báo Đợt NCKH Toàn trường',
        subjectTitle: 'Thông báo Mở cổng tiếp nhận Thuyết minh Đề tài NCKH Năm học 2026–2027',
        windowName: 'Đợt 1 – Tiếp nhận Đề xuất Đề tài NCKH Năm học 2026–2027',
        deadlineText: '31/03/2027 23:59',
        messageBody:
          'Phòng Quản lý Khoa học và Xuất bản trân trọng thông báo mở cổng tiếp nhận thuyết minh đề xuất Đề tài NCKH Giảng viên và Đề tài NCKH & Khởi nghiệp Sinh viên trực tuyến trên hệ thống VHB IRIS. Đề nghị các Khoa phổ biến tới đội ngũ Giảng viên và Sinh viên đăng ký đúng thời hạn.',
        ctaPath: '/de-tai',
        ctaLabel: 'Đăng nhập & Nộp thuyết minh trực tuyến',
      };
  }
}

/**
 * Render bất kỳ mẫu Email nào trong 13 mẫu chuẩn của VHB IRIS ra `{ subject, text, html, tone }`.
 */
export function renderVhbIrisEmailTemplate(templateKey, rawPayload = {}, settings = {}) {
  const sysName = settings.systemName || env.systemName || 'VHB IRIS';
  const baseUrl = String(
    settings.publicBaseUrl || env.publicBaseUrl || 'https://vhbiris.io.vn'
  ).replace(/\/+$/, '');
  const p = { ...getSamplePayloadForTemplate(templateKey, rawPayload?.variant), ...rawPayload };

  switch (templateKey) {
    // 1. MÃ OTP QUÊN MẬT KHẨU
    case 'password_reset_otp': {
      const otp = String(p.otpCode || '000000');
      const mins = Number(p.expiresInMinutes) || 10;
      const subject = `[${sysName}] Mã xác thực đặt lại mật khẩu: ${otp}`;
      const otpBlockHtml = `
        <div style="margin:18px 0;padding:18px 16px;border-radius:14px;background-color:#EEF1FB;border:1.5px dashed #3447A5;text-align:center;">
          <div style="font-size:11px;text-transform:uppercase;letter-spacing:1.2px;color:#3447A5;font-weight:800;">
            Mã xác thực OTP (06 chữ số)
          </div>
          <div style="margin-top:8px;font-family:Consolas,Menlo,monospace;font-size:32px;font-weight:800;letter-spacing:9px;color:#141B45;">
            ${esc(otp)}
          </div>
          <div style="margin-top:8px;font-size:12px;color:#475569;">
            Thời hạn hiệu lực: <strong>${mins} phút</strong> kể từ thời điểm gửi thư
          </div>
        </div>`;

      const html = renderVhbIrisEmailShell({
        tone: 'indigo',
        categoryBadge: 'Bảo mật Tài khoản · Mã OTP',
        heading: 'Xác thực Yêu cầu Đặt lại Mật khẩu',
        recipientName: p.recipientName || p.username,
        introHtml: `<p style="margin:0;">Hệ thống <strong>${esc(sysName)}</strong> vừa nhận được yêu cầu khôi phục mật khẩu cho tài khoản <strong>${esc(p.username)}</strong>${p.identifierLabel ? ` (Mã định danh: <strong>${esc(p.identifierLabel)}</strong>)` : ''}. Vui lòng nhập mã OTP dưới đây trên màn hình đặt lại mật khẩu:</p>`,
        bodyHtml: otpBlockHtml,
        calloutHtml:
          '<strong>Lưu ý an toàn bảo mật:</strong> Tuyệt đối không chia sẻ mã OTP này cho bất kỳ ai. Nếu bạn không thực hiện yêu cầu trên, vui lòng bỏ qua thư này — tài khoản của bạn vẫn an toàn.',
        ctaLabel: 'Mở trang Đăng nhập VHB IRIS',
        ctaUrl: `${baseUrl}/dang-nhap`,
        settings,
      });

      const text = [
        `Kính gửi ${p.recipientName || p.username},`,
        `Hệ thống ${sysName} nhận được yêu cầu đặt lại mật khẩu cho tài khoản "${p.username}".`,
        `Mã xác thực OTP của bạn là: ${otp} (hiệu lực ${mins} phút).`,
        `Nếu bạn không yêu cầu, vui lòng bỏ qua email này.`,
      ].join('\n');
      return { subject, text, html, tone: 'indigo' };
    }

    // 2. CẤP MỚI TÀI KHOẢN ĐĂNG NHẬP
    case 'account_provisioned': {
      const subject = `[${sysName}] Thông báo cấp tài khoản truy cập Hệ thống Quản lý KH&CN`;
      const html = renderVhbIrisEmailShell({
        tone: 'emerald',
        categoryBadge: 'Cấp mới Tài khoản Hệ thống',
        heading: 'Tài khoản VHB IRIS của bạn đã sẵn sàng',
        recipientName: p.recipientName,
        introHtml: `<p style="margin:0;">Nhà trường đã khởi tạo tài khoản truy cập cổng <strong>${esc(sysName)}</strong> để phục vụ đăng ký đề tài, quản lý công trình khoa học và đối soát kinh phí trực tuyến:</p>`,
        infoRows: [
          { label: 'Họ và tên', value: p.recipientName },
          { label: 'Tên đăng nhập', value: p.username, mono: true, highlightColor: '#1C2766' },
          ...(p.personCode
            ? [{ label: 'Mã Giảng viên / Sinh viên', value: p.personCode, mono: true }]
            : []),
          ...(p.roleLabel ? [{ label: 'Vai trò hệ thống', value: p.roleLabel }] : []),
          ...(p.unitName ? [{ label: 'Đơn vị trực thuộc', value: p.unitName }] : []),
          {
            label: 'Mật khẩu khởi tạo',
            value: p.temporaryPassword || 'Vhb@12345',
            mono: true,
            highlightColor: '#059669',
          },
        ],
        calloutHtml:
          'Bạn có thể đăng nhập bằng <strong>Email</strong>, <strong>Tên đăng nhập</strong> hoặc chính <strong>Mã GV / Mã SV</strong> của mình. Khuyến nghị đổi mật khẩu cá nhân ngay sau lần đăng nhập đầu tiên.',
        ctaLabel: 'Đăng nhập Hệ thống VHB IRIS',
        ctaUrl: `${baseUrl}/dang-nhap`,
        settings,
      });
      const text = [
        `Kính gửi ${p.recipientName},`,
        `Tài khoản ${sysName} của bạn đã được kích hoạt.`,
        `- Tên đăng nhập: ${p.username}${p.personCode ? ` (hoặc Mã số: ${p.personCode})` : ''}`,
        `- Mật khẩu khởi tạo: ${p.temporaryPassword || 'Vhb@12345'}`,
        `Đăng nhập tại: ${baseUrl}/dang-nhap`,
      ].join('\n');
      return { subject, text, html, tone: 'emerald' };
    }

    // 3. ADMIN / CHUYÊN VIÊN HỖ TRỢ ĐẶT LẠI MẬT KHẨU
    case 'admin_password_reset': {
      const subject = `[${sysName}] Thông báo mật khẩu đăng nhập mới của tài khoản ${p.personCode || p.username}`;
      const html = renderVhbIrisEmailShell({
        tone: 'emerald',
        categoryBadge: 'Hỗ trợ Cấp lại Mật khẩu',
        heading: 'Mật khẩu Tài khoản của bạn đã được Đặt lại',
        recipientName: p.recipientName,
        introHtml: `<p style="margin:0;">Theo yêu cầu hỗ trợ tài khoản, <strong>${esc(p.actorName || 'Phòng Quản lý Khoa học & Xuất bản')}</strong> đã mở khóa và cấp mật khẩu đăng nhập mới cho tài khoản của bạn trên hệ thống <strong>${esc(sysName)}</strong>:</p>`,
        infoRows: [
          { label: 'Tên đăng nhập', value: p.username, mono: true },
          ...(p.personCode ? [{ label: 'Mã số định danh', value: p.personCode, mono: true }] : []),
          {
            label: 'Mật khẩu mới vừa cấp',
            value: p.newPassword,
            mono: true,
            highlightColor: '#059669',
          },
        ],
        calloutHtml:
          'Các phiên đăng nhập cũ trên thiết bị khác đã được tự động thu hồi để bảo vệ an toàn tài khoản. Vui lòng đăng nhập và đổi sang mật khẩu cá nhân của riêng bạn.',
        ctaLabel: 'Đăng nhập & Đổi mật khẩu',
        ctaUrl: `${baseUrl}/dang-nhap`,
        settings,
      });
      const text = [
        `Kính gửi ${p.recipientName},`,
        `${p.actorName || 'Phòng QLKH&XB'} đã đặt lại mật khẩu cho tài khoản "${p.username}".`,
        `Mật khẩu mới: ${p.newPassword}`,
        `Đăng nhập tại: ${baseUrl}/dang-nhap`,
      ].join('\n');
      return { subject, text, html, tone: 'emerald' };
    }

    // 4. KIỂM TRA KẾT NỐI SMTP
    case 'smtp_test': {
      const nowStr = new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
      const subject = `[${sysName}] Xác nhận Kết nối Dịch vụ Email Thông báo Thành công`;
      const html = renderVhbIrisEmailShell({
        tone: 'indigo',
        categoryBadge: 'Chẩn đoán Hạ tầng Email · SMTP OK',
        heading: 'Kết nối Dịch vụ Email VHB IRIS Hoạt động Thông suốt',
        recipientName: p.recipientName || 'Quản trị viên Hệ thống',
        introHtml: `<p style="margin:0;">Xin chúc mừng! Máy chủ gửi thư điện tử của hệ thống <strong>${esc(sysName)}</strong> đã xác thực TLS/SMTP thành công và sẵn sàng chuyển phát các biểu mẫu thông báo tự động theo cấu hình Thanh trượt của Quản trị viên.</p>`,
        infoRows: [
          { label: 'Tên định danh hệ thống', value: sysName },
          { label: 'Tên miền chính thức', value: baseUrl, mono: true, highlightColor: '#1C2766' },
          ...(p.targetEmail ? [{ label: 'Hộp thư nhận kiểm thử', value: p.targetEmail, mono: true }] : []),
          ...(p.smtpHost ? [{ label: 'Kênh chuyển phát', value: p.smtpHost, mono: true }] : []),
          { label: 'Thời điểm kiểm tra (GMT+7)', value: nowStr },
        ],
        calloutHtml:
          'Bạn có thể mở mục <strong>Trung tâm Email &amp; Mẫu thư</strong> trong Không gian Điều hành Admin để xem trước toàn bộ 13 mẫu Email và bật/tắt thanh trượt giới hạn số lượng thư gửi đi.',
        ctaLabel: 'Mở Trung tâm Điều hành VHB IRIS',
        ctaUrl: `${baseUrl}/he-thong?tab=emails`,
        settings,
      });
      const text = `Kết nối dịch vụ Email ${sysName} (${baseUrl}) thành công lúc ${nowStr}.`;
      return { subject, text, html, tone: 'indigo' };
    }

    // 5. XÁC NHẬN GỬI THUYẾT MINH ĐỀ XUẤT MỚI
    case 'proposal_submitted': {
      const isForDean = Boolean(p.isForFacultyLeader);
      const subject = isForDean
        ? `[${sysName}] Có thuyết minh đề xuất mới chờ Khoa sơ duyệt (${p.projectCode})`
        : `[${sysName}] Đã tiếp nhận thuyết minh đề xuất đề tài ${p.projectCode}`;
      const html = renderVhbIrisEmailShell({
        tone: 'indigo',
        categoryBadge: isForDean ? 'Chờ Lãnh đạo Khoa Sơ duyệt' : 'Tiếp nhận Hồ sơ Đề xuất',
        heading: isForDean
          ? `Đề xuất Đề tài mới chờ Sơ duyệt Cấp Khoa (${p.projectCode})`
          : `Gửi Thuyết minh Đề xuất Thành công (${p.projectCode})`,
        recipientName: p.recipientName,
        introHtml: isForDean
          ? `<p style="margin:0;">Hệ thống vừa ghi nhận một hồ sơ thuyết minh đề xuất mới thuộc <strong>${esc(p.unitName || 'Khoa')}</strong> đang chờ Thầy/Cô xem xét sơ duyệt cấp Khoa:</p>`
          : `<p style="margin:0;">Hệ thống <strong>${esc(sysName)}</strong> xác nhận đã tiếp nhận hồ sơ thuyết minh đề xuất của Thầy/Cô/Nhóm nghiên cứu và chuyển tới Lãnh đạo Khoa để sơ duyệt:</p>`,
        infoRows: [
          { label: 'Mã hồ sơ đề xuất', value: p.projectCode, mono: true, highlightColor: '#1C2766' },
          { label: 'Tên đề tài đăng ký', value: p.projectTitle },
          ...(p.leaderName ? [{ label: 'Chủ nhiệm đăng ký', value: p.leaderName }] : []),
          ...(p.categoryLabel ? [{ label: 'Phân nhóm / Cấp đề tài', value: p.categoryLabel }] : []),
          ...(p.unitName ? [{ label: 'Đơn vị sơ duyệt', value: p.unitName }] : []),
          ...(p.academicYear ? [{ label: 'Năm học', value: p.academicYear }] : []),
          ...(Number(p.proposedBudget) > 0
            ? [{ label: 'Kinh phí đề xuất', value: fmtVnd(p.proposedBudget), highlightColor: '#059669' }]
            : []),
        ],
        calloutHtml: isForDean
          ? 'Đề nghị Lãnh đạo Khoa truy cập hệ thống để xem nội dung thuyết minh, tệp minh chứng đính kèm và cho ý kiến sơ duyệt.'
          : 'Trạng thái hiện tại: <strong>Bước 1/3 – Chờ Lãnh đạo Khoa sơ duyệt</strong>. Hệ thống sẽ tự động gửi thông báo ngay khi có kết quả xét duyệt.',
        ctaLabel: isForDean ? 'Mở Hồ sơ & Sơ duyệt Cấp Khoa' : 'Theo dõi Tiến độ Xét duyệt',
        ctaUrl: `${baseUrl}${p.modulePath || '/de-tai'}`,
        settings,
      });
      const text = [
        `Kính gửi ${p.recipientName},`,
        `Hồ sơ thuyết minh [${p.projectCode}] "${p.projectTitle}" đã được ghi nhận trên hệ thống ${sysName}.`,
        `Truy cập theo dõi tại: ${baseUrl}${p.modulePath || '/de-tai'}`,
      ].join('\n');
      return { subject, text, html, tone: 'indigo' };
    }

    // 6. KẾT QUẢ SƠ DUYỆT CẤP KHOA
    case 'proposal_faculty_reviewed': {
      const approved = p.decision === 'approved';
      const tone = approved ? 'emerald' : 'amber';
      const subject = approved
        ? `[${sysName}] Đề xuất ${p.projectCode} đã được Khoa thông qua sơ duyệt`
        : `[${sysName}] Đề nghị chỉnh sửa, bổ sung thuyết minh đề xuất ${p.projectCode}`;
      const html = renderVhbIrisEmailShell({
        tone,
        categoryBadge: approved
          ? 'Bước 2/3 · Đã qua Sơ duyệt Cấp Khoa'
          : 'Yêu cầu Hoàn thiện Thuyết minh',
        heading: approved
          ? `Hội đồng Khoa đã Thông qua Sơ duyệt Đề xuất ${p.projectCode}`
          : `Đề nghị Bổ sung / Chỉnh sửa Thuyết minh ${p.projectCode}`,
        recipientName: p.recipientName,
        introHtml: approved
          ? `<p style="margin:0;">Hồ sơ thuyết minh đề xuất của Thầy/Cô/Nhóm đã được Lãnh đạo Khoa thông qua vòng sơ duyệt và chuyển lên <strong>Phòng Quản lý Khoa học &amp; Xuất bản</strong> thẩm định phê duyệt cấp Trường.</p>`
          : `<p style="margin:0;">Sau khi rà soát chuyên môn cấp Khoa, Lãnh đạo Khoa đề nghị Chủ nhiệm đề tài chỉnh sửa, bổ sung một số nội dung trước khi trình cấp Trường:</p>`,
        infoRows: [
          { label: 'Mã hồ sơ', value: p.projectCode, mono: true, highlightColor: '#1C2766' },
          { label: 'Tên đề tài', value: p.projectTitle },
          ...(p.unitName ? [{ label: 'Đơn vị sơ duyệt', value: p.unitName }] : []),
          ...(p.reviewerName ? [{ label: 'Người duyệt', value: p.reviewerName }] : []),
          {
            label: 'Kết luận cấp Khoa',
            value: approved ? 'Thông qua – Chuyển Phòng QLKH&XB' : 'Đề nghị chỉnh sửa bổ sung',
            highlightColor: approved ? '#059669' : '#B45309',
          },
        ],
        calloutHtml: `<strong>Ý kiến nhận xét của Khoa:</strong><br/>${esc(p.comment || '—')}`,
        ctaLabel: approved ? 'Xem Hồ sơ Đề tài trên VHB IRIS' : 'Cập nhật & Gửi lại Thuyết minh',
        ctaUrl: `${baseUrl}${p.modulePath || '/de-tai'}`,
        settings,
      });
      const text = [
        `Kính gửi ${p.recipientName},`,
        `Kết quả sơ duyệt cấp Khoa cho đề xuất [${p.projectCode}] "${p.projectTitle}": ${approved ? 'THÔNG QUA' : 'YÊU CẦU CHỈNH SỬA'}.`,
        `Nhận xét: ${p.comment || ''}`,
        `Chi tiết tại: ${baseUrl}${p.modulePath || '/de-tai'}`,
      ].join('\n');
      return { subject, text, html, tone };
    }

    // 7. QUYẾT ĐỊNH PHÊ DUYỆT CHÍNH THỨC CẤP TRƯỜNG
    case 'proposal_office_approved': {
      const approved = p.decision === 'approved';
      const tone = approved ? 'emerald' : 'amber';
      const subject = approved
        ? `[${sysName}] Quyết định phê duyệt chính thức thực hiện đề tài ${p.projectCode}`
        : `[${sysName}] Yêu cầu hoàn thiện hồ sơ thuyết minh đề tài ${p.projectCode}`;
      const html = renderVhbIrisEmailShell({
        tone,
        categoryBadge: approved
          ? 'Bước 3/3 · Phê duyệt Chính thức Cấp Trường'
          : 'Phòng QLKH&XB Đề nghị Bổ sung',
        heading: approved
          ? `Chúc mừng! Đề tài ${p.projectCode} đã được Phê duyệt Giao thực hiện`
          : `Đề nghị Hoàn thiện Thuyết minh & Dự toán Đề tài ${p.projectCode}`,
        recipientName: p.recipientName,
        introHtml: approved
          ? `<p style="margin:0;">Phòng Quản lý Khoa học và Xuất bản trân trọng thông báo: Đề tài nghiên cứu khoa học của Thầy/Cô/Nhóm đã được <strong>phê duyệt chính thức</strong> để triển khai thực hiện:</p>`
          : `<p style="margin:0;">Phòng Quản lý Khoa học và Xuất bản đề nghị Chủ nhiệm rà soát và bổ sung thêm thông tin cho hồ sơ đề tài trước khi ban hành Quyết định giao nhiệm vụ:</p>`,
        infoRows: [
          { label: 'Mã số đề tài', value: p.projectCode, mono: true, highlightColor: '#1C2766' },
          { label: 'Tên đề tài', value: p.projectTitle },
          ...(approved && p.officialDecisionNo
            ? [{ label: 'Số Quyết định phê duyệt', value: p.officialDecisionNo, mono: true }]
            : []),
          ...(approved && p.contractNumber
            ? [{ label: 'Số Hợp đồng KH&CN', value: p.contractNumber, mono: true }]
            : []),
          ...(approved
            ? [
                {
                  label: 'Kinh phí phê duyệt',
                  value: fmtVnd(p.approvedBudget || 0),
                  highlightColor: '#059669',
                },
              ]
            : []),
        ],
        calloutHtml: `<strong>Ý kiến của Phòng QLKH&amp;XB:</strong><br/>${esc(p.comment || '—')}`,
        ctaLabel: approved ? 'Mở Không gian Triển khai Đề tài' : 'Mở Hồ sơ để Chỉnh sửa',
        ctaUrl: `${baseUrl}${p.modulePath || '/de-tai'}`,
        settings,
      });
      const text = [
        `Kính gửi ${p.recipientName},`,
        `Đề tài [${p.projectCode}] "${p.projectTitle}": ${approved ? `ĐÃ PHÊ DUYỆT CHÍNH THỨC (Kinh phí: ${fmtVnd(p.approvedBudget)})` : 'YÊU CẦU HOÀN THIỆN BỔ SUNG'}.`,
        `Nhận xét: ${p.comment || ''}`,
        `Truy cập tại: ${baseUrl}${p.modulePath || '/de-tai'}`,
      ].join('\n');
      return { subject, text, html, tone };
    }

    // 8. NGHIỆM THU THÀNH CÔNG & CẤP GIẤY KHEN ĐIỆN TỬ (QR)
    case 'project_accepted_certificate': {
      const honor = p.honorHeading || 'GIẤY KHEN';
      const verifyLink = `${baseUrl}/xac-thuc/${encodeURIComponent(p.certificateSerial || p.projectCode)}`;
      const subject = `[${sysName}] Chúc mừng nghiệm thu thành công & cấp ${honor} điện tử (${p.projectCode})`;
      const html = renderVhbIrisEmailShell({
        tone: 'emerald',
        categoryBadge: `Nghiệm thu Chính thức · Cấp ${honor}`,
        heading: `Chúc mừng Đề tài ${p.projectCode} Hoàn thành Nghiệm thu`,
        recipientName: p.recipientName,
        introHtml: `<p style="margin:0;">Nhà trường trân trọng chúc mừng Chủ nhiệm và các thành viên thực hiện đề tài đã hoàn thành bảo vệ nghiệm thu và được ghi nhận vào <strong>Sổ gốc Khen thưởng &amp; KH&amp;CN Điện tử</strong>:</p>`,
        infoRows: [
          { label: 'Mã đề tài', value: p.projectCode, mono: true },
          { label: 'Tên công trình', value: p.projectTitle },
          ...(p.teamMembersText ? [{ label: 'Thành viên đề tài', value: p.teamMembersText }] : []),
          ...(p.gradeLabel
            ? [
                {
                  label: 'Kết quả Hội đồng nghiệm thu',
                  value: `${p.gradeLabel}${p.averageScore !== null && p.averageScore !== undefined ? ` (${p.averageScore}/100 điểm)` : ''}`,
                  highlightColor: '#059669',
                },
              ]
            : []),
          ...(p.decisionNumber
            ? [{ label: 'Quyết định công nhận số', value: p.decisionNumber, mono: true }]
            : []),
          ...(p.certificateSerial
            ? [
                {
                  label: `Số hiệu ${honor}`,
                  value: p.certificateSerial,
                  mono: true,
                  highlightColor: '#991B1B',
                },
              ]
            : []),
          ...(p.registryBookNo
            ? [{ label: 'Số vào sổ gốc', value: p.registryBookNo, mono: true }]
            : []),
        ],
        calloutHtml: `Thầy/Cô và các thành viên có thể mở đường dẫn dưới đây để xem trực tiếp, chia sẻ Mã QR xác thực hoặc bấm <strong>In ${esc(honor)} Khổ Ngang A4 (297&times;210mm)</strong> đóng khung lưu niệm.`,
        ctaLabel: `Xem & In ${honor} A4 Trực tuyến`,
        ctaUrl: verifyLink,
        settings,
      });
      const text = [
        `Kính gửi ${p.recipientName},`,
        `Chúc mừng đề tài [${p.projectCode}] "${p.projectTitle}" đã hoàn thành nghiệm thu (${p.gradeLabel || 'Đạt'}).`,
        `Số hiệu ${honor}: ${p.certificateSerial || p.projectCode}`,
        `Xem & In ${honor} A4 tại: ${verifyLink}`,
      ].join('\n');
      return { subject, text, html, tone: 'emerald' };
    }

    // 9. KẾT QUẢ DUYỆT / TỪ CHỐI ĐƠN ĐỀ NGHỊ CHI PHÍ
    case 'disbursement_review_result': {
      const rejected = p.decision === 'rejected';
      const tone = rejected ? 'rose' : 'emerald';
      const subject = rejected
        ? `[${sysName}] Đơn đề nghị giải ngân ${p.requestCode} cần bổ sung / bị từ chối`
        : `[${sysName}] Đơn đề nghị giải ngân ${p.requestCode} đã được phê duyệt`;
      const html = renderVhbIrisEmailShell({
        tone,
        categoryBadge: rejected ? 'Từ chối Đơn Chi phí' : 'Phê duyệt Đơn Chi phí',
        heading: rejected
          ? `Đơn Đề nghị Giải ngân ${p.requestCode} Chưa được Chấp thuận`
          : `Đơn Đề nghị Giải ngân ${p.requestCode} Đã được Phê duyệt`,
        recipientName: p.recipientName,
        introHtml: rejected
          ? `<p style="margin:0;">Phòng Quản lý Khoa học và Xuất bản thông báo đơn đề nghị chi trả dưới đây tạm thời bị từ chối (hạn mức dự toán đã được hoàn lại cho đề tài):</p>`
          : `<p style="margin:0;">Đơn đề nghị thanh toán kinh phí của đề tài đã được phê duyệt và chuyển sang bước thực hiện lệnh chi:</p>`,
        infoRows: [
          { label: 'Mã phiếu đề nghị', value: p.requestCode, mono: true, highlightColor: '#1C2766' },
          { label: 'Mã đề tài', value: `${p.projectCode}${p.projectTitle ? ` – ${p.projectTitle}` : ''}` },
          { label: 'Đợt thanh toán', value: p.installmentLabel },
          {
            label: 'Số tiền đề nghị',
            value: fmtVnd(p.amount),
            highlightColor: rejected ? '#DC2626' : '#059669',
          },
        ],
        calloutHtml: `<strong>${rejected ? 'Lý do từ chối / Yêu cầu bổ sung' : 'Ghi chú xử lý'}:</strong><br/>${esc(p.note || '—')}`,
        ctaLabel: 'Mở Sổ Giải ngân Đề tài',
        ctaUrl: `${baseUrl}${p.modulePath || '/de-tai'}`,
        settings,
      });
      const text = [
        `Kính gửi ${p.recipientName},`,
        `Đơn giải ngân [${p.requestCode}] (${fmtVnd(p.amount)}) của đề tài ${p.projectCode}: ${rejected ? 'TỪ CHỐI' : 'ĐÃ PHÊ DUYỆT'}.`,
        `Ghi chú: ${p.note || ''}`,
      ].join('\n');
      return { subject, text, html, tone };
    }

    // 10. ĐÃ CHUYỂN KHOẢN (PHÍA 1) & ĐỀ NGHỊ XÁC NHẬN NHẬN TIỀN (PHÍA 2)
    case 'disbursement_confirm_request': {
      const items = Array.isArray(p.items) && p.items.length > 0 ? p.items : [];
      const rowsHtml = items
        .map(
          (it) => `
          <tr>
            <td style="padding:9px 11px;border:1px solid #DCE4F5;font-family:Consolas,monospace;font-weight:700;color:#1C2766;">${esc(it.requestCode)}</td>
            <td style="padding:9px 11px;border:1px solid #DCE4F5;"><strong>${esc(it.projectCode)}</strong> – ${esc(it.installmentLabel)}${it.voucherNo ? `<div style="font-size:11px;color:#64748B;">Chứng từ: ${esc(it.voucherNo)}</div>` : ''}</td>
            <td style="padding:9px 11px;border:1px solid #DCE4F5;text-align:right;font-weight:800;color:#059669;white-space:nowrap;">${esc(fmtVnd(it.amount))}</td>
          </tr>`
        )
        .join('');

      const tableHtml = `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:12.5px;margin:14px 0;">
          <thead>
            <tr style="background-color:#EEF1FB;color:#141B45;">
              <th style="padding:9px 11px;border:1px solid #DCE4F5;text-align:left;">Mã phiếu chi</th>
              <th style="padding:9px 11px;border:1px solid #DCE4F5;text-align:left;">Đề tài &amp; Đợt giải ngân</th>
              <th style="padding:9px 11px;border:1px solid #DCE4F5;text-align:right;">Số tiền chuyển</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>`;

      const subject = `[${sysName}] Đề nghị xác nhận đã nhận kinh phí giải ngân (${items.length} đợt chi)`;
      const html = renderVhbIrisEmailShell({
        tone: 'emerald',
        categoryBadge: 'Đối soát Giải ngân 2 Phía · Chờ Xác nhận Phía 2',
        heading: 'Đề nghị Xác nhận Đã nhận Kinh phí Giải ngân NCKH',
        recipientName: p.recipientName || 'Chủ nhiệm đề tài',
        introHtml: `<p style="margin:0;">Nhà trường đã hoàn tất chuyển kinh phí (<strong>Phía 1</strong>) cho <strong>${items.length}</strong> đợt chi dưới đây. Để khép kín chứng từ quyết toán theo Thông tư 03/2023/TT-BTC, kính đề nghị người thụ hưởng thực hiện xác nhận đối ứng (<strong>Phía 2</strong>):</p>`,
        bodyHtml: tableHtml,
        calloutHtml:
          'Vui lòng đăng nhập hệ thống và bấm <strong>“Xác nhận đã nhận đủ tiền”</strong> (hoặc bấm <em>“Phản hồi sai lệch”</em> nếu số tiền thực nhận chưa khớp để Phòng QLKH&amp;XB kiểm tra ngay).',
        ctaLabel: 'Đăng nhập & Xác nhận Nhận kinh phí',
        ctaUrl: `${baseUrl}${p.modulePath || '/de-tai'}`,
        settings,
      });
      const text = [
        `Kính gửi ${p.recipientName || 'Chủ nhiệm đề tài'},`,
        `Nhà trường đã chuyển khoản ${items.length} đợt kinh phí NCKH:`,
        ...items.map((it) => `- [${it.requestCode}] ${it.projectCode} (${it.installmentLabel}): ${fmtVnd(it.amount)}`),
        `Vui lòng đăng nhập ${baseUrl} để xác nhận đã nhận tiền.`,
      ].join('\n');
      return { subject, text, html, tone: 'emerald' };
    }

    // 11. CẢNH BÁO SAI LỆCH SỐ TIỀN GIẢI NGÂN
    case 'disbursement_discrepancy_alert': {
      const subject = `[${sysName} - KHẨN] Cảnh báo phản hồi sai lệch giải ngân phiếu ${p.requestCode}`;
      const html = renderVhbIrisEmailShell({
        tone: 'rose',
        categoryBadge: 'Cảnh báo Đối soát Tài chính Khẩn',
        heading: `Phản hồi Sai lệch Kinh phí trên Phiếu ${p.requestCode}`,
        recipientName: p.recipientName || 'Bộ phận Thường trực Phòng QLKH&XB',
        introHtml: `<p style="margin:0;">Người thụ hưởng <strong>${esc(p.reporterName)}</strong> vừa gửi cảnh báo đối soát trên đợt giải ngân đang chờ xác nhận Phía 2:</p>`,
        infoRows: [
          { label: 'Mã phiếu chi', value: p.requestCode, mono: true, highlightColor: '#991B1B' },
          { label: 'Mã đề tài', value: p.projectCode, mono: true },
          { label: 'Đợt giải ngân', value: p.installmentLabel },
          { label: 'Số tiền ghi trên lệnh chi', value: fmtVnd(p.amount) },
          { label: 'Người gửi phản hồi', value: p.reporterName },
        ],
        calloutHtml: `<strong>Nội dung phản hồi từ người nhận:</strong><br/>“${esc(p.issueNote)}”`,
        ctaLabel: 'Mở Bảng Đối soát Giải ngân',
        ctaUrl: `${baseUrl}/de-tai`,
        settings,
      });
      const text = `Cảnh báo sai lệch giải ngân [${p.requestCode}] (${p.projectCode}) từ ${p.reporterName}: "${p.issueNote}"`;
      return { subject, text, html, tone: 'rose' };
    }

    // 12. NHẮC TIẾN ĐỘ SẮP ĐẾN HẠN / QUÁ HẠN NGHIỆM THU
    case 'deadline_reminder': {
      const items = Array.isArray(p.items) && p.items.length > 0 ? p.items : [];
      const hasOverdue = items.some((it) => Number(it.daysRemaining) < 0);
      const tone = hasOverdue ? 'rose' : 'amber';

      const rowsHtml = items
        .map((it) => {
          const days = Number(it.daysRemaining || 0);
          const badgeText =
            days < 0
              ? `Quá hạn ${Math.abs(days)} ngày`
              : days === 0
                ? 'Đến hạn hôm nay'
                : `Còn ${days} ngày`;
          const badgeColor = days < 0 ? '#DC2626' : '#B45309';
          return `
            <tr>
              <td style="padding:9px 10px;border:1px solid #DCE4F5;font-family:Consolas,monospace;font-weight:700;color:#1C2766;">${esc(it.code)}</td>
              <td style="padding:9px 10px;border:1px solid #DCE4F5;">${esc(it.title)}</td>
              <td style="padding:9px 10px;border:1px solid #DCE4F5;text-align:center;white-space:nowrap;">${esc(it.endDateFormatted)}</td>
              <td style="padding:9px 10px;border:1px solid #DCE4F5;text-align:center;font-weight:800;color:${badgeColor};white-space:nowrap;">${esc(badgeText)}</td>
            </tr>`;
        })
        .join('');

      const tableHtml = `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:12.5px;margin:14px 0;">
          <thead>
            <tr style="background-color:#EEF1FB;color:#141B45;">
              <th style="padding:9px 10px;border:1px solid #DCE4F5;text-align:left;">Mã hồ sơ</th>
              <th style="padding:9px 10px;border:1px solid #DCE4F5;text-align:left;">Tên đề tài / Giáo trình</th>
              <th style="padding:9px 10px;border:1px solid #DCE4F5;text-align:center;">Hạn nghiệm thu</th>
              <th style="padding:9px 10px;border:1px solid #DCE4F5;text-align:center;">Tình trạng</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>`;

      const subject = `[${sysName}] ${hasOverdue ? 'Cảnh báo quá hạn' : 'Nhắc tiến độ'} nghiệm thu (${items.length} hồ sơ cần xử lý)`;
      const html = renderVhbIrisEmailShell({
        tone,
        categoryBadge: hasOverdue
          ? 'Cảnh báo Hồ sơ Quá hạn Nghiệm thu'
          : 'Nhắc Tiến độ Nghiệm thu KH&CN',
        heading: hasOverdue
          ? 'Đề nghị Hoàn tất Hồ sơ Đã Quá hạn Nghiệm thu'
          : 'Thông báo Nhắc Tiến độ Nghiệm thu Hồ sơ KH&CN',
        recipientName: p.recipientName || 'Thầy/Cô / Anh/Chị',
        introHtml: `<p style="margin:0;">Hệ thống <strong>${esc(sysName)}</strong> ghi nhận <strong>${items.length}</strong> hồ sơ do Thầy/Cô/Nhóm phụ trách đang ${hasOverdue ? 'quá hạn hoặc ' : ''}sắp đến mốc nghiệm thu theo kế hoạch:</p>`,
        bodyHtml: tableHtml,
        calloutHtml:
          'Đề nghị Chủ nhiệm đề tài / Chủ biên truy cập hệ thống để tải lên Báo cáo tổng kết, sản phẩm minh chứng hoặc nộp đơn xin gia hạn tiến độ đúng quy chế.',
        ctaLabel: 'Cập nhật Hồ sơ Nghiệm thu',
        ctaUrl: `${baseUrl}/de-tai`,
        settings,
      });
      const text = [
        `Kính gửi ${p.recipientName || 'Thầy/Cô'},`,
        `Hệ thống ${sysName} thông báo ${items.length} hồ sơ sắp đến hạn/quá hạn nghiệm thu:`,
        ...items.map((it) => `- [${it.code}] ${it.title} (Hạn: ${it.endDateFormatted})`),
        `Truy cập cập nhật tại: ${baseUrl}`,
      ].join('\n');
      return { subject, text, html, tone };
    }

    // 13. THÔNG BÁO ĐỢT NCKH / CÔNG VĂN TOÀN TRƯỜNG
    case 'campus_announcement':
    default: {
      const tone = ['indigo', 'emerald', 'amber', 'rose'].includes(p.tone) ? p.tone : 'indigo';
      const subject = `[${sysName}] ${p.subjectTitle || 'Thông báo từ Phòng Quản lý Khoa học và Xuất bản'}`;
      const formattedMessage = esc(p.messageBody || '').replace(/\n/g, '<br/>');
      const html = renderVhbIrisEmailShell({
        tone,
        categoryBadge: p.badgeText || 'Thông báo Điều hành KH&CN',
        heading: p.subjectTitle || 'Thông báo Hoạt động Khoa học & Công nghệ',
        recipientName: p.recipientName || 'Quý Thầy/Cô và Sinh viên',
        introHtml: `<div style="margin:0;">${formattedMessage}</div>`,
        infoRows: [
          ...(p.windowName ? [{ label: 'Đợt triển khai', value: p.windowName }] : []),
          ...(p.deadlineText
            ? [{ label: 'Thời hạn tiếp nhận', value: p.deadlineText, highlightColor: '#B45309' }]
            : []),
          ...(p.scopeLabel ? [{ label: 'Phạm vi áp dụng', value: p.scopeLabel }] : []),
        ],
        ctaLabel: p.ctaLabel || 'Truy cập Cổng VHB IRIS',
        ctaUrl: p.ctaUrl || `${baseUrl}${p.ctaPath || '/'}`,
        settings,
      });
      const text = [
        `Kính gửi ${p.recipientName || 'Quý Thầy/Cô và Sinh viên'},`,
        '',
        p.messageBody || '',
        p.deadlineText ? `Thời hạn: ${p.deadlineText}` : '',
        `Truy cập tại: ${baseUrl}`,
      ]
        .filter(Boolean)
        .join('\n');
      return { subject, text, html, tone };
    }
  }
}
