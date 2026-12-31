/**
 * Lưu nháp tự động biểu mẫu Đăng ký Đề xuất Đề tài Trực tuyến vào trình duyệt (theo từng tài khoản & phân hệ)
 * giúp người dùng không bị mất nội dung thuyết minh dài khi lỡ đóng nhầm tab hoặc máy tính mất nguồn đột ngột.
 * Viết dạng hàm thuần để kiểm thử đơn vị độc lập trong môi trường Node.js.
 */

const DRAFT_KEY_PREFIX = 'vhb_proposal_draft_v1';

function getDefaultStorage() {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export function buildProposalDraftKey(refModule = 'M04', userId = 'anon') {
  return `${DRAFT_KEY_PREFIX}_${String(refModule || 'M04').toUpperCase()}_${String(userId || 'anon')}`;
}

export function hasMeaningfulDraftContent(fields = {}) {
  if (!fields || typeof fields !== 'object') return false;
  const textCandidates = [
    fields.titleVi,
    fields.titleEn,
    fields.summary,
    fields.urgencyAndOverview,
    fields.methodology,
    fields.scientificOut,
    fields.trainingOut,
    fields.applicationOut,
    fields.keywords,
    fields.partnerName,
    fields.counterpartSource,
  ];
  if (textCandidates.some((t) => String(t || '').trim().length >= 3)) {
    return true;
  }
  if (Array.isArray(fields.pendingFiles)) {
    return fields.pendingFiles.some((f) => f && (f.sourceType === 'link' || f.url));
  }
  return false;
}

export function serializeProposalDraft(fields = {}, nowIso = new Date().toISOString()) {
  const rawPending = Array.isArray(fields.pendingFiles) ? fields.pendingFiles : [];
  const linkItems = rawPending.filter(
    (item) => item && (item.sourceType === 'link' || (typeof item.url === 'string' && item.url.trim()))
  );
  const droppedLocalFileCount = Math.max(0, rawPending.length - linkItems.length);

  return {
    version: 1,
    savedAt: nowIso,
    titleVi: String(fields.titleVi || ''),
    titleEn: String(fields.titleEn || ''),
    subType: String(fields.subType || ''),
    level: String(fields.level || ''),
    field: String(fields.field || ''),
    researchTypes: Array.isArray(fields.researchTypes) ? fields.researchTypes : ['ung_dung'],
    academicYear: String(fields.academicYear || '2026-2027'),
    durationMonths: String(fields.durationMonths || '12'),
    proposedBudget: String(fields.proposedBudget ?? ''),
    counterpartBudget: String(fields.counterpartBudget ?? ''),
    counterpartSource: String(fields.counterpartSource || ''),
    partnerName: String(fields.partnerName || ''),
    urgencyAndOverview: String(fields.urgencyAndOverview || ''),
    methodology: String(fields.methodology || ''),
    scientificOut: String(fields.scientificOut || ''),
    trainingOut: String(fields.trainingOut || ''),
    applicationOut: String(fields.applicationOut || ''),
    members: Array.isArray(fields.members) ? fields.members : [],
    supervisors: Array.isArray(fields.supervisors) ? fields.supervisors : [],
    summary: String(fields.summary || ''),
    keywords: String(fields.keywords || ''),
    savedCloudLinks: linkItems,
    droppedLocalFileCount,
  };
}

export function saveProposalDraft(
  refModule,
  userId,
  fields,
  storage = getDefaultStorage()
) {
  if (!storage || !hasMeaningfulDraftContent(fields)) {
    return null;
  }
  try {
    const key = buildProposalDraftKey(refModule, userId);
    const payload = serializeProposalDraft(fields);
    storage.setItem(key, JSON.stringify(payload));
    return payload;
  } catch {
    return null;
  }
}

export function loadProposalDraft(
  refModule,
  userId,
  storage = getDefaultStorage()
) {
  if (!storage) return null;
  try {
    const key = buildProposalDraftKey(refModule, userId);
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !hasMeaningfulDraftContent(parsed)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearProposalDraft(
  refModule,
  userId,
  storage = getDefaultStorage()
) {
  if (!storage) return false;
  try {
    const key = buildProposalDraftKey(refModule, userId);
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

/**
 * Định dạng khoảng thời gian còn lại tới hạn chót nộp đề xuất theo tiếng Việt tự nhiên.
 */
export function formatRemainingDurationVN(remainingMs) {
  if (remainingMs === null || remainingMs === undefined) return 'Mở liên tục';
  const ms = Number(remainingMs);
  if (Number.isNaN(ms) || ms <= 0) return 'Đã hết thời hạn';

  const totalMinutes = Math.floor(ms / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return `Còn ${days} ngày ${hours} giờ`;
  }
  if (hours > 0) {
    return `Còn ${hours} giờ ${minutes} phút`;
  }
  return `Còn ${Math.max(1, minutes)} phút`;
}
