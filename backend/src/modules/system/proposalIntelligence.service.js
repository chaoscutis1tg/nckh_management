import { ROLES } from '../../config/permissions.js';
import { ApiError } from '../../shared/utils/apiResponse.js';
import { normalizeVietnamese } from '../../shared/utils/vietnamese.js';
import { Project } from '../projects/project.model.js';
import { StudentProject } from '../student-projects/studentProject.model.js';

const ACADEMIC_STOPWORDS = new Set([
  'nghien',
  'cuu',
  'xay',
  'dung',
  'ung',
  'giai',
  'phap',
  'phat',
  'trien',
  'he',
  'thong',
  'tai',
  'truong',
  'dai',
  'hoc',
  'victoria',
  'hoa',
  'binh',
  'vhb',
  'sinh',
  'vien',
  'giang',
  'khoa',
  'cong',
  'nghe',
  'danh',
  'gia',
  'mot',
  'so',
  'cho',
  'cua',
  'tren',
  'vao',
  'va',
  'trong',
  'theo',
  'voi',
  'nham',
  'nang',
  'cao',
  'hieu',
  'qua',
  'thuc',
  'trang',
  'de',
  'xuat',
  'mo',
  'hinh',
  'quy',
  'trinh',
]);

const PROJECT_STATUS_TEXT = {
  de_xuat: 'Đề xuất mới',
  thuyet_minh: 'Đã qua sơ duyệt Khoa',
  dang_thuc_hien: 'Đang thực hiện',
  da_nghiem_thu: 'Đã nghiệm thu',
  tam_dung: 'Tạm dừng',
  huy_bo: 'Đã hủy bỏ',
};

/**
 * 1. Đánh giá trạng thái Đợt Mở / Đóng Cổng Đăng ký Đề tài Trực tuyến theo thời gian thực.
 */
export function evaluateProposalWindowStatus(settings = {}, referenceDate = new Date()) {
  const enabled = settings.proposalWindowEnabled !== false;
  const windowName =
    String(settings.proposalWindowName || '').trim() ||
    `Đợt tiếp nhận đề xuất NCKH năm học ${settings.currentAcademicYear || '2026-2027'}`;
  const closedNote =
    String(settings.proposalClosedNote || '').trim() ||
    'Đợt tiếp nhận thuyết minh đề xuất trực tuyến hiện đã khép lại. Vui lòng liên hệ Phòng QLKH&XB nếu cần hỗ trợ ngoại lệ.';
  const allowLate = Boolean(settings.proposalAllowLateSubmission);

  const nowTs = referenceDate.getTime();
  const openTs = settings.proposalOpenAt ? new Date(settings.proposalOpenAt).getTime() : null;
  const deadlineTs = settings.proposalDeadlineAt
    ? new Date(settings.proposalDeadlineAt).getTime()
    : null;
  const validOpen = openTs !== null && !Number.isNaN(openTs);
  const validDeadline = deadlineTs !== null && !Number.isNaN(deadlineTs);

  if (!enabled) {
    return {
      state: 'closed',
      canSubmit: false,
      isLate: false,
      windowName,
      openAt: validOpen ? new Date(openTs).toISOString() : null,
      deadlineAt: validDeadline ? new Date(deadlineTs).toISOString() : null,
      remainingMs: null,
      allowLateSubmission: allowLate,
      message: closedNote,
    };
  }

  if (validOpen && nowTs < openTs) {
    const openFmt = new Date(openTs).toLocaleString('vi-VN');
    return {
      state: 'upcoming',
      canSubmit: false,
      isLate: false,
      windowName,
      openAt: new Date(openTs).toISOString(),
      deadlineAt: validDeadline ? new Date(deadlineTs).toISOString() : null,
      remainingMs: openTs - nowTs,
      allowLateSubmission: allowLate,
      message: `${windowName} chưa đến thời điểm mở cổng (dự kiến mở từ ${openFmt}).`,
    };
  }

  if (validDeadline && nowTs > deadlineTs) {
    const deadlineFmt = new Date(deadlineTs).toLocaleString('vi-VN');
    if (allowLate) {
      return {
        state: 'grace_late',
        canSubmit: true,
        isLate: true,
        windowName,
        openAt: validOpen ? new Date(openTs).toISOString() : null,
        deadlineAt: new Date(deadlineTs).toISOString(),
        remainingMs: 0,
        allowLateSubmission: true,
        message: `Đã quá hạn chót (${deadlineFmt}) của ${windowName}. Hệ thống vẫn cho phép nộp bổ sung nhưng hồ sơ sẽ được gắn nhãn [Nộp sau hạn].`,
      };
    }
    return {
      state: 'closed',
      canSubmit: false,
      isLate: false,
      windowName,
      openAt: validOpen ? new Date(openTs).toISOString() : null,
      deadlineAt: new Date(deadlineTs).toISOString(),
      remainingMs: 0,
      allowLateSubmission: false,
      message: `Đã hết hạn nhận thuyết minh trực tuyến của ${windowName} (hạn chót: ${deadlineFmt}). ${closedNote}`,
    };
  }

  return {
    state: 'open',
    canSubmit: true,
    isLate: false,
    windowName,
    openAt: validOpen ? new Date(openTs).toISOString() : null,
    deadlineAt: validDeadline ? new Date(deadlineTs).toISOString() : null,
    remainingMs: validDeadline ? Math.max(0, deadlineTs - nowTs) : null,
    allowLateSubmission: allowLate,
    message: validDeadline
      ? `${windowName} đang mở tiếp nhận hồ sơ trực tuyến đến ${new Date(deadlineTs).toLocaleString('vi-VN')}.`
      : `${windowName} đang mở tiếp nhận hồ sơ đề xuất trực tuyến.`,
  };
}

