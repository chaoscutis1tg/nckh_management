import { Award, CheckCircle2, QrCode } from 'lucide-react';
import { buildOfficialCertificateMeta } from '../../lib/certificateSerial.js';
import { buildQrSvgMarkup } from '../../lib/qrSvg.js';

function nfc(val = '') {
  return String(val ?? '').normalize('NFC');
}

function CornerFiligree({ className = '' }) {
  return (
    <svg
      viewBox="0 0 80 80"
      fill="none"
      aria-hidden="true"
      className={`w-12 h-12 sm:w-16 sm:h-16 text-[#B68416] pointer-events-none select-none ${className}`}
    >
      <path
        d="M5 74V18C5 10.82 10.82 5 18 5h56"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M12 64V22c0-5.523 4.477-10 10-10h42"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      <path
        d="M18 18L30 18C24 22 22 24 18 30V18Z"
        fill="currentColor"
        fillOpacity="0.28"
      />
      <circle
        cx="16"
        cy="16"
        r="4"
        fill="currentColor"
        fillOpacity="0.22"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M32 8.5c3.5 5 8.5 7.5 15.5 7.5-7 0-12 2.5-15.5 7.5-3.5-5-8.5-7.5-15.5-7.5 7 0 12-2.5 15.5-7.5Z"
        fill="currentColor"
        fillOpacity="0.32"
      />
      <path
        d="M8.5 32c5 3.5 7.5 8.5 7.5 15.5 0-7 2.5-12 7.5-15.5-5-3.5-7.5-8.5-7.5-15.5 0 7-2.5 12-7.5 15.5Z"
        fill="currentColor"
        fillOpacity="0.32"
      />
    </svg>
  );
}

/**
 * Huy hiệu Vòng nguyệt quế & Ngôi sao danh dự mạ vàng đặt tại tâm đỉnh Bằng khen / Giấy khen.
 */
function CeremonialLaurelEmblem() {
  return (
    <div className="inline-flex items-center justify-center">
      <svg
        viewBox="0 0 96 68"
        className="w-18 h-13 sm:w-21 sm:h-15 drop-shadow-[0_2px_4px_rgba(180,130,20,0.22)]"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="vhbGoldMedallion" x1="18" y1="6" x2="78" y2="62" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F7DC79" />
            <stop offset="48%" stopColor="#C9961A" />
            <stop offset="100%" stopColor="#9A6B0A" />
          </linearGradient>
          <linearGradient id="vhbCrimsonCore" x1="30" y1="14" x2="66" y2="52" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#DC2626" />
            <stop offset="100%" stopColor="#991B1B" />
          </linearGradient>
        </defs>

        {/* Nhánh nguyệt quế trái */}
        <path
          d="M44 59C27 57 14 45 12 27C17 29 22 33 24 38C20 28 19 19 23 11C27 16 30 22 30 28C29 20 31 12 36 7C38 13 39 19 37 25"
          stroke="url(#vhbGoldMedallion)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Nhánh nguyệt quế phải */}
        <path
          d="M52 59C69 57 82 45 84 27C79 29 74 33 72 38C76 28 77 19 73 11C69 16 66 22 66 28C67 20 65 12 60 7C58 13 57 19 59 25"
          stroke="url(#vhbGoldMedallion)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Nơ kết đáy nguyệt quế */}
        <path
          d="M40 62C45 58 51 58 56 62"
          stroke="url(#vhbGoldMedallion)"
          strokeWidth="2.4"
          strokeLinecap="round"
        />

        {/* Vòng tròn huy chương vàng & nền đỏ son ngôi sao vàng */}
        <circle cx="48" cy="33" r="19.5" fill="url(#vhbGoldMedallion)" />
        <circle cx="48" cy="33" r="16" fill="url(#vhbCrimsonCore)" stroke="#FEF3C7" strokeWidth="1.2" />
        <path
          d="M48 21.2L51.3 28.1L58.9 29.1L53.3 34.3L54.7 41.8L48 38.2L41.3 41.8L42.7 34.3L37.1 29.1L44.7 28.1L48 21.2Z"
          fill="#FDE047"
        />
      </svg>
    </div>
  );
}

