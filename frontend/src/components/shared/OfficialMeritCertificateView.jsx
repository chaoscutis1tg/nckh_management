import { Award, CheckCircle2, QrCode, ShieldCheck } from 'lucide-react';
import { buildOfficialCertificateMeta } from '../../lib/certificateSerial.js';
import { buildQrSvgMarkup } from '../../lib/qrSvg.js';

function CornerOrnament({ className = '' }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={`w-10 h-10 sm:w-13 sm:h-13 text-[#B8860B] pointer-events-none select-none ${className}`}
    >
      <path
        d="M4 60V16C4 9.373 9.373 4 16 4h44"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M11 52V20c0-4.97 4.03-9 9-9h32"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeDasharray="3 2"
      />
      <circle cx="16" cy="16" r="4.5" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M25 8c3 5 8 8 15 8-7 0-12 3-15 8-3-5-8-8-15-8 7 0 12-3 15-8Z"
        fill="currentColor"
        fillOpacity="0.28"
      />
    </svg>
  );
}

/**
 * Tờ Giấy khen / Giấy chứng nhận Nghiên cứu Khoa học chuẩn Đại học Việt Nam:
 * - Khung hoa văn Vàng kim kép (Gold Filigree) + Xanh Hoàng gia VHB trên nền giấy kem lụa trang trọng.
 * - Hiển thị đầy đủ Số hiệu Giấy khen hợp lệ (`GK-VHB/2026/...`), Số vào sổ cấp phát (`.../SĐK-KT&KHCN`),
 *   Số Quyết định công nhận, Mã QR Vector đối chiếu trực tuyến và Dấu đỏ chứng thực điện tử của Trường.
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
  isOfficiallyVerified = true,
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
  const qrSvg = buildQrSvgMarkup(verifyUrl, 84);

  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();
  const decisionText = decisionNumber || `${code}/QĐ-VHB-QLKH`;

  return (
    <div
      data-testid="official-merit-certificate"
      className="relative rounded-2xl p-1.5 sm:p-2.5 bg-gradient-to-br from-[#D4AF37] via-[#F3E5AB] to-[#AA7C11] shadow-[0_14px_40px_rgba(20,27,69,0.18)] text-slate-900 select-text"
    >
      {/* Lớp khung trung gian Xanh Hoàng gia */}
      <div className="rounded-[13px] border-[1.5px] border-[#1C2766] bg-gradient-to-br from-[#FFFDF8] via-[#FDF7E4] to-[#FFFDF9] p-1.5 sm:p-2">
        {/* Lớp khung hoa văn trong cùng */}
        <div className="relative rounded-[10px] border-2 border-double border-[#C59B27] px-4 py-5 sm:px-9 sm:py-7 overflow-hidden">
          {/* 4 góc hoa văn cổ điển */}
          <CornerOrnament className="absolute top-1.5 left-1.5" />
          <CornerOrnament className="absolute top-1.5 right-1.5 rotate-90" />
          <CornerOrnament className="absolute bottom-1.5 right-1.5 rotate-180" />
          <CornerOrnament className="absolute bottom-1.5 left-1.5 -rotate-90" />

          {/* Họa tiết hoa văn mặt trời / hoa sen học thuật chìm ở tâm bằng khen */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.045]"
          >
            <svg viewBox="0 0 240 240" className="w-72 h-72 sm:w-96 sm:h-96 text-[#B8860B]">
              <circle cx="120" cy="120" r="108" fill="none" stroke="currentColor" strokeWidth="3" />
              <circle
                cx="120"
                cy="120"
                r="86"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeDasharray="6 4"
              />
              <circle cx="120" cy="120" r="56" fill="none" stroke="currentColor" strokeWidth="2" />
              <path
                d="M120 20 L134 88 L198 62 L152 114 L216 142 L147 148 L164 214 L120 162 L76 214 L93 148 L24 142 L88 114 L42 62 L106 88 Z"
                fill="currentColor"
              />
            </svg>
          </div>

          <div className="relative z-10 space-y-4 sm:space-y-5 font-serif">
            {/* HÀNG ĐẦU: TRƯỜNG CHỦ QUẢN - HUY CHƯƠNG SAO VÀNG - QUỐC HIỆU TIÊU NGỮ */}
            <div className="grid grid-cols-1 md:grid-cols-11 items-start gap-3 text-center pt-1">
              <div className="md:col-span-5 space-y-0.5">
                <p className="text-[10.5px] sm:text-xs font-sans font-semibold tracking-wider uppercase text-slate-600">
                  Bộ Giáo dục và Đào tạo
                </p>
                <p className="text-xs sm:text-[13.5px] font-bold uppercase tracking-wide text-[#141B45]">
                  {schoolName}
                </p>
                <div className="w-28 h-[1.5px] bg-gradient-to-r from-transparent via-[#B8860B] to-transparent mx-auto my-1" />
                <p className="font-sans text-[11px] font-bold text-[#9A3412]">
                  Số hiệu: <span className="font-mono">{meta.certificateSerial}</span>
                </p>
              </div>

              <div className="md:col-span-1 flex justify-center">
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-gradient-to-b from-amber-300 via-amber-500 to-amber-700 p-0.5 shadow-md ring-2 ring-amber-200/90 flex items-center justify-center">
                  <div className="w-full h-full rounded-full border border-amber-100/80 flex items-center justify-center text-white">
                    <Award className="w-6 h-6 sm:w-7 sm:h-7 drop-shadow-xs" />
                  </div>
                </div>
              </div>

              <div className="md:col-span-5 space-y-0.5">
                <p className="text-xs sm:text-[13.5px] font-bold uppercase tracking-wide text-slate-900">
                  Cộng hòa Xã hội Chủ nghĩa Việt Nam
                </p>
                <p className="text-xs sm:text-[13.5px] font-bold text-slate-900">
                  Độc lập - Tự do - Hạnh phúc
                </p>
                <div className="w-36 h-[1.5px] bg-gradient-to-r from-transparent via-slate-700 to-transparent mx-auto my-1" />
                <p className="font-sans text-[11px] italic text-slate-600">
                  Quyết định số: <strong className="not-italic text-slate-800">{decisionText}</strong>
                </p>
              </div>
            </div>

            {/* TIÊU ĐỀ DANH VỊ: HIỆU TRƯỞNG ... TẶNG GIẤY KHEN / CẤP GIẤY CHỨNG NHẬN */}
            <div className="text-center space-y-1.5 pt-1">
              <p className="font-sans text-[11px] sm:text-xs font-extrabold uppercase tracking-[0.18em] text-[#1C2766]">
                Hiệu trưởng {schoolName}
              </p>

              <div className="flex items-center justify-center gap-3">
                <span className="hidden sm:block h-[1.5px] w-14 bg-gradient-to-r from-transparent to-[#C59B27]" />
                <h2 className="text-2xl sm:text-4xl font-black uppercase tracking-[0.14em] text-[#B91C1C] drop-shadow-[0_1px_0_rgba(253,224,71,0.8)]">
                  {meta.honorHeading}
                </h2>
                <span className="hidden sm:block h-[1.5px] w-14 bg-gradient-to-l from-transparent to-[#C59B27]" />
              </div>
            </div>

            {/* KHỐI VINH DANH CÁ NHÂN & TẬP THỂ NGHIÊN CỨU */}
            <div className="text-center space-y-1.5 px-2">
              <p className="text-xs sm:text-sm italic text-slate-600">{meta.honorActionVerb}:</p>
              <p className="text-xl sm:text-[26px] font-extrabold text-[#141B45] tracking-tight leading-snug">
                {leaderName || 'Chủ nhiệm công trình'}
              </p>
              <p className="font-sans text-xs sm:text-[13px] text-slate-700">
                <strong className="text-[#1C2766]">{leaderLabel}</strong> · Đơn vị:{' '}
                <strong className="text-slate-900">{unitName}</strong>
                {identifierExtra ? ` · ${identifierExtra}` : ''}
              </p>

              {coContributors?.length > 0 && (
                <p className="font-sans text-xs text-slate-700 max-w-2xl mx-auto">
                  Cùng nhóm nghiên cứu / đồng tác giả:{' '}
                  <strong className="text-slate-900">{coContributors.join(', ')}</strong>
                </p>
              )}

              {supervisors?.length > 0 && (
                <p className="font-sans text-xs text-slate-700 max-w-2xl mx-auto">
                  Giảng viên hướng dẫn khoa học:{' '}
                  <strong className="text-[#141B45]">{supervisors.join(', ')}</strong>
                </p>
              )}
            </div>

            {/* KHỐI LÝ DO KHEN THƯỞNG & TÊN ĐỀ TÀI / CÔNG TRÌNH */}
            <div className="max-w-3xl mx-auto text-center space-y-2.5">
              <p className="text-xs sm:text-[14px] text-slate-800 leading-relaxed">
                {meta.achievementCitation} (Năm học / Năm công bố:{' '}
                <strong className="text-slate-950">{academicYear}</strong>) với công trình:
              </p>

              <div className="px-4 py-3 sm:px-6 sm:py-3.5 rounded-xl bg-white/85 border border-[#E5C158] shadow-2xs space-y-1">
                <p className="text-sm sm:text-[16px] font-bold text-[#141B45] leading-snug">
                  “{title}”
                </p>
                {titleEn && (
                  <p className="font-sans text-[11.5px] italic text-slate-600">{titleEn}</p>
                )}
              </div>

              {/* Dải huy hiệu xếp loại / điểm Hội đồng / giải thưởng */}
              {(gradeLabel || averageScore !== null || awardsText) && (
                <div className="font-sans flex flex-wrap items-center justify-center gap-2 pt-0.5">
                  {gradeLabel && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-50 border border-red-200 text-[#991B1B] text-xs font-bold">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#B91C1C]" />
                      <span>Xếp loại Hội đồng: {gradeLabel}</span>
                    </span>
                  )}
                  {averageScore !== null && averageScore !== undefined && (
                    <span className="inline-flex items-center px-3 py-1 rounded-full bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold tabular-nums">
                      Điểm đánh giá: {averageScore}/100
                    </span>
                  )}
                  {awardsText && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-amber-100 to-yellow-100 border border-amber-400 text-amber-950 text-xs font-extrabold">
                      <Award className="w-3.5 h-3.5 text-amber-700" />
                      <span>{awardsText}</span>
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* CHÂN BẰNG KHEN: SỔ ĐĂNG KÝ + MÃ QR (TRÁI) & CHỮ KÝ + DẤU ĐỎ CHỨNG THỰC (PHẢI) */}
            <div className="pt-3 mt-2 border-t border-[#E5C158]/75 grid grid-cols-1 sm:grid-cols-12 items-end gap-4 font-sans">
              <div className="sm:col-span-7 flex items-center gap-3.5 bg-white/75 border border-[#E5C158]/80 rounded-xl p-2.5 sm:p-3">
                <div
                  className="p-1.5 rounded-lg bg-white border border-[#C59B27] shrink-0 shadow-2xs"
                  aria-label="Mã QR đối chiếu số hiệu giấy khen"
                  dangerouslySetInnerHTML={{ __html: qrSvg }}
                />
                <div className="min-w-0 text-[11px] sm:text-xs space-y-0.5 text-slate-700">
                  <p className="font-extrabold uppercase tracking-wider text-[#141B45] flex items-center gap-1">
                    <QrCode className="w-3.5 h-3.5 text-[#3447A5] shrink-0" />
                    <span>Chứng thực &amp; Tra cứu Sổ gốc</span>
                  </p>
                  <p className="truncate">
                    Số hiệu {meta.isMeritAward ? 'Giấy khen' : 'GCN'}:{' '}
                    <strong className="font-mono text-[#991B1B] font-extrabold">
                      {meta.certificateSerial}
                    </strong>
                  </p>
                  <p className="truncate">
                    Số vào sổ cấp: <strong className="font-mono text-slate-900">{meta.registryBookNo}</strong>
                  </p>
                  <p className="truncate text-[11px] text-slate-600">
                    Mã hồ sơ KH&amp;CN: <strong className="font-mono text-slate-800">{code}</strong> · Cổng:{' '}
                    <strong className="font-mono text-[#1C2766]">vhbiris.io.vn/xac-thuc</strong>
                  </p>
                </div>
              </div>

              <div className="sm:col-span-5 text-center space-y-1.5">
                <p className="font-serif italic text-xs text-slate-700">
                  Hòa Bình, ngày {dd} tháng {mm} năm {yyyy}
                </p>
                <p className="text-xs sm:text-[13px] font-extrabold uppercase tracking-wider text-[#141B45]">
                  Hiệu trưởng
                </p>

                {/* Dấu chứng thực điện tử đỏ tròn trang nhã */}
                <div className="py-1 flex justify-center">
                  <div
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border-2 border-double -rotate-2 shadow-2xs ${
                      isOfficiallyVerified
                        ? 'border-red-600/85 bg-red-50/80 text-red-700'
                        : 'border-amber-600/85 bg-amber-50/80 text-amber-800'
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <div className="text-left leading-tight">
                      <p className="text-[9.5px] font-extrabold uppercase tracking-wider">
                        {isOfficiallyVerified
                          ? 'Đã Xác Thực Sổ Gốc Điện Tử'
                          : 'Hồ Sơ Đang Thẩm Định / Thực Hiện'}
                      </p>
                      <p className="text-[9px] font-bold uppercase opacity-90">
                        ĐH Victoria Hòa Bình · QLKH&amp;XB
                      </p>
                    </div>
                  </div>
                </div>

                <p className="text-[11.5px] font-bold uppercase text-[#141B45]">
                  {schoolName}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