/**
 * Kiểm tra quyền nộp thuyết minh theo Đợt mở cổng:
 * - Quản trị viên & Chuyên viên QLKH&XB vẫn được phép tạo hồ sơ hỗ trợ ngoại lệ.
 * - Giảng viên, Trưởng khoa và Sinh viên tuân thủ nghiêm thời hạn mở/đóng cổng.
 */
export function assertProposalWindowOpenForUser(settings, user, referenceDate = new Date()) {
  const status = evaluateProposalWindowStatus(settings, referenceDate);
  const isStaffBypass = user?.role === ROLES.ADMIN || user?.role === ROLES.STAFF;
  if (!status.canSubmit && !isStaffBypass) {
    throw new ApiError(403, status.message);
  }
  return {
    ...status,
    isLate: Boolean(
      status.isLate ||
        (!status.canSubmit &&
          isStaffBypass &&
          status.deadlineAt &&
          new Date(status.deadlineAt) < referenceDate)
    ),
  };
}

/**
 * 2. Thuật toán trích xuất từ khóa đặc trưng & chấm độ tương đồng tên đề tài NCKH (0 - 100%).
 */
export function extractMeaningfulTopicTokens(rawText = '') {
  const norm = normalizeVietnamese(String(rawText || ''))
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!norm) return { cleanNorm: '', tokens: [], bigrams: [] };

  const allWords = norm.split(' ').filter((w) => w.length >= 2);
  let filtered = allWords.filter((w) => !ACADEMIC_STOPWORDS.has(w));
  // Fallback giữ nguyên từ gốc nếu tên đề tài quá ngắn toàn từ phổ thông
  if (filtered.length < 2) {
    filtered = allWords;
  }

  const bigrams = [];
  for (let i = 0; i < filtered.length - 1; i += 1) {
    bigrams.push(`${filtered[i]}_${filtered[i + 1]}`);
  }

  return {
    cleanNorm: norm,
    tokens: Array.from(new Set(filtered)),
    bigrams: Array.from(new Set(bigrams)),
  };
}

