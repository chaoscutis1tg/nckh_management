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

function resolveTeamMemberLabel(categoryKey = 'lecturer_project') {
  if (categoryKey === 'publication') return 'Đồng tác giả';
  if (categoryKey === 'teaching_material') return 'Thành viên biên soạn';
  if (categoryKey === 'ip_asset') return 'Đồng tác giả sáng chế / giải pháp';
  return 'Thành viên đề tài';
}

function buildGuillocheCornerSvg(rotationDeg = 0) {
  const arcs = [14, 20, 26, 32, 38, 44, 50, 56, 62, 68, 74]
    .map(
      (r, idx) =>
        `<path d="M 0 ${r} Q ${(r * 0.56).toFixed(1)} ${(r * 0.56).toFixed(1)} ${r} 0" stroke="${
          idx % 2 === 0 ? '#C2410C' : '#D97706'
        }" stroke-width="1.15" stroke-opacity="${(0.78 - idx * 0.035).toFixed(2)}" fill="none"/>`
    )
    .join('');
  return `<svg viewBox="0 0 84 84" width="68" height="68" style="transform:rotate(${rotationDeg}deg);display:block;" xmlns="http://www.w3.org/2000/svg">
    <rect width="84" height="84" fill="#FFFDF9" fill-opacity="0.7" />
    ${arcs}
  </svg>`;
}

function buildDongSonSvgForPrint() {
  const starPoints = [];
  const rays = 14;
  for (let i = 0; i < rays * 2; i += 1) {
    const r = i % 2 === 0 ? 46 : 19;
    const angle = (i * Math.PI) / rays - Math.PI / 2;
    starPoints.push(`${(200 + r * Math.cos(angle)).toFixed(1)},${(200 + r * Math.sin(angle)).toFixed(1)}`);
  }
  const circles = [56, 66, 86, 94, 122, 130, 174, 184, 194]
    .map(
      (r, i) =>
        `<circle cx="200" cy="200" r="${r}" stroke="#D49B35" stroke-width="${i % 2 === 0 ? '1.5' : '1'}" fill="none" />`
    )
    .join('');
  const dots = Array.from({ length: 28 }, (_, idx) => {
    const rad = ((idx * 360) / 28) * (Math.PI / 180);
    return `<circle cx="${(200 + 76 * Math.cos(rad)).toFixed(1)}" cy="${(200 + 76 * Math.sin(rad)).toFixed(1)}" r="3.2" stroke="#D49B35" stroke-width="1.2" fill="none" />`;
  }).join('');
  const birds = [25, 115, 205, 295]
    .map(
      (deg) =>
        `<g transform="rotate(${deg} 200 200)"><path d="M174 48 L226 48 M194 48 L182 28 L198 43 L206 27 L204 48 L216 64 L198 52 Z M226 48 L242 45" stroke="#D49B35" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>`
    )
    .join('');
  return `<svg viewBox="0 0 400 400" width="420" height="420" xmlns="http://www.w3.org/2000/svg">
    <circle cx="200" cy="200" r="54" fill="#F6D88B" fill-opacity="0.45" />
    <polygon points="${starPoints.join(' ')}" fill="#D49B35" fill-opacity="0.65" />
    <circle cx="200" cy="200" r="11" fill="#FFFDF9" stroke="#D49B35" stroke-width="2" />
    ${circles}
    ${dots}
    ${birds}
  </svg>`;
}

