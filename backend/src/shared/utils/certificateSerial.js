/**
 * Bộ sinh & kiểm chứng Số hiệu Giấy khen / Giấy chứng nhận NCKH chuẩn Đại học Việt Nam.
 * - Sinh mã số hiệu hợp lệ, nhất quán (deterministic) kèm 2 ký tự Checksum chống giả mạo:
 *   + Giấy khen (Đề tài/Công trình đạt Giải thưởng hoặc xếp loại Xuất sắc / Giỏi): `GK-VHB/2026/CNTT-001-A4`
 *   + Giấy chứng nhận (Hoàn thành nghiệm thu / Công bố / Sách / SHTT): `GCN-VHB/2026/CNTT-001-C9`
 * - Sinh Số vào sổ cấp phát chuẩn văn thư: `001/2026/SĐK-KHCN-VHB`
 */

const CHECKSUM_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function computeCertificateChecksum(seed = '') {
  const str = String(seed || '').trim().toUpperCase();
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 = (h2 * 33 + ch) >>> 0;
  }
  const c1 = CHECKSUM_ALPHABET[h1 % CHECKSUM_ALPHABET.length];
  const c2 = CHECKSUM_ALPHABET[h2 % CHECKSUM_ALPHABET.length];
  return `${c1}${c2}`;
}

function extractYearAndParts(code = '', fallbackYear = '') {
  const cleanCode = String(code || '').trim().toUpperCase();
  // Định dạng phổ biến: DT-CNTT-2026-001, SV-KTQT-2025-014, GT-CNTT-2026-801, SH-CNTT-2026-950
  const m = cleanCode.match(/^([A-Z0-9]+)-([A-Z0-9]+)-(\d{4})-(\d+)$/);
  if (m) {
    return {
      prefix: m[1],
      unitSegment: m[2],
      year: m[3],
      seq: m[4].padStart(3, '0'),
    };
  }
  const yearMatch =
    String(fallbackYear || '').match(/(\d{4})/) || cleanCode.match(/(\d{4})/);
  const year = yearMatch ? yearMatch[1] : String(new Date().getFullYear());
  const numMatch = cleanCode.match(/(\d{1,5})$/);
  const seq = numMatch ? numMatch[1].padStart(3, '0') : '001';
  const unitSeg = cleanCode.split('-')[1] || 'VHB';
  return {
    prefix: cleanCode.split('-')[0] || 'KH',
    unitSegment: /^[A-Z]{2,8}$/.test(unitSeg) ? unitSeg : 'VHB',
    year,
    seq,
  };
}

export function determineIsMeritAward({
  gradeCode = '',
  gradeLabel = '',
  awardsText = '',
  schoolAward = '',
  ministryAward = '',
  otherAward = '',
} = {}) {
  if (awardsText && String(awardsText).trim()) return true;
  if (schoolAward && schoolAward !== 'khong_dat') return true;
  if (ministryAward && !['khong_dat', 'khong_tham_du'].includes(ministryAward)) return true;
  if (otherAward && String(otherAward).trim()) return true;

  const g = `${gradeCode} ${gradeLabel}`.toLowerCase();
  if (
    g.includes('xuat_sac') ||
    g.includes('xuất sắc') ||
    g.includes('gioi') ||
    g.includes('giỏi') ||
    g.includes('dat_cao') ||
    g.includes('yêu cầu cao')
  ) {
    return true;
  }
  return false;
}

