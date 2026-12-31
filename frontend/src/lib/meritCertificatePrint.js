import { buildOfficialCertificateMeta } from './certificateSerial.js';
import { buildQrSvgMarkup } from './qrSvg.js';

function escapeHtml(raw = '') {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Sinh mã HTML chuẩn in Khổ Ngang A4 (A4 Landscape) & xuất Word cho Tờ Giấy khen / Giấy chứng nhận NCKH
 * có khung viền hoa văn vàng kim kép, Quốc hiệu, Huy chương sao vàng, Số hiệu Giấy khen, Số vào sổ, Mã QR và Dấu chứng thực đỏ.
 */
export function buildPrintableMeritCertificateHtml({
  code = '',
  title = '',
  titleEn = '',
  unitName = 'Trường Đại học Victoria Hòa Bình',
  schoolName = 'Trường Đại học Victoria Hòa Bình',
  academicYear = '2026-2027',
  leaderLabel = 'Chủ nhiệm đề tài',
  leaderName = '',
  identifierExtra = '',
  coContributors = [],
  supervisors = [],
  decisionNumber = '',
  gradeCode = '',
  gradeLabel = '',
  averageScore = null,
  awardsText = '',
  categoryKey = 'lecturer_project',
  certificateMeta = null,
  verifyOrigin = '',
  issueDate = new Date(),
} = {}) {
  const meta =
    certificateMeta ||
    buildOfficialCertificateMeta({
      code,
      academicYear,
      gradeCode,
      gradeLabel,
      awardsText,
      categoryKey,
    });

  const origin =
    verifyOrigin ||
    (typeof window !== 'undefined' ? window.location.origin : 'https://vhbiris.io.vn');
  const verifyUrl = `${origin}/xac-thuc/${encodeURIComponent(meta.certificateSerial)}`;
  const qrSvg = buildQrSvgMarkup(verifyUrl, 86);

  const dt = issueDate instanceof Date && !Number.isNaN(issueDate.getTime()) ? issueDate : new Date();
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();

  const decisionText = decisionNumber || `${code}/QĐ-VHB-QLKH`;

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(meta.honorHeading)}_${escapeHtml(code)}</title>
  <style>
    @page { size: A4 landscape; margin: 10mm 12mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      background: #FFFDF7;
      font-family: "Times New Roman", Georgia, serif;
      color: #1E293B;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .cert-sheet {
      position: relative;
      width: 100%;
      min-height: 186mm;
      background: linear-gradient(135deg, #FFFDF8 0%, #FDF6E2 50%, #FFFDF8 100%);
      border: 4px solid #B8860B;
      padding: 6px;
    }
    .cert-frame-mid {
      border: 1.5px solid #1C2766;
      padding: 5px;
      height: 100%;
    }
    .cert-frame-inner {
      position: relative;
      border: 2.5px double #C59B27;
      padding: 18px 28px 16px;
      min-height: 172mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .top-tbl { width: 100%; border-collapse: collapse; }
    .top-tbl td { vertical-align: top; text-align: center; }
    .school-upper { font-size: 11.5pt; font-weight: bold; color: #141B45; text-transform: uppercase; letter-spacing: 0.4px; }
    .motto-country { font-size: 12pt; font-weight: bold; color: #111827; text-transform: uppercase; }
    .motto-sub { font-size: 12.5pt; font-weight: bold; color: #111827; }
    .line-gold { width: 135px; height: 1.5px; background: #B8860B; margin: 4px auto; }
    .serial-pill { font-size: 10pt; color: #7C2D12; font-weight: bold; margin-top: 3px; }
    .authority-line {
      text-align: center;
      font-size: 13pt;
      font-weight: bold;
      color: #1C2766;
      text-transform: uppercase;
      letter-spacing: 1px;
      margin: 8px 0 2px;
    }
    .honor-heading {
      text-align: center;
      font-size: 31pt;
      font-weight: 900;
      color: #B91C1C;
      letter-spacing: 4px;
      text-transform: uppercase;
      margin: 2px 0 4px;
      text-shadow: 0 1px 0 #FDE68A;
    }
    .recipient-block { text-align: center; margin: 4px 0 8px; }
    .verb-text { font-size: 12.5pt; font-style: italic; color: #475569; }
    .recipient-name {
      font-size: 21pt;
      font-weight: bold;
      color: #141B45;
      margin: 3px 0;
    }
    .sub-team { font-size: 11.5pt; color: #334155; margin: 2px 0; }
    .citation-box {
      margin: 8px auto;
      max-width: 92%;
      text-align: center;
      line-height: 1.48;
      font-size: 12.5pt;
    }
    .topic-quote {
      margin: 7px auto;
      padding: 8px 16px;
      border: 1px solid #E5C158;
      background: rgba(255, 255, 255, 0.78);
      border-radius: 8px;
      font-weight: bold;
      color: #141B45;
      font-size: 13pt;
    }
    .footer-tbl { width: 100%; border-collapse: collapse; margin-top: 8px; }
    .registry-box { font-size: 10pt; color: #334155; line-height: 1.45; }
    .seal-circle {
      display: inline-block;
      margin-top: 6px;
      padding: 10px 16px;
      border: 2px double #DC2626;
      border-radius: 999px;
      color: #DC2626;
      font-weight: bold;
      font-size: 9.5pt;
      text-transform: uppercase;
      letter-spacing: 0.6px;
      transform: rotate(-4deg);
      background: rgba(254, 242, 242, 0.55);
    }
  </style>
</head>
<body>
  <div class="cert-sheet">
    <div class="cert-frame-mid">
      <div class="cert-frame-inner">
        <div>
          <table class="top-tbl">
            <tr>
              <td style="width:45%">
                <div style="font-size:10.5pt;color:#334155;">BỘ GIÁO DỤC VÀ ĐÀO TẠO</div>
                <div class="school-upper">${escapeHtml(schoolName)}</div>
                <div class="line-gold"></div>
                <div class="serial-pill">Số hiệu: ${escapeHtml(meta.certificateSerial)}</div>
              </td>
              <td style="width:10%;vertical-align:middle;">
                <div style="width:44px;height:44px;margin:0 auto;border-radius:50%;background:linear-gradient(135deg,#F59E0B,#B45309);color:#FFF;line-height:44px;font-size:20pt;font-weight:bold;border:2px solid #FDE68A;">★</div>
              </td>
              <td style="width:45%">
                <div class="motto-country">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
                <div class="motto-sub">Độc lập - Tự do - Hạnh phúc</div>
                <div class="line-gold"></div>
                <div style="font-size:10.5pt;font-style:italic;color:#475569;margin-top:3px;">Theo Quyết định số: <b>${escapeHtml(decisionText)}</b></div>
              </td>
            </tr>
          </table>

          <div class="authority-line">HIỆU TRƯỞNG ${escapeHtml(schoolName.toUpperCase())}</div>
          <div class="honor-heading">${escapeHtml(meta.honorHeading)}</div>

          <div class="recipient-block">
            <div class="verb-text">${escapeHtml(meta.honorActionVerb)}:</div>
            <div class="recipient-name">${escapeHtml(leaderName || 'Chủ nhiệm công trình')}</div>
            <div class="sub-team">
              <b>${escapeHtml(leaderLabel)}</b> · Đơn vị: <b>${escapeHtml(unitName)}</b>
              ${identifierExtra ? ` · ${escapeHtml(identifierExtra)}` : ''}
            </div>
            ${
              coContributors.length > 0
                ? `<div class="sub-team">Cùng thành viên thực hiện: <b>${escapeHtml(coContributors.join(', '))}</b></div>`
                : ''
            }
            ${
              supervisors.length > 0
                ? `<div class="sub-team">Giảng viên hướng dẫn khoa học: <b>${escapeHtml(supervisors.join(', '))}</b></div>`
                : ''
            }
          </div>

          <div class="citation-box">
            <div>${escapeHtml(meta.achievementCitation)} (Năm học / Năm công bố: <b>${escapeHtml(academicYear)}</b>) với công trình:</div>
            <div class="topic-quote">“${escapeHtml(title)}”</div>
            ${titleEn ? `<div style="font-size:10.5pt;font-style:italic;color:#475569;">(${escapeHtml(titleEn)})</div>` : ''}
            <div style="margin-top:5px;font-size:11.5pt;">
              ${gradeLabel ? `Xếp loại thẩm định: <b style="color:#B91C1C;">${escapeHtml(gradeLabel)}</b>` : ''}
              ${averageScore !== null && averageScore !== undefined ? ` (Điểm HĐ: <b>${escapeHtml(averageScore)}/100</b>)` : ''}
              ${awardsText ? ` · Danh hiệu / Giải thưởng: <b style="color:#B45309;">${escapeHtml(awardsText)}</b>` : ''}
            </div>
          </div>
        </div>

        <table class="footer-tbl">
          <tr>
            <td style="width:52%;vertical-align:bottom;">
              <table>
                <tr>
                  <td style="padding-right:12px;vertical-align:middle;">
                    <div style="padding:5px;border:1.5px solid #C59B27;background:#FFF;display:inline-block;border-radius:6px;">${qrSvg}</div>
                  </td>
                  <td class="registry-box" style="vertical-align:middle;">
                    <div style="font-weight:bold;color:#141B45;text-transform:uppercase;font-size:9.5pt;">Sổ đăng ký &amp; Xác thực Điện tử</div>
                    <div>Số hiệu: <b style="color:#991B1B;font-family:monospace;font-size:10.5pt;">${escapeHtml(meta.certificateSerial)}</b></div>
                    <div>Số vào sổ cấp: <b>${escapeHtml(meta.registryBookNo)}</b></div>
                    <div>Mã hồ sơ KH&amp;CN: <b>${escapeHtml(code)}</b> · Cổng: <b>vhbiris.io.vn/xac-thuc</b></div>
                  </td>
                </tr>
              </table>
            </td>
            <td style="width:48%;text-align:center;vertical-align:bottom;">
              <div style="font-style:italic;font-size:11pt;color:#334155;">Hòa Bình, ngày ${dd} tháng ${mm} năm ${yyyy}</div>
              <div style="font-weight:bold;font-size:12.5pt;color:#141B45;margin-top:2px;">HIỆU TRƯỞNG</div>
              <div class="seal-circle">★ ĐÃ XÁC THỰC HỒ SƠ GỐC VHB ★</div>
              <div style="font-weight:bold;font-size:11.5pt;color:#141B45;margin-top:6px;">HIỆU TRƯỞNG ${escapeHtml(schoolName.toUpperCase())}</div>
            </td>
          </tr>
        </table>
      </div>
    </div>
  </div>
</body>
</html>`;
}

export function openPrintableMeritCertificateWindow(certProps = {}) {
  const html = buildPrintableMeritCertificateHtml(certProps);
  const win = window.open('', '_blank', 'width=1120,height=820');
  if (!win) {
    return false;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 320);
  return true;
}
