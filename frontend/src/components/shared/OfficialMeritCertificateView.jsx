import { buildOfficialCertificateMeta } from '../../lib/certificateSerial.js';
import { buildQrSvgMarkup } from '../../lib/qrSvg.js';

function nfc(val = '') {
  return String(val ?? '').normalize('NFC');
}

/**
 * Hoa văn Góc sóng Guilloché đồng tâm (đỏ cam truyền thống ở 4 góc phôi Giấy khen Việt Nam).
 */
function GuillocheWaveCorner({ className = '' }) {
  const arcs = [14, 20, 26, 32, 38, 44, 50, 56, 62, 68, 74];
  return (
    <svg
      viewBox="0 0 84 84"
      fill="none"
      aria-hidden="true"
      className={`w-13 h-13 sm:w-18 sm:h-18 pointer-events-none select-none ${className}`}
    >
      <rect width="84" height="84" fill="#FFFDF9" fillOpacity="0.65" />
      {arcs.map((r, idx) => (
        <path
          key={r}
          d={`M 0 ${r} Q ${r * 0.56} ${r * 0.56} ${r} 0`}
          stroke={idx % 2 === 0 ? '#C2410C' : '#D97706'}
          strokeWidth="1.15"
          strokeOpacity={0.78 - idx * 0.035}
          fill="none"
        />
      ))}
      {arcs.slice(0, 8).map((r) => (
        <path
          key={`inner-${r}`}
          d={`M 0 ${r + 3} C ${r * 0.35} ${r * 0.85}, ${r * 0.85} ${r * 0.35}, ${r + 3} 0`}
          stroke="#9A3412"
          strokeWidth="0.7"
          strokeOpacity="0.45"
          fill="none"
        />
      ))}
    </svg>
  );
}

/**
 * Khung diềm hoa văn dây xoắn Guilloché Cam Vàng bao quanh 4 cạnh phôi Giấy khen A4.
 */
function GuillocheLaceFrame() {
  return (
    <svg
      className="pointer-events-none select-none absolute inset-0 w-full h-full"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <pattern
          id="vhbGuillocheH"
          width="24"
          height="13"
          patternUnits="userSpaceOnUse"
        >
          <rect width="24" height="13" fill="#FEF7E6" />
          <path
            d="M0 6.5 C6 0, 18 0, 24 6.5 C18 13, 6 13, 0 6.5 Z"
            fill="none"
            stroke="#D97706"
            strokeWidth="1.3"
          />
          <path
            d="M-12 6.5 C-6 0, 6 0, 12 6.5 C6 13, -6 13, -12 6.5 M12 6.5 C18 0, 30 0, 36 6.5 C30 13, 18 13, 12 6.5"
            fill="none"
            stroke="#B45309"
            strokeWidth="1"
            strokeOpacity="0.8"
          />
          <circle cx="12" cy="6.5" r="1.4" fill="#D97706" />
        </pattern>
        <pattern
          id="vhbGuillocheV"
          width="13"
          height="24"
          patternUnits="userSpaceOnUse"
        >
          <rect width="13" height="24" fill="#FEF7E6" />
          <path
            d="M6.5 0 C13 6, 13 18, 6.5 24 C0 18, 0 6, 6.5 0 Z"
            fill="none"
            stroke="#D97706"
            strokeWidth="1.3"
          />
          <path
            d="M6.5 -12 C13 -6, 13 6, 6.5 12 C0 6, 0 -6, 6.5 -12 M6.5 12 C13 18, 13 30, 6.5 36 C0 30, 0 18, 6.5 12"
            fill="none"
            stroke="#B45309"
            strokeWidth="1"
            strokeOpacity="0.8"
          />
          <circle cx="6.5" cy="12" r="1.4" fill="#D97706" />
        </pattern>
      </defs>

      <rect x="0" y="0" width="100%" height="13" fill="url(#vhbGuillocheH)" />
      <rect x="0" y="calc(100% - 13px)" width="100%" height="13" fill="url(#vhbGuillocheH)" />
      <rect x="0" y="0" width="13" height="100%" fill="url(#vhbGuillocheV)" />
      <rect x="calc(100% - 13px)" y="0" width="13" height="100%" fill="url(#vhbGuillocheV)" />

      <rect
        x="14.5"
        y="14.5"
        width="calc(100% - 29px)"
        height="calc(100% - 29px)"
        fill="none"
        stroke="#D97706"
        strokeWidth="0.95"
        strokeOpacity="0.65"
      />
    </svg>
  );
}