/**
 * Sinh mã HTML chuẩn in Khổ Giấy A4 Ngang đúng kích thước khung bằng khen (297mm × 210mm, 01 trang duy nhất):
 * - Hiển thị đầy đủ Chủ nhiệm + Thành viên nhóm nghiên cứu (+ GVHD với đề tài SV).
 * - Không logo đầu trang, diềm hoa văn dây xoắn cam vàng + 4 góc sóng Guilloché + Trống đồng Đông Sơn chìm.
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
  const qrSvg = buildQrSvgMarkup(verifyUrl, 62);

  const dt = issueDate instanceof Date && !Number.isNaN(issueDate.getTime()) ? issueDate : new Date();
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();

  const cleanSchool = String(schoolName || 'Trường Đại học Victoria Hòa Bình').normalize('NFC');
  const cleanUnit = String(unitName || cleanSchool).normalize('NFC');
  const unitAffiliation =
    cleanUnit.toLowerCase() === cleanSchool.toLowerCase()
      ? cleanSchool
      : `${cleanUnit} – ${cleanSchool}`;
  const decisionText = decisionNumber || `${code}/QĐ-VHB-QLKH`;
  const registryLabel =
    meta.registryLabel || (meta.isMeritAward ? 'Số vào sổ khen thưởng' : 'Số vào sổ cấp');
  const teamLabel = resolveTeamMemberLabel(categoryKey);
  const cleanCoMembers = (coContributors || []).filter(Boolean);
  const cleanSupervisors = (supervisors || []).filter(Boolean);
  const isProjectCategory =
    categoryKey === 'lecturer_project' || categoryKey === 'student_project';

  const evalSummaryParts = [
    gradeLabel ? `Xếp loại nghiệm thu: ${escapeHtml(gradeLabel)}` : '',
    averageScore !== null && averageScore !== undefined
      ? `Điểm Hội đồng: ${escapeHtml(averageScore)}/100`
      : '',
    awardsText ? `Danh hiệu: ${escapeHtml(awardsText)}` : '',
  ].filter(Boolean);

  let teamLineHtml = '';
  if (cleanCoMembers.length > 0) {
    teamLineHtml = `<div class="co-team"><span style="font-weight:600;">${escapeHtml(teamLabel)}:</span> <b>${escapeHtml(cleanCoMembers.join(', '))}</b></div>`;
  } else if (isProjectCategory) {
    teamLineHtml = `<div class="co-team"><span style="font-weight:600;">${escapeHtml(teamLabel)}:</span> <i>Thực hiện độc lập (không có thành viên phụ)</i></div>`;
  }

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(meta.honorHeading)}_${escapeHtml(code)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Noto+Serif:ital,wght@0,400;0,600;0,700;0,800;1,400;1,600&display=swap" rel="stylesheet" />
  <style>
    @page { size: 297mm 210mm; margin: 0; }
    * { box-sizing: border-box; }
    html, body {
      width: 297mm;
      height: 210mm;
      margin: 0;
      padding: 0;
      background: #FFFDF9;
      font-family: "Noto Serif", "Times New Roman", Times, serif;
      color: #111827;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
      overflow: hidden;
    }
    .a4-outer {
      width: 297mm;
      height: 210mm;
      padding: 8mm 10mm;
      background: #FFFDF9;
    }
    .cert-sheet {
      position: relative;
      width: 100%;
      height: 100%;
      background: #FFFDF9;
      border: 1px solid #D97706;
      padding: 20px 38px 18px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      overflow: hidden;
    }
    .lace-svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      z-index: 1;
    }
    .corner { position: absolute; z-index: 2; pointer-events: none; }
    .corner.tl { top: 0; left: 0; }
    .corner.tr { top: 0; right: 0; }
    .corner.br { bottom: 0; right: 0; }
    .corner.bl { bottom: 0; left: 0; }
    .watermark {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      opacity: 0.18;
      pointer-events: none;
      z-index: 0;
    }
    .layer { position: relative; z-index: 3; }
    .motto-country {
      text-align: center;
      font-size: 11.5pt;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .motto-sub {
      text-align: center;
      font-size: 11.5pt;
      font-weight: 700;
      margin-top: 2px;
    }
    .rule-black {
      width: 125px;
      height: 1px;
      background: #1F2937;
      margin: 4px auto 8px;
    }
    .authority-red {
      text-align: center;
      font-size: 12.5pt;
      font-weight: 700;
      color: #C81E1E;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .verb-line {
      text-align: center;
      font-size: 11.5pt;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 1.5px;
      margin-top: 3px;
    }
    .honor-heading {
      text-align: center;
      font-size: 32pt;
      font-weight: 800;
      color: #DF1B1B;
      letter-spacing: 2px;
      text-transform: uppercase;
      margin: 1px 0 4px;
    }
    .body-center {
      text-align: center;
      max-width: 90%;
      margin: 0 auto;
    }
    .recipient-name {
      font-size: 21pt;
      font-weight: 700;
      color: #0F172A;
      margin: 0 0 3px;
    }
    .affiliation {
      font-size: 12pt;
      font-weight: 700;
      color: #111827;
      margin: 2px 0;
    }
    .co-team {
      font-size: 11.2pt;
      color: #111827;
      margin: 3px 0;
      line-height: 1.4;
    }
    .citation {
      font-size: 12.8pt;
      font-weight: 700;
      color: #0F172A;
      line-height: 1.42;
      margin-top: 6px;
    }
    .work-title {
      font-size: 12pt;
      font-weight: 700;
      color: #141B45;
      line-height: 1.42;
      margin-top: 4px;
    }
    .footer-tbl { width: 100%; border-collapse: collapse; margin-top: 6px; }
  </style>
</head>
<body>
  <div class="a4-outer">
    <div class="cert-sheet">
      <svg class="lace-svg" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="pGH" width="24" height="13" patternUnits="userSpaceOnUse">
            <rect width="24" height="13" fill="#FEF7E6" />
            <path d="M0 6.5 C6 0, 18 0, 24 6.5 C18 13, 6 13, 0 6.5 Z" fill="none" stroke="#D97706" stroke-width="1.3" />
            <path d="M-12 6.5 C-6 0, 6 0, 12 6.5 C6 13, -6 13, -12 6.5 M12 6.5 C18 0, 30 0, 36 6.5 C30 13, 18 13, 12 6.5" fill="none" stroke="#B45309" stroke-width="1" stroke-opacity="0.8" />
            <circle cx="12" cy="6.5" r="1.4" fill="#D97706" />
          </pattern>
          <pattern id="pGV" width="13" height="24" patternUnits="userSpaceOnUse">
            <rect width="13" height="24" fill="#FEF7E6" />
            <path d="M6.5 0 C13 6, 13 18, 6.5 24 C0 18, 0 6, 6.5 0 Z" fill="none" stroke="#D97706" stroke-width="1.3" />
            <path d="M6.5 -12 C13 -6, 13 6, 6.5 12 C0 6, 0 -6, 6.5 -12 M6.5 12 C13 18, 13 30, 6.5 36 C0 30, 0 18, 6.5 12" fill="none" stroke="#B45309" stroke-width="1" stroke-opacity="0.8" />
            <circle cx="6.5" cy="12" r="1.4" fill="#D97706" />
          </pattern>
        </defs>
        <rect x="0" y="0" width="100%" height="13" fill="url(#pGH)" />
        <rect x="0" y="calc(100% - 13px)" width="100%" height="13" fill="url(#pGH)" />
        <rect x="0" y="0" width="13" height="100%" fill="url(#pGV)" />
        <rect x="calc(100% - 13px)" y="0" width="13" height="100%" fill="url(#pGV)" />
        <rect x="14.5" y="14.5" width="calc(100% - 29px)" height="calc(100% - 29px)" fill="none" stroke="#D97706" stroke-width="0.95" stroke-opacity="0.65" />
      </svg>

      <div class="corner tl">${buildGuillocheCornerSvg(0)}</div>
      <div class="corner tr">${buildGuillocheCornerSvg(90)}</div>
      <div class="corner br">${buildGuillocheCornerSvg(180)}</div>
      <div class="corner bl">${buildGuillocheCornerSvg(-90)}</div>

      <div class="watermark">${buildDongSonSvgForPrint()}</div>

      <div class="layer">
        <div class="motto-country">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
        <div class="motto-sub">Độc lập - Tự do - Hạnh phúc</div>
        <div class="rule-black"></div>

        <div class="authority-red">HIỆU TRƯỞNG ${escapeHtml(cleanSchool.toUpperCase())}</div>
        <div class="verb-line">${escapeHtml(meta.honorActionVerb)}</div>
        <div class="honor-heading">${escapeHtml(meta.honorHeading)}</div>
      </div>

      <div class="layer body-center">
        <div class="recipient-name">
          <span style="font-size:13.5pt;font-weight:600;color:#1F2937;">${escapeHtml(leaderLabel)}:</span>
          <b>${escapeHtml(leaderName || 'Chủ nhiệm công trình')}</b>${
            categoryKey === 'student_project' && identifierExtra
              ? ` <span style="font-size:11.5pt;font-weight:600;">(${escapeHtml(identifierExtra)})</span>`
              : ''
          }
        </div>
        ${teamLineHtml}
        ${
          cleanSupervisors.length > 0
            ? `<div class="co-team"><span style="font-weight:600;">Giảng viên hướng dẫn:</span> <b>${escapeHtml(cleanSupervisors.join(', '))}</b></div>`
            : ''
        }
        <div class="affiliation">
          <span style="font-weight:600;">Đơn vị:</span> <b>${escapeHtml(unitAffiliation)}</b>${
            categoryKey !== 'student_project' && identifierExtra
              ? ` · ${escapeHtml(identifierExtra)}`
              : ''
          }
        </div>
        <div class="citation">${escapeHtml(meta.achievementCitation)}</div>
        <div class="work-title">Công trình: “${escapeHtml(title)}”</div>
        ${titleEn ? `<div style="font-size:10pt;font-style:italic;color:#374151;margin-top:2px;">(${escapeHtml(titleEn)})</div>` : ''}
        ${evalSummaryParts.length > 0 ? `<div style="font-size:10pt;font-style:italic;font-weight:600;color:#7C2D12;margin-top:3px;">${evalSummaryParts.join(' · ')}</div>` : ''}
      </div>

      <table class="layer footer-tbl">
        <tr>
          <td style="width:58%;vertical-align:bottom;">
            <table>
              <tr>
                <td style="padding-right:10px;vertical-align:bottom;">
                  <div style="padding:3px;border:1px solid #D99B26;background:#FFF;display:inline-block;border-radius:4px;">${qrSvg}</div>
                </td>
                <td style="vertical-align:bottom;font-size:9.5pt;font-style:italic;line-height:1.42;color:#1F2937;">
                  <div>${meta.isMeritAward ? 'QĐ khen thưởng số:' : 'Quyết định công nhận số:'} <b>${escapeHtml(decisionText)}</b></div>
                  <div>Số hiệu: <b style="font-style:normal;font-family:monospace;color:#991B1B;">${escapeHtml(meta.certificateSerial)}</b></div>
                  <div style="font-size:8.8pt;">${escapeHtml(registryLabel)}: <span style="font-style:normal;font-family:monospace;font-weight:600;">${escapeHtml(meta.registryBookNo)}</span> · <span style="font-style:normal;font-family:monospace;">vhbiris.io.vn/xac-thuc</span></div>
                </td>
              </tr>
            </table>
          </td>
          <td style="width:42%;text-align:center;vertical-align:bottom;">
            <div style="font-style:italic;font-size:11pt;">Hòa Bình, ngày ${dd} tháng ${mm} năm ${yyyy}</div>
            <div style="font-weight:700;font-size:12pt;margin-top:2px;">HIỆU TRƯỞNG</div>
            <div style="height:60px;"></div>
          </td>
        </tr>
      </table>
    </div>
  </div>
</body>
</html>`;
}

export function openPrintableMeritCertificateWindow(certProps = {}) {
  const html = buildPrintableMeritCertificateHtml(certProps);
  const win = window.open('', '_blank', 'width=1123,height=794');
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