/**
 * Tờ Giấy khen / Giấy chứng nhận Nghiên cứu Khoa học chuẩn thể thức Việt Nam (Nghị định 98/2023/NĐ-CP):
 * - Sử dụng bộ phông chữ Noto Serif & Be Vietnam Pro hỗ trợ 100% dấu Tiếng Việt nguyên bản (không vỡ dấu tổ hợp).
 * - Bố cục Quốc hiệu – Tiêu ngữ chính tâm, Huy hiệu nguyệt quế sao vàng, văn phong tuyên dương trang trọng.
 * - Tuyệt đối không chèn con dấu giả lập dưới chữ ký Hiệu trưởng; dành khoảng trống chuẩn mực cho chữ ký & con dấu thật khi in.
 */
export function OfficialMeritCertificateView({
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
}) {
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
    typeof window !== 'undefined' ? window.location.origin : 'https://vhbiris.io.vn';
  const verifyUrl = `${origin}/xac-thuc/${encodeURIComponent(meta.certificateSerial)}`;
  const qrSvg = buildQrSvgMarkup(verifyUrl, 86);

  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();

  const cleanSchool = nfc(schoolName || 'Trường Đại học Victoria Hòa Bình');
  const cleanUnit = nfc(unitName || cleanSchool);
  const cleanLeader = nfc(leaderName || 'Chủ nhiệm công trình');
  const cleanRoleLabel = nfc(leaderLabel || 'Chủ nhiệm đề tài');
  const cleanTitle = nfc(title);
  const cleanTitleEn = nfc(titleEn);
  const cleanDecision = nfc(decisionNumber || `${code}/QĐ-VHB-QLKH`);
  const cleanCitation = nfc(meta.achievementCitation);
  const cleanWorkIntro = nfc(meta.workIntroLabel || 'Công trình khoa học:');
  const cleanRegistryLabel = nfc(
    meta.registryLabel || (meta.isMeritAward ? 'Số vào sổ khen thưởng' : 'Số vào sổ cấp')
  );

  // Ghép chức danh & đơn vị tự nhiên, không bị lặp tên Trường nếu unitName đã là tên Trường
  const unitAffiliation =
    cleanUnit.toLowerCase() === cleanSchool.toLowerCase()
      ? cleanSchool
      : `${cleanUnit}, ${cleanSchool}`;

  return (
    <div
      data-testid="official-merit-certificate"
      className="relative rounded-2xl p-1.5 sm:p-2.5 bg-gradient-to-br from-[#C89B27] via-[#F0D78C] to-[#9E7312] shadow-[0_18px_48px_rgba(20,27,69,0.16)] text-slate-900 select-text"
    >
      {/* Viền chỉ đỏ son – vàng kim truyền thống */}
      <div className="rounded-[13px] border-[1.5px] border-[#8B1D1D]/75 bg-gradient-to-br from-[#FFFDF9] via-[#FCF6E4] to-[#FFFDF9] p-1.5 sm:p-2.5">
        {/* Khung hoa văn kép bên trong */}
        <div className="relative rounded-[10px] border-2 border-double border-[#C69926] px-5 py-6 sm:px-11 sm:py-8 overflow-hidden">
          {/* 4 góc hoa văn cổ điển */}
          <CornerFiligree className="absolute top-1.5 left-1.5" />
          <CornerFiligree className="absolute top-1.5 right-1.5 rotate-90" />
          <CornerFiligree className="absolute bottom-1.5 right-1.5 rotate-180" />
          <CornerFiligree className="absolute bottom-1.5 left-1.5 -rotate-90" />

          {/* Hoa văn trống đồng / hoa sen học thuật chìm nhẹ ở tâm */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.038]"
          >
            <svg viewBox="0 0 260 260" className="w-76 h-76 sm:w-[410px] sm:h-[410px] text-[#B48214]">
              <circle cx="130" cy="130" r="118" fill="none" stroke="currentColor" strokeWidth="2.5" />
              <circle
                cx="130"
                cy="130"
                r="96"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeDasharray="5 4"
              />
              <circle cx="130" cy="130" r="64" fill="none" stroke="currentColor" strokeWidth="1.8" />
              <path
                d="M130 22 L144 96 L212 68 L164 123 L234 152 L159 159 L178 230 L130 174 L82 230 L101 159 L26 152 L96 123 L48 68 L116 96 Z"
                fill="currentColor"
              />
            </svg>
          </div>

          <div className="relative z-10 font-serif space-y-4 sm:space-y-5">
            {/* 1. HUY HIỆU & QUỐC HIỆU – TIÊU NGỮ CHÍNH TÂM (CHUẨN PHÔI GIẤY KHEN NĐ 98/2023/NĐ-CP) */}
            <div className="text-center space-y-1">
              <CeremonialLaurelEmblem />
              <p className="text-xs sm:text-[14.5px] font-bold uppercase tracking-[0.06em] text-slate-900 pt-0.5">
                CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
              </p>
              <p className="text-xs sm:text-[14px] font-bold text-slate-900">
                Độc lập - Tự do - Hạnh phúc
              </p>
              <div className="flex items-center justify-center gap-2 pt-0.5" aria-hidden="true">
                <span className="h-[1.2px] w-16 sm:w-20 bg-gradient-to-r from-transparent to-[#B68416]" />
                <span className="w-1.5 h-1.5 rotate-45 bg-[#B68416]" />
                <span className="h-[1.2px] w-16 sm:w-20 bg-gradient-to-l from-transparent to-[#B68416]" />
              </div>
            </div>

            {/* 2. THẨM QUYỀN BAN HÀNH & DANH HIỆU GIẤY KHEN / GIẤY CHỨNG NHẬN */}
            <div className="text-center space-y-1.5 pt-0.5">
              <p className="font-sans text-[11px] sm:text-[12.5px] font-bold uppercase tracking-[0.12em] text-[#1C2766]">
                HIỆU TRƯỞNG {cleanSchool.toUpperCase()}
              </p>
              <p className="font-sans text-[10.5px] sm:text-[11.5px] font-bold uppercase tracking-[0.22em] text-[#9A6B0A]">
                {nfc(meta.honorActionVerb)}
              </p>

              <div className="flex items-center justify-center gap-3.5">
                <span className="hidden sm:block h-[1.5px] w-14 bg-gradient-to-r from-transparent to-[#C69926]" />
                <h2 className="font-serif text-[28px] sm:text-[40px] font-extrabold uppercase tracking-[0.06em] leading-none text-[#B91C1C] drop-shadow-[0_1px_0_rgba(253,230,138,0.9)]">
                  {nfc(meta.honorHeading)}
                </h2>
                <span className="hidden sm:block h-[1.5px] w-14 bg-gradient-to-l from-transparent to-[#C69926]" />
              </div>
            </div>

            {/* 3. ĐỐI TƯỢNG ĐƯỢC KHEN THƯỞNG / CHỨNG NHẬN */}
            <div className="text-center space-y-1.5 px-2 pt-0.5">
              <p className="font-serif text-xl sm:text-[27px] font-bold text-[#141B45] leading-snug">
                {cleanLeader}
              </p>
              <p className="font-sans text-xs sm:text-[13.5px] text-slate-700 leading-relaxed max-w-2xl mx-auto">
                <strong className="text-[#1C2766]">{cleanRoleLabel}</strong>
                {identifierExtra ? ` (${nfc(identifierExtra)})` : ''} – Đơn vị:{' '}
                <strong className="text-slate-900">{unitAffiliation}</strong>
              </p>

              {coContributors?.length > 0 && (
                <p className="font-sans text-xs sm:text-[12.5px] text-slate-700 max-w-2xl mx-auto leading-relaxed">
                  Cùng nhóm nghiên cứu / đồng tác giả:{' '}
                  <strong className="text-slate-900">
                    {coContributors.map((name) => nfc(name)).join(', ')}
                  </strong>
                </p>
              )}

              {supervisors?.length > 0 && (
                <p className="font-sans text-xs sm:text-[12.5px] text-slate-700 max-w-2xl mx-auto leading-relaxed">
                  Giảng viên hướng dẫn khoa học:{' '}
                  <strong className="text-[#141B45]">
                    {supervisors.map((name) => nfc(name)).join(', ')}
                  </strong>
                </p>
              )}
            </div>

            {/* 4. NỘI DUNG THÀNH TÍCH & TÊN ĐỀ TÀI / CÔNG TRÌNH KHOA HỌC */}
            <div className="max-w-3xl mx-auto text-center space-y-3">
              <p className="font-serif text-[13px] sm:text-[15px] text-slate-800 leading-relaxed px-2">
                {cleanCitation}.
              </p>

              <div className="px-4 py-3.5 sm:px-7 sm:py-4 rounded-xl bg-white/88 border border-[#DFC067] shadow-[0_2px_10px_rgba(180,130,20,0.08)] space-y-1.5">
                <p className="font-sans text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#8C620A]">
                  {cleanWorkIntro}
                </p>
                <p className="font-serif text-sm sm:text-[17px] font-bold text-[#141B45] leading-relaxed">
                  “{cleanTitle}”
                </p>
                {cleanTitleEn && (
                  <p className="font-sans text-[11.5px] sm:text-xs italic text-slate-600 leading-relaxed">
                    {cleanTitleEn}
                  </p>
                )}
              </div>

              {/* Huy hiệu kết quả Hội đồng / Giải thưởng đồng bộ tông Vàng kim - Xanh Hoàng gia */}
              {(gradeLabel || averageScore !== null || awardsText) && (
                <div className="font-sans flex flex-wrap items-center justify-center gap-2 pt-0.5">
                  {gradeLabel && (
                    <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#FEF9E7] border border-[#D4AC3A] text-[#141B45] text-xs font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#B48214]" />
                      <span>Xếp loại nghiệm thu: {nfc(gradeLabel)}</span>
                    </span>
                  )}
                  {averageScore !== null && averageScore !== undefined && (
                    <span className="inline-flex items-center px-3.5 py-1 rounded-full bg-[#EEF2FF] border border-[#C7D2FE] text-[#1C2766] text-xs font-bold tabular-nums">
                      Điểm đánh giá Hội đồng: {averageScore}/100
                    </span>
                  )}
                  {awardsText && (
                    <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-gradient-to-r from-amber-100 to-yellow-100 border border-amber-400 text-amber-950 text-xs font-extrabold">
                      <Award className="w-3.5 h-3.5 text-amber-700" />
                      <span>{nfc(awardsText)}</span>
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* 5. CHÂN GIẤY KHEN: SỔ GỐC & MÃ QR (TRÁI) – ĐỊA DANH, NGÀY KÝ & HIỆU TRƯỞNG (PHẢI, KHÔNG ĐỂ DẤU GIẢ) */}
            <div className="pt-4 mt-2 border-t border-[#E2C46C]/80 grid grid-cols-1 md:grid-cols-12 items-start gap-5 font-sans">
              {/* Khối Sổ gốc & Mã QR xác thực đầy đủ, không bị cắt chữ (...) */}
              <div className="md:col-span-7 flex flex-col sm:flex-row sm:items-center gap-3.5 bg-white/80 border border-[#E2C46C]/85 rounded-xl p-3 sm:p-3.5">
                <div
                  className="p-1.5 rounded-lg bg-white border border-[#C69926] shrink-0 self-start sm:self-center shadow-2xs"
                  aria-label="Mã QR đối chiếu sổ gốc văn bằng"
                  dangerouslySetInnerHTML={{ __html: qrSvg }}
                />
                <div className="min-w-0 text-[11.5px] sm:text-xs space-y-1 text-slate-700 leading-snug">
                  <p className="font-extrabold uppercase tracking-wider text-[#141B45] flex items-center gap-1.5">
                    <QrCode className="w-3.5 h-3.5 text-[#3447A5] shrink-0" />
                    <span>Thông tin Vào sổ &amp; Tra cứu Xác thực</span>
                  </p>
                  <p className="break-words">
                    Quyết định số: <strong className="text-slate-900">{cleanDecision}</strong>
                  </p>
                  <p className="break-words">
                    Số hiệu:{' '}
                    <strong className="font-mono text-[#991B1B] font-extrabold">
                      {meta.certificateSerial}
                    </strong>
                  </p>
                  <p className="break-words">
                    {cleanRegistryLabel}:{' '}
                    <strong className="font-mono text-slate-900">{meta.registryBookNo}</strong>
                  </p>
                  <p className="break-words text-[11px] text-slate-600">
                    Mã hồ sơ: <strong className="font-mono text-slate-800">{nfc(code)}</strong> · Cổng xác thực:{' '}
                    <strong className="font-mono text-[#1C2766]">vhbiris.io.vn/xac-thuc</strong>
                  </p>
                </div>
              </div>

              {/* Khối chữ ký Hiệu trưởng chuẩn thể thức hành chính (để trống vùng ký & đóng dấu thật) */}
              <div className="md:col-span-5 text-center flex flex-col justify-between pt-1">
                <div className="space-y-1">
                  <p className="font-serif italic text-xs sm:text-[13px] text-slate-700">
                    Hòa Bình, ngày {dd} tháng {mm} năm {yyyy}
                  </p>
                  <p className="text-[13px] sm:text-[14px] font-extrabold uppercase tracking-[0.08em] text-[#141B45]">
                    HIỆU TRƯỞNG
                  </p>
                </div>

                {/* Khoảng trống chuẩn cho chữ ký và con dấu đỏ chính thức khi in ấn */}
                <div className="h-16 sm:h-20" aria-hidden="true" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