export function computeTopicSimilarity(inputTitle = '', candidateTitle = '') {
  const a = extractMeaningfulTopicTokens(inputTitle);
  const b = extractMeaningfulTopicTokens(candidateTitle);
  if (!a.cleanNorm || !b.cleanNorm || a.tokens.length === 0 || b.tokens.length === 0) {
    return 0;
  }

  if (a.cleanNorm === b.cleanNorm) {
    return 100;
  }

  const setB = new Set(b.tokens);
  let commonTokens = 0;
  for (const t of a.tokens) {
    if (setB.has(t)) commonTokens += 1;
  }
  if (commonTokens === 0) return 0;

  const unionTokens = a.tokens.length + b.tokens.length - commonTokens;
  const jaccard = unionTokens > 0 ? commonTokens / unionTokens : 0;
  const containment = commonTokens / Math.min(a.tokens.length, b.tokens.length);

  let bigramScore = 0;
  if (a.bigrams.length > 0 && b.bigrams.length > 0) {
    const bgSetB = new Set(b.bigrams);
    let commonBg = 0;
    for (const bg of a.bigrams) {
      if (bgSetB.has(bg)) commonBg += 1;
    }
    const minBg = Math.min(a.bigrams.length, b.bigrams.length);
    bigramScore = minBg > 0 ? commonBg / minBg : 0;
  }

  const rawScore = jaccard * 0.42 + containment * 0.36 + bigramScore * 0.22;
  return Math.min(99, Math.round(rawScore * 100));
}

/**
 * Quét kho Đề tài Giảng viên & Đề tài Sinh viên 5 năm gần nhất để phát hiện sớm đề tài trùng lặp / tương tự.
 */
export async function findSimilarTopicsAcrossFiveYears({
  title = '',
  excludeCode = '',
  limit = 4,
  minSimilarityPct = 36,
} = {}) {
  const trimmed = String(title || '').trim();
  if (trimmed.length < 8) {
    return [];
  }

  const parsedInput = extractMeaningfulTopicTokens(trimmed);
  if (parsedInput.tokens.length === 0) {
    return [];
  }

  // Dùng Regex lọc sơ bộ ở tầng MongoDB theo các từ khóa đặc trưng nhất (>= 3 ký tự) kèm deletedAt: null chuẩn ESR
  const probeTokens = parsedInput.tokens
    .filter((t) => t.length >= 3)
    .slice(0, 6)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

  const candidateFilter = {
    deletedAt: null,
    ...(excludeCode ? { code: { $ne: String(excludeCode).trim().toUpperCase() } } : {}),
    ...(probeTokens.length > 0
      ? { titleNormalized: { $regex: probeTokens.join('|'), $options: 'i' } }
      : {}),
  };

  const [lecturerDocs, studentDocs] = await Promise.all([
    Project.find(candidateFilter)
      .populate('unitId', 'code name')
      .select('code titleVi academicYear status unitId members')
      .limit(200)
      .maxTimeMS(4000)
      .lean(),
    StudentProject.find(candidateFilter)
      .populate('unitId', 'code name')
      .select('code titleVi academicYear status unitId members')
      .limit(200)
      .maxTimeMS(4000)
      .lean(),
  ]);

  const scored = [];
  const pushScored = (doc, groupLabel) => {
    const similarityPct = computeTopicSimilarity(trimmed, doc.titleVi);
    if (similarityPct < minSimilarityPct) return;
    const leader =
      (doc.members || []).find((m) => m.role === 'chu_nhiem') || doc.members?.[0] || null;
    scored.push({
      code: doc.code,
      titleVi: doc.titleVi,
      groupLabel,
      academicYear: doc.academicYear || '—',
      unitName: doc.unitId?.name || leader?.unitName || 'ĐH Victoria Hòa Bình',
      leaderName: leader?.fullName || '—',
      status: doc.status,
      statusLabel: PROJECT_STATUS_TEXT[doc.status] || doc.status,
      similarityPct,
      severity: similarityPct >= 65 ? 'high' : 'medium',
    });
  };

  for (const p of lecturerDocs) pushScored(p, 'Đề tài Giảng viên');
  for (const sp of studentDocs) pushScored(sp, 'Đề tài Sinh viên');

  scored.sort((x, y) => y.similarityPct - x.similarityPct);
  return scored.slice(0, Math.max(1, Math.min(8, Number(limit) || 4)));
}