export function buildOfficialCertificateMeta({
  code = '',
  academicYear = '',
  gradeCode = '',
  gradeLabel = '',
  awardsText = '',
  awards = null,
  categoryKey = 'lecturer_project',
} = {}) {
  const cleanCode = String(code || '').trim().toUpperCase();
  const parts = extractYearAndParts(cleanCode, academicYear);
  const isMeritAward = determineIsMeritAward({
    gradeCode,
    gradeLabel,
    awardsText,
    schoolAward: awards?.schoolAward,
    ministryAward: awards?.ministryAward,
    otherAward: awards?.otherAward,
  });

  const docPrefix = isMeritAward ? 'GK-VHB' : 'GCN-VHB';
  const checksum = computeCertificateChecksum(`${docPrefix}|${cleanCode}|${parts.year}`);

  // Số hiệu Giấy khen chuẩn: GK-VHB/2026/CNTT-001-8F
  const certificateSerial = `${docPrefix}/${parts.year}/${parts.prefix}${parts.unitSegment}-${parts.seq}-${checksum}`;

  // Số vào sổ cấp phát: Số: 001/2026/SĐK-KT&KHCN
  const bookTag = isMeritAward ? 'SĐK-KT&KHCN' : 'SĐK-GCN-KHCN';
  const registryBookNo = `${parts.seq}/${parts.year}/${bookTag}-${parts.unitSegment}`;

  const honorHeading = isMeritAward ? 'GIẤY KHEN' : 'GIẤY CHỨNG NHẬN';
  const honorActionVerb = isMeritAward ? 'TẶNG' : 'CẤP';

  const cleanYear = String(academicYear || parts.year || '').trim().normalize('NFC');
  const cleanGrade = String(gradeLabel || '').trim().normalize('NFC');
  const cleanAwards = String(awardsText || '').trim().normalize('NFC');
  const isYearRange = /^\d{4}\s*[-–]\s*\d{4}$/.test(cleanYear);
  const periodPhrase = cleanYear
    ? isYearRange
      ? `năm học ${cleanYear.replace('-', '–')}`
      : `năm ${cleanYear}`
    : '';

  let achievementCitation = '';
  let workIntroLabel = 'Đề tài thực hiện:';

  if (categoryKey === 'student_project') {
    workIntroLabel = 'Đề tài nghiên cứu khoa học sinh viên:';
    if (cleanAwards) {
      achievementCitation = `Đã đạt thành tích xuất sắc (${cleanAwards}) trong phong trào Nghiên cứu Khoa học và Đổi mới Sáng tạo Sinh viên${periodPhrase ? ` ${periodPhrase}` : ''}`;
    } else if (isMeritAward) {
      achievementCitation = `Đã có thành tích xuất sắc trong hoạt động Nghiên cứu Khoa học Sinh viên${periodPhrase ? ` ${periodPhrase}` : ''}`;
    } else {
      achievementCitation = `Đã hoàn thành đề tài Nghiên cứu Khoa học Sinh viên theo quy định nghiệm thu của Nhà trường${periodPhrase ? ` ${periodPhrase}` : ''}`;
    }
  } else if (categoryKey === 'publication') {
    workIntroLabel = 'Công trình công bố khoa học:';
    achievementCitation = isMeritAward
      ? `Đã có thành tích xuất sắc trong công bố công trình khoa học uy tín, đóng góp tiêu biểu cho hoạt động học thuật của Nhà trường${periodPhrase ? ` ${periodPhrase}` : ''}`
      : `Đã công bố công trình nghiên cứu khoa học đóng góp vào hoạt động học thuật và đào tạo của Nhà trường${periodPhrase ? ` ${periodPhrase}` : ''}`;
  } else if (categoryKey === 'ip_asset') {
    workIntroLabel = 'Giải pháp / Tài sản sở hữu trí tuệ:';
    achievementCitation = `Đã có thành tích tiêu biểu trong nghiên cứu sáng tạo và xác lập quyền Sở hữu trí tuệ${periodPhrase ? ` ${periodPhrase}` : ''}`;
  } else if (categoryKey === 'teaching_material') {
    workIntroLabel = 'Giáo trình / Học liệu xuất bản:';
    achievementCitation = isMeritAward
      ? `Đã có thành tích xuất sắc trong biên soạn, thẩm định giáo trình và học liệu phục vụ đào tạo đại học${periodPhrase ? ` ${periodPhrase}` : ''}`
      : `Đã hoàn thành biên soạn và nghiệm thu giáo trình, học liệu phục vụ đào tạo đại học${periodPhrase ? ` ${periodPhrase}` : ''}`;
  } else {
    workIntroLabel = 'Đề tài / Nhiệm vụ Khoa học và Công nghệ:';
    if (cleanAwards) {
      achievementCitation = `Đã đạt thành tích tiêu biểu (${cleanAwards}) trong hoạt động Nghiên cứu Khoa học và Phát triển Công nghệ${periodPhrase ? ` ${periodPhrase}` : ''}`;
    } else if (isMeritAward) {
      const isExcellent = cleanGrade.toLowerCase().includes('xuất sắc');
      achievementCitation = isExcellent
        ? `Đã có thành tích xuất sắc trong chủ trì và thực hiện nhiệm vụ Nghiên cứu Khoa học và Phát triển Công nghệ${periodPhrase ? ` ${periodPhrase}` : ''}`
        : `Đã hoàn thành tốt nhiệm vụ Nghiên cứu Khoa học và Phát triển Công nghệ${cleanGrade ? ` (Xếp loại nghiệm thu: ${cleanGrade})` : ''}${periodPhrase ? ` ${periodPhrase}` : ''}`;
    } else {
      achievementCitation = `Đã hoàn thành đầy đủ nội dung và yêu cầu nghiệm thu nhiệm vụ Nghiên cứu Khoa học${periodPhrase ? ` ${periodPhrase}` : ''}`;
    }
  }

  return {
    isMeritAward,
    honorHeading,
    honorActionVerb,
    certificateSerial,
    registryBookNo,
    registryLabel: isMeritAward ? 'Số vào sổ khen thưởng' : 'Số vào sổ cấp',
    workIntroLabel,
    issueYear: parts.year,
    checksum,
    achievementCitation,
  };
}

/**
 * Giải mã Số hiệu Giấy khen / Giấy chứng nhận người dùng nhập vào ô tra cứu `/xac-thuc`
 * Ví dụ: `GK-VHB/2026/DTCNTT-001-A4` hoặc `GCN-VHB/2026/SVCNTT-061-B7`
 * -> Trả về `{ parsed: true, prefix, unitSegment, year, seq, candidateRecordCode, providedChecksum, docPrefix }`
 */
export function parseCertificateSerialLookup(rawToken = '') {
  const clean = String(rawToken || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');

  const m = clean.match(
    /^(GK-VHB|GCN-VHB)[/-](\d{4})[/-]([A-Z]{2})([A-Z0-9]+)-(\d{3,5})(?:-([A-Z0-9]{2}))?$/
  );
  if (!m) {
    return null;
  }

  const [, docPrefix, year, recPrefix, unitSegment, seq, providedChecksum = ''] = m;
  const candidateRecordCode = `${recPrefix}-${unitSegment}-${year}-${seq}`;
  const expectedChecksum = computeCertificateChecksum(
    `${docPrefix}|${candidateRecordCode}|${year}`
  );

  return {
    parsed: true,
    docPrefix,
    year,
    recPrefix,
    unitSegment,
    seq,
    candidateRecordCode,
    providedChecksum,
    expectedChecksum,
    checksumValid: !providedChecksum || providedChecksum === expectedChecksum,
  };
}