/**
 * Họa tiết Trống đồng Đông Sơn chìm chính tâm phôi Giấy khen A4.
 */
function DongSonBronzeDrumWatermark() {
  const starPoints = [];
  const rays = 14;
  for (let i = 0; i < rays * 2; i += 1) {
    const r = i % 2 === 0 ? 46 : 19;
    const angle = (i * Math.PI) / rays - Math.PI / 2;
    starPoints.push(`${(200 + r * Math.cos(angle)).toFixed(1)},${(200 + r * Math.sin(angle)).toFixed(1)}`);
  }

  const radialTicks = Array.from({ length: 36 }, (_, idx) => idx * 10);
  const dotAngles = Array.from({ length: 28 }, (_, idx) => (idx * 360) / 28);
  const fretAngles = Array.from({ length: 20 }, (_, idx) => (idx * 360) / 20);
  const birdAngles = [25, 115, 205, 295];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 flex items-center justify-center overflow-hidden opacity-[0.18]"
    >
      <svg
        viewBox="0 0 400 400"
        className="w-[300px] h-[300px] sm:w-[430px] sm:h-[430px] text-[#D49B35]"
        fill="none"
      >
        <circle cx="200" cy="200" r="54" fill="#F6D88B" fillOpacity="0.45" />
        <polygon points={starPoints.join(' ')} fill="currentColor" fillOpacity="0.65" />
        <circle cx="200" cy="200" r="11" fill="#FFFDF9" stroke="currentColor" strokeWidth="2" />

        {[56, 66, 86, 94, 122, 130, 174, 184, 194].map((r, i) => (
          <circle
            key={r}
            cx="200"
            cy="200"
            r={r}
            stroke="currentColor"
            strokeWidth={i % 2 === 0 ? '1.5' : '1'}
          />
        ))}

        {dotAngles.map((deg) => {
          const rad = (deg * Math.PI) / 180;
          const cx = 200 + 76 * Math.cos(rad);
          const cy = 200 + 76 * Math.sin(rad);
          return (
            <circle
              key={`dot-${deg}`}
              cx={cx}
              cy={cy}
              r="3.2"
              stroke="currentColor"
              strokeWidth="1.2"
            />
          );
        })}

        {fretAngles.map((deg) => (
          <g key={`fret-${deg}`} transform={`rotate(${deg} 200 200)`}>
            <rect
              x="193"
              y="88"
              width="14"
              height="16"
              rx="1"
              stroke="currentColor"
              strokeWidth="1.3"
            />
            <path d="M196 93 H204 V99 H199" stroke="currentColor" strokeWidth="1.2" />
          </g>
        ))}

        {radialTicks.map((deg) => (
          <g key={`tick-${deg}`} transform={`rotate(${deg} 200 200)`}>
            <line x1="200" y1="6" x2="200" y2="16" stroke="currentColor" strokeWidth="1.1" />
            <line x1="200" y1="66" x2="205" y2="56" stroke="currentColor" strokeWidth="1" />
          </g>
        ))}

        {birdAngles.map((deg) => (
          <g key={`bird-${deg}`} transform={`rotate(${deg} 200 200)`}>
            <path
              d="M174 48 L226 48 M194 48 L182 28 L198 43 L206 27 L204 48 L216 64 L198 52 Z M226 48 L242 45"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        ))}
      </svg>
    </div>
  );
}

function resolveTeamMemberLabel(categoryKey = 'lecturer_project') {
  if (categoryKey === 'publication') return 'Đồng tác giả';
  if (categoryKey === 'teaching_material') return 'Thành viên biên soạn';
  if (categoryKey === 'ip_asset') return 'Đồng tác giả sáng chế / giải pháp';
  return 'Thành viên đề tài';
}

