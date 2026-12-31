import { buildOfficialCertificateMeta } from './certificateSerial.js';
import { buildQrSvgMarkup } from './qrSvg.js';

function escapeHtml(raw = '') {
  return String(raw ?? '')
    .normalize('NFC')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Sinh mã HTML chuẩn in Khổ Ngang A4 (A4 Landscape) & xuất Word cho Tờ Giấy khen / Giấy chứng nhận NCKH:
 * - Tải trực tiếp phông chữ Noto Serif & Be Vietnam Pro hỗ trợ 100% dấu Tiếng Việt sắc nét (tuyệt đối không dùng Georgia/Cambria).
 * - Theo đúng bố cục Giấy khen chuẩn Nghị định 98/2023/NĐ-CP; không chèn con dấu giả lập dưới chữ ký Hiệu trưởng.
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
  const qrSvg = buildQrSvgMarkup(verifyUrl, 84);

  const dt = issueDate instanceof Date && !Number.isNaN(issueDate.getTime()) ? issueDate : new Date();
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();

  const cleanSchool = String(schoolName || 'Trường Đại học Victoria Hòa Bình').normalize('NFC');
  const cleanUnit = String(unitName || cleanSchool).normalize('NFC');
  const unitAffiliation =
    cleanUnit.toLowerCase() === cleanSchool.toLowerCase()
      ? cleanSchool
      : `${cleanUnit}, ${cleanSchool}`;
  const decisionText = decisionNumber || `${code}/QĐ-VHB-QLKH`;
  const registryLabel =
    meta.registryLabel || (meta.isMeritAward ? 'Số vào sổ khen thưởng' : 'Số vào sổ cấp');
  const workIntroLabel = meta.workIntroLabel || 'Công trình khoa học:';

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(meta.honorHeading)}_${escapeHtml(code)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:ital,wght@0,500;0,600;0,700;0,800;1,400&family=Noto+Serif:ital,wght@0,400;0,600;0,700;0,800;1,400;1,600&display=swap" rel="stylesheet" />
  <style>
    @page { size: A4 landscape; margin: 9mm 11mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      background: #FFFDF8;
      font-family: "Noto Serif", "Times New Roman", Times, serif;
      color: #1E293B;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .cert-sheet {
      position: relative;
      width: 100%;
      min-height: 188mm;
      background: linear-gradient(135deg, #FFFDF9 0%, #FCF6E3 50%, #FFFDF9 100%);
      border: 3.5px solid #B8860B;
      padding: 5px;
    }
    .cert-frame-mid {
      border: 1.4px solid #8B1D1D;
      padding: 5px;
      height: 100%;
    }
    .cert-frame-inner {
      position: relative;
      border: 2.5px double #C59B27;
      padding: 16px 30px 16px;
      min-height: 174mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .motto-block { text-align: center; }
    .motto-country {
      font-size: 12.5pt;
      font-weight: 700;
      color: #0F172A;
      text-transform: uppercase;
      letter-spacing: 0.6px;
      margin-top: 2px;
    }
    .motto-sub {
      font-size: 12pt;
      font-weight: 700;
      color: #0F172A;
      margin-top: 2px;
    }
    .line-gold {
      width: 140px;
      height: 1.5px;
      background: #B8860B;
      margin: 5px auto 0;
    }
    .authority-line {
      font-family: "Be Vietnam Pro", Arial, sans-serif;
      text-align: center;
      font-size: 11.5pt;
      font-weight: 700;
      color: #1C2766;
      text-transform: uppercase;
      letter-spacing: 1.2px;
      margin: 10px 0 2px;
    }
    .verb-line {
      font-family: "Be Vietnam Pro", Arial, sans-serif;
      text-align: center;
      font-size: 9.5pt;
      font-weight: 700;
      color: #9A6B0A;
      letter-spacing: 2.5px;
      text-transform: uppercase;
      margin-bottom: 2px;
    }
    .honor-heading {
      text-align: center;
      font-size: 31pt;
      font-weight: 800;
      color: #B91C1C;
      letter-spacing: 2px;
      text-transform: uppercase;
      margin: 0 0 6px;
    }
    .recipient-block { text-align: center; margin: 2px 0 6px; }
    .recipient-name {
      font-size: 21pt;
      font-weight: 700;
      color: #141B45;
      margin: 2px 0 4px;
    }
    .sub-team {
      font-family: "Be Vietnam Pro", Arial, sans-serif;
      font-size: 10.5pt;
      color: #334155;
      margin: 2px 0;
      line-height: 1.45;
    }
    .citation-box {
      margin: 6px auto;
      max-width: 92%;
      text-align: center;
      line-height: 1.5;
      font-size: 12pt;
      color: #1E293B;
    }
    .topic-card {
      margin: 8px auto 6px;
      padding: 9px 18px;
      border: 1px solid #DFC067;
      background: rgba(255, 255, 255, 0.88);
      border-radius: 8px;
    }
    .topic-kicker {
      font-family: "Be Vietnam Pro", Arial, sans-serif;
      font-size: 8.5pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 1px;
      color: #8C620A;
      margin-bottom: 3px;
    }
    .topic-quote {
      font-weight: 700;
      color: #141B45;
      font-size: 13pt;
      line-height: 1.45;
    }
    .eval-line {
      font-family: "Be Vietnam Pro", Arial, sans-serif;
      margin-top: 6px;
      font-size: 10pt;
      color: #1E293B;
    }
    .footer-tbl {
      width: 100%;
      border-collapse: collapse;
      margin-top: 10px;
      padding-top: 8px;
      border-top: 1px solid #E2C46C;
    }
    .registry-box {
      font-family: "Be Vietnam Pro", Arial, sans-serif;
      font-size: 9pt;
      color: #334155;
      line-height: 1.45;
    }
  </style>
</head>
<body>
  <div class="cert-sheet">
    <div class="cert-frame-mid">
      <div class="cert-frame-inner">
        <div>
          <div class="motto-block">
            <svg viewBox="0 0 96 58" width="68" height="42" fill="none" xmlns="http://www.w3.org/2000/svg">
              <circle cx="48" cy="29" r="17" fill="#C9961A" />
              <circle cx="48" cy="29" r="13.8" fill="#B91C1C" stroke="#FEF3C7" stroke-width="1.1" />
              <path d="M48 18.5L50.9 24.6L57.6 25.5L52.7 30.1L53.9 36.7L48 33.5L42.1 36.7L43.3 30.1L38.4 25.5L45.1 24.6L48 18.5Z" fill="#FDE047" />
              <path d="M44 52C28 50 16 39 14 23M52 52C68 50 80 39 82 23" stroke="#C9961A" stroke-width="2.2" stroke-linecap="round" />
            </svg>
            <div class="motto-country">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
            <div class="motto-sub">Độc lập - Tự do - Hạnh phúc</div>
            <div class="line-gold"></div>
          </div>

          <div class="authority-line">HIỆU TRƯỞNG ${escapeHtml(cleanSchool.toUpperCase())}</div>
          <div class="verb-line">${escapeHtml(meta.honorActionVerb)}</div>
          <div class="honor-heading">${escapeHtml(meta.honorHeading)}</div>

          <div class="recipient-block">
            <div class="recipient-name">${escapeHtml(leaderName || 'Chủ nhiệm công trình')}</div>
            <div class="sub-team">
              <b style="color:#1C2766;">${escapeHtml(leaderLabel)}</b>${identifierExtra ? ` (${escapeHtml(identifierExtra)})` : ''} – Đơn vị: <b>${escapeHtml(unitAffiliation)}</b>
            </div>
            ${
              coContributors.length > 0
                ? `<div class="sub-team">Cùng nhóm nghiên cứu / đồng tác giả: <b>${escapeHtml(coContributors.join(', '))}</b></div>`
                : ''
            }
            ${
              supervisors.length > 0
                ? `<div class="sub-team">Giảng viên hướng dẫn khoa học: <b>${escapeHtml(supervisors.join(', '))}</b></div>`
                : ''
            }
          </div>

          <div class="citation-box">
            <div>${escapeHtml(meta.achievementCitation)}.</div>
            <div class="topic-card">
              <div class="topic-kicker">${escapeHtml(workIntroLabel)}</div>
              <div class="topic-quote">“${escapeHtml(title)}”</div>
              ${titleEn ? `<div style="font-family:'Be Vietnam Pro',Arial,sans-serif;font-size:9.5pt;font-style:italic;color:#475569;margin-top:2px;">${escapeHtml(titleEn)}</div>` : ''}
            </div>
            ${
              gradeLabel || (averageScore !== null && averageScore !== undefined) || awardsText
                ? `<div class="eval-line">
                    ${gradeLabel ? `Xếp loại nghiệm thu: <b style="color:#141B45;">${escapeHtml(gradeLabel)}</b>` : ''}
                    ${averageScore !== null && averageScore !== undefined ? ` · Điểm đánh giá Hội đồng: <b>${escapeHtml(averageScore)}/100</b>` : ''}
                    ${awardsText ? ` · Giải thưởng / Danh hiệu: <b style="color:#9A3412;">${escapeHtml(awardsText)}</b>` : ''}
                  </div>`
                : ''
            }
          </div>
        </div>

        <table class="footer-tbl">
          <tr>
            <td style="width:58%;vertical-align:top;padding-top:6px;">
              <table>
                <tr>
                  <td style="padding-right:12px;vertical-align:middle;">
                    <div style="padding:5px;border:1.4px solid #C59B27;background:#FFF;display:inline-block;border-radius:6px;">${qrSvg}</div>
                  </td>
                  <td class="registry-box" style="vertical-align:middle;">
                    <div style="font-weight:700;color:#141B45;text-transform:uppercase;font-size:8.8pt;margin-bottom:2px;">Thông tin Vào sổ &amp; Tra cứu Xác thực</div>
                    <div>Quyết định số: <b>${escapeHtml(decisionText)}</b></div>
                    <div>Số hiệu: <b style="color:#991B1B;font-family:monospace;font-size:9.8pt;">${escapeHtml(meta.certificateSerial)}</b></div>
                    <div>${escapeHtml(registryLabel)}: <b style="font-family:monospace;">${escapeHtml(meta.registryBookNo)}</b></div>
                    <div>Mã hồ sơ: <b>${escapeHtml(code)}</b> · Cổng xác thực: <b>vhbiris.io.vn/xac-thuc</b></div>
                  </td>
                </tr>
              </table>
            </td>
            <td style="width:42%;text-align:center;vertical-align:top;padding-top:6px;">
              <div style="font-style:italic;font-size:11pt;color:#334155;">Hòa Bình, ngày ${dd} tháng ${mm} năm ${yyyy}</div>
              <div style="font-family:'Be Vietnam Pro',Arial,sans-serif;font-weight:800;font-size:11.5pt;color:#141B45;margin-top:3px;letter-spacing:0.8px;">HIỆU TRƯỞNG</div>
              <div style="height:68px;"></div>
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
  setTimeout(() => win.print(), 450);
  return true;
}