/**
 * Phôi Giấy khen / Giấy chứng nhận chuẩn Khung Bằng khen Khổ A4 Ngang (297mm × 210mm, tỷ lệ 297:210):
 * - Không logo đầu trang, nền Trống đồng Đông Sơn chìm, viền diềm dây xoắn cam vàng & 4 góc sóng Guilloché.
 * - Hiển thị đầy đủ Chủ nhiệm + Thành viên nhóm nghiên cứu (+ Giảng viên hướng dẫn đối với đề tài SV).
 * - Đúng kích thước tỷ lệ khung bằng khen A4 tiêu chuẩn (29,7cm × 21,0cm) cả khi xem trên màn hình lẫn khi in đóng khung.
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
  const qrSvg = buildQrSvgMarkup(verifyUrl, 62);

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
  const teamLabel = resolveTeamMemberLabel(categoryKey);
  const cleanCoMembers = (coContributors || []).map((name) => nfc(name)).filter(Boolean);
  const cleanSupervisors = (supervisors || []).map((name) => nfc(name)).filter(Boolean);
  const isProjectCategory =
    categoryKey === 'lecturer_project' || categoryKey === 'student_project';

  const unitAffiliation =
    cleanUnit.toLowerCase() === cleanSchool.toLowerCase()
      ? cleanSchool
      : `${cleanUnit} – ${cleanSchool}`;

  const evalSummaryParts = [
    gradeLabel ? `Xếp loại nghiệm thu: ${nfc(gradeLabel)}` : '',
    averageScore !== null && averageScore !== undefined ? `Điểm Hội đồng: ${averageScore}/100` : '',
    awardsText ? `Danh hiệu: ${nfc(awardsText)}` : '',
  ].filter(Boolean);

  return (
    <div className="w-full max-w-[920px] mx-auto">
      <div
        data-testid="official-merit-certificate"
        className="relative w-full md:aspect-[297/210] rounded-md bg-[#FFFDF9] shadow-[0_16px_44px_rgba(20,27,69,0.16)] border border-[#E5B869] overflow-hidden text-slate-900 select-text flex flex-col"
      >
        {/* Viền diềm dây xoắn cam vàng truyền thống */}
        <GuillocheLaceFrame />

        {/* 4 góc sóng quạt Guilloché đồng tâm */}
        <GuillocheWaveCorner className="absolute top-0 left-0 z-10" />
        <GuillocheWaveCorner className="absolute top-0 right-0 rotate-90 z-10" />
        <GuillocheWaveCorner className="absolute bottom-0 right-0 rotate-180 z-10" />
        <GuillocheWaveCorner className="absolute bottom-0 left-0 -rotate-90 z-10" />

        {/* Họa tiết Trống đồng Đông Sơn chìm chính giữa */}
        <DongSonBronzeDrumWatermark />

        {/* Bố cục chuẩn Tờ A4 Ngang (297mm x 210mm) */}
        <div className="relative z-20 flex-1 font-serif px-6 py-6 sm:px-12 sm:py-8 flex flex-col justify-between">
          {/* 1. QUỐC HIỆU – CƠ QUAN TRAO TẶNG – DANH HIỆU (KHÔNG LOGO) */}
          <div className="text-center space-y-1">
            <p className="text-[11.5px] sm:text-[13.5px] font-semibold uppercase tracking-[0.05em] text-slate-900">
              CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
            </p>
            <p className="text-[11.5px] sm:text-[13.5px] font-bold text-slate-900">
              Độc lập - Tự do - Hạnh phúc
            </p>
            <div className="w-28 sm:w-34 h-[1px] bg-slate-800 mx-auto my-1" />

            <p className="pt-1 text-xs sm:text-[14.5px] font-bold uppercase tracking-[0.04em] text-[#C81E1E]">
              HIỆU TRƯỞNG {cleanSchool.toUpperCase()}
            </p>

            <p className="text-[11px] sm:text-[13.5px] font-semibold uppercase tracking-[0.08em] text-slate-900">
              {nfc(meta.honorActionVerb)}
            </p>

            <h2 className="text-[28px] sm:text-[40px] font-extrabold uppercase tracking-[0.05em] leading-none pt-0.5 text-[#DF1B1B]">
              {nfc(meta.honorHeading)}
            </h2>
          </div>

          {/* 2. CHỦ NHIỆM ĐỀ TÀI (GV HOẶC SV) -> CÁC THÀNH VIÊN ĐỀ TÀI Ở NGAY DƯỚI -> ĐƠN VỊ -> THÀNH TÍCH */}
          <div className="text-center space-y-1.5 my-2.5 sm:my-3 max-w-3xl mx-auto px-2">
            {/* Dòng 1: Người Chủ nhiệm đề tài (Giảng viên hoặc Sinh viên chịu trách nhiệm chính) */}
            <p className="leading-snug text-slate-950">
              <span className="text-sm sm:text-[17px] font-semibold text-slate-800">
                {cleanRoleLabel}:
              </span>{' '}
              <strong className="text-lg sm:text-[24px] font-extrabold text-slate-950">
                {cleanLeader}
              </strong>
              {categoryKey === 'student_project' && identifierExtra ? (
                <span className="text-xs sm:text-[14.5px] font-semibold text-slate-800">
                  {' '}
                  ({nfc(identifierExtra)})
                </span>
              ) : null}
            </p>

            {/* Dòng 2: Các thành viên của đề tài (nằm ngay bên dưới người Chủ nhiệm) */}
            {cleanCoMembers.length > 0 ? (
              <p className="text-xs sm:text-[14.5px] text-slate-900 leading-snug">
                <span className="font-semibold text-slate-800">{teamLabel}:</span>{' '}
                <strong className="font-bold text-slate-950">
                  {cleanCoMembers.join(', ')}
                </strong>
              </p>
            ) : isProjectCategory ? (
              <p className="text-xs sm:text-[13.5px] text-slate-800 leading-snug">
                <span className="font-semibold">{teamLabel}:</span>{' '}
                <span className="italic">Thực hiện độc lập (không có thành viên phụ)</span>
              </p>
            ) : null}

            {/* Dòng 3: Giảng viên hướng dẫn (đối với Đề tài NCKH Sinh viên) */}
            {cleanSupervisors.length > 0 && (
              <p className="text-xs sm:text-[14px] text-slate-900 leading-snug">
                <span className="font-semibold text-slate-800">Giảng viên hướng dẫn:</span>{' '}
                <strong className="font-bold text-slate-950">
                  {cleanSupervisors.join(', ')}
                </strong>
              </p>
            )}

            {/* Dòng 4: Đơn vị công tác / Khoa quản lý (tách riêng, không gắn nhầm với nhãn Chủ nhiệm đề tài) */}
            <p className="text-xs sm:text-[14px] text-slate-800 leading-snug">
              <span className="font-semibold">Đơn vị:</span>{' '}
              <strong className="font-bold text-slate-900">{unitAffiliation}</strong>
              {categoryKey !== 'student_project' && identifierExtra
                ? ` · ${nfc(identifierExtra)}`
                : ''}
            </p>

            <p className="pt-1 text-[13px] sm:text-[15.5px] font-bold text-slate-950 leading-snug">
              {cleanCitation}
            </p>

            <p className="text-xs sm:text-[15px] font-bold text-[#141B45] leading-snug">
              Công trình: “{cleanTitle}”
            </p>

            {cleanTitleEn && (
              <p className="text-[11px] sm:text-[12.5px] italic text-slate-700 leading-snug">
                ({cleanTitleEn})
              </p>
            )}

            {evalSummaryParts.length > 0 && (
              <p className="text-[11.5px] sm:text-[13px] italic font-semibold text-[#7C2D12]">
                {evalSummaryParts.join(' · ')}
              </p>
            )}
          </div>

          {/* 3. CHÂN GIẤY KHEN: SỐ QUYẾT ĐỊNH & MÃ QR GÓC TRÁI – NGÀY KÝ & HIỆU TRƯỞNG GÓC PHẢI */}
          <div className="pt-1 grid grid-cols-1 sm:grid-cols-12 items-end gap-3">
            <div className="sm:col-span-7 flex items-end gap-2.5">
              <div
                className="p-1 bg-white/95 border border-[#D99B26] rounded shrink-0"
                aria-label="Mã QR tra cứu giấy khen"
                dangerouslySetInnerHTML={{ __html: qrSvg }}
              />
              <div className="text-[10.5px] sm:text-[12px] italic text-slate-800 space-y-0.5 leading-snug">
                <p>
                  {meta.isMeritAward ? 'QĐ khen thưởng số:' : 'Quyết định công nhận số:'}{' '}
                  <strong className="font-semibold text-slate-950">{cleanDecision}</strong>
                </p>
                <p>
                  Số hiệu:{' '}
                  <strong className="not-italic font-mono text-[10.5px] sm:text-[11.5px] font-bold text-[#991B1B]">
                    {meta.certificateSerial}
                  </strong>
                </p>
                <p className="text-[10px] sm:text-[11px] text-slate-700">
                  {nfc(meta.registryLabel || 'Số vào sổ')}:{' '}
                  <span className="not-italic font-mono font-semibold">{meta.registryBookNo}</span>
                  {' · '}
                  <span className="not-italic font-mono text-slate-800">vhbiris.io.vn/xac-thuc</span>
                </p>
              </div>
            </div>

            <div className="sm:col-span-5 text-center space-y-0.5">
              <p className="italic text-xs sm:text-[13.5px] text-slate-900">
                Hòa Bình, ngày {dd} tháng {mm} năm {yyyy}
              </p>
              <p className="text-[12.5px] sm:text-[14.5px] font-bold uppercase tracking-[0.04em] text-slate-950">
                HIỆU TRƯỞNG
              </p>
              <div className="h-14 sm:h-17" aria-hidden="true" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
