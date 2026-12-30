import mongoose from 'mongoose';
import { ROLES } from '../../config/permissions.js';
import { normalizeVietnamese } from './vietnamese.js';

/**
 * Xây dựng mệnh đề khớp sự tham gia cá nhân của người dùng (theo personId, tên chuẩn hóa hoặc họ tên gốc).
 */
export function buildPersonalParticipationOr(
  user,
  {
    personIdFields = ['members.personId'],
    normalizedNameFields = [],
    rawNameFields = [],
  } = {}
) {
  const orClauses = [];
  if (user?.personId && mongoose.Types.ObjectId.isValid(user.personId)) {
    const pid = new mongoose.Types.ObjectId(user.personId);
    for (const f of personIdFields) {
      orClauses.push({ [f]: pid });
      orClauses.push({ [f]: String(user.personId) });
    }
  }

  const normName = normalizeVietnamese(user?.fullName || '').replace(
    /[.*+?^${}()|[\]\\]/g,
    '\\$&'
  );
  if (normName && normalizedNameFields.length > 0) {
    for (const nf of normalizedNameFields) {
      orClauses.push({ [nf]: { $regex: normName, $options: 'i' } });
    }
  }

  const rawName = String(user?.fullName || '')
    .trim()
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (rawName && rawNameFields.length > 0) {
    for (const rf of rawNameFields) {
      orClauses.push({ [rf]: { $regex: `^\\s*${rawName}\\s*$`, $options: 'i' } });
    }
  }

  return orClauses;
}

/**
 * Xây dựng bộ lọc phạm vi dữ liệu tự động theo vai trò người dùng (Mục 2 & Mục 12):
 * - admin, staff: Xem toàn trường.
 * - faculty_leader (Trưởng khoa / Lãnh đạo Khoa): Chỉ xem dữ liệu thuộc đúng Khoa/Viện của mình (unitId).
 * - lecturer, student (Giảng viên, Sinh viên):
 *   + Trên các phân hệ học thuật của Khoa (allowUnitBrowse: true - Đề tài, NCKH SV, Công bố, Học liệu, SHTT, Nhóm NC):
 *     Luôn khóa cứng trong Khoa của mình (unitId) — tuyệt đối không thấy Khoa khác; hỗ trợ lọc thêm `viewScope = 'mine'` (chỉ hồ sơ mình tham gia).
 *   + Trên các phân hệ tài chính / định mức cá nhân (allowUnitBrowse: false - Giải ngân, Quy đổi giờ cá nhân, Hồ sơ gốc):
 *     Chỉ xem hồ sơ của chính mình.
 */
export function buildRoleScopeFilter(
  user,
  {
    unitField = 'unitId',
    personIdFields = ['members.personId'],
    normalizedNameFields = [],
    rawNameFields = [],
    selfPersonCollection = false,
    allowUnitBrowse = false,
    viewScope = '',
  } = {}
) {
  if (!user || user.role === ROLES.ADMIN || user.role === ROLES.STAFF) {
    return {};
  }

  const hasValidUnit = Boolean(user.unitId && mongoose.Types.ObjectId.isValid(user.unitId));
  const unitObjectId = hasValidUnit ? new mongoose.Types.ObjectId(user.unitId) : null;

  if (user.role === ROLES.FACULTY_LEADER) {
    if (unitObjectId) {
      return { [unitField]: unitObjectId };
    }
    // Khóa cứng không khớp bản ghi nào nếu tài khoản Trưởng khoa chưa được gán đơn vị (tránh khớp nhầm bản ghi unitId: null)
    return { _id: null };
  }

  // Vai trò lecturer hoặc student trên bảng Person (M03)
  if (selfPersonCollection) {
    if (user.personId && mongoose.Types.ObjectId.isValid(user.personId)) {
      return { _id: new mongoose.Types.ObjectId(user.personId) };
    }
    const norm = normalizeVietnamese(user.fullName || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return norm ? { fullNameNormalized: norm } : { _id: null };
  }

  const orClauses = buildPersonalParticipationOr(user, {
    personIdFields,
    normalizedNameFields,
    rawNameFields,
  });

  // Trên các phân hệ đề tài / công trình NCKH: Giảng viên & Sinh viên chỉ thấy đề tài thuộc Khoa mình
  if (allowUnitBrowse && unitObjectId) {
    if (viewScope === 'mine') {
      if (orClauses.length === 0) return { _id: null };
      return { [unitField]: unitObjectId, $or: orClauses };
    }
    return { [unitField]: unitObjectId };
  }

  if (orClauses.length === 0) {
    return { _id: null };
  }

  return { $or: orClauses };
}

/**
 * Xây dựng điều kiện lọc theo Nhóm đối tượng thực hiện ('lecturer' = Giảng viên | 'student' = Sinh viên)
 * dựa trên danh sách nhân sự thực tế (Person) và quy ước mã GV-* / SV-*.
 */
export const VHB_STUDENT_CODE_REGEX = /^(SV-|[57]2\d[A-Z]{2,4}\d+)/i;

export function buildContributorGroupClause(
  contributorGroup,
  {
    lecturerIds = [],
    lecturerNames = [],
    studentIds = [],
    studentNames = [],
    arrayPaths = ['members'],
  } = {}
) {
  if (!contributorGroup || !['lecturer', 'student'].includes(contributorGroup)) {
    return null;
  }

  const escapeExact = (s) =>
    new RegExp(`^\\s*${String(s).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i');

  if (contributorGroup === 'student') {
    const stuOr = [];
    for (const p of arrayPaths) {
      stuOr.push({ [`${p}.code`]: VHB_STUDENT_CODE_REGEX });
      if (studentIds.length > 0) {
        stuOr.push({ [`${p}.personId`]: { $in: studentIds } });
      }
      if (studentNames.length > 0) {
        stuOr.push({ [`${p}.fullName`]: { $in: studentNames.map(escapeExact) } });
      }
    }
    return stuOr.length > 0 ? { $or: stuOr } : { _id: null };
  }

  // contributorGroup === 'lecturer': Chủ trì / Tác giả đầu là Giảng viên (loại trừ các bài do Sinh viên đứng tên đầu)
  const lecOr = [];
  const notStudentLead = [];
  for (const p of arrayPaths) {
    lecOr.push({ [`${p}.code`]: /^GV-/i });
    if (lecturerIds.length > 0) {
      lecOr.push({ [`${p}.personId`]: { $in: lecturerIds } });
    }
    if (lecturerNames.length > 0) {
      lecOr.push({ [`${p}.fullName`]: { $in: lecturerNames.map(escapeExact) } });
    }

    notStudentLead.push({ [`${p}.0.code`]: { $not: VHB_STUDENT_CODE_REGEX } });
    if (studentIds.length > 0) {
      notStudentLead.push({ [`${p}.0.personId`]: { $nin: studentIds } });
    }
    if (studentNames.length > 0) {
      notStudentLead.push({ [`${p}.0.fullName`]: { $nin: studentNames.map(escapeExact) } });
    }
  }

  return {
    $and: [{ $or: lecOr }, ...notStudentLead],
  };
}

/**
 * Gộp bộ lọc nghiệp vụ với bộ lọc phân quyền mà không làm ghi đè toán tử $or của từ khóa tìm kiếm.
 */
export function mergeQueryWithScope(baseFilters = {}, scopeFilter = {}) {
  if (!scopeFilter || Object.keys(scopeFilter).length === 0) {
    return baseFilters;
  }
  if (scopeFilter.$or && baseFilters.$or) {
    const { $or: baseOr, ...rest } = baseFilters;
    return {
      ...rest,
      $and: [{ $or: baseOr }, { $or: scopeFilter.$or }],
    };
  }
  return { ...baseFilters, ...scopeFilter };
}

/**
 * Kiểm tra người dùng hiện tại có phải thành viên / chủ nhiệm / GVHD trực tiếp của hồ sơ đề tài hay không.
 * Nếu đúng là đề tài của mình tham gia thì Giảng viên / Sinh viên được phép xem Kinh phí & Đợt giải ngân để xác nhận 2 phía.
 */
export function isUserParticipantOnRecord(record, user) {
  if (!record || !user) return false;
  const userPid = user.personId ? String(user.personId) : '';
  const userNorm = normalizeVietnamese(user.fullName || '');

  const pools = [
    ...(Array.isArray(record.members) ? record.members : []),
    ...(Array.isArray(record.supervisors) ? record.supervisors : []),
  ];

  for (const m of pools) {
    if (userPid && m?.personId && String(m.personId) === userPid) {
      return true;
    }
    if (userNorm && m?.fullName && normalizeVietnamese(m.fullName) === userNorm) {
      return true;
    }
  }
  return false;
}

/**
 * Ẩn thông tin nhạy cảm theo vai trò:
 * - Giảng viên & Sinh viên: Xem được Kinh phí trên chính đề tài mình tham gia (để đối chiếu & xác nhận giải ngân 2 phía),
 *   ẩn Kinh phí trên hồ sơ không tham gia và luôn ẩn Ghi chú xung đột lợi ích / Hợp đồng chuyên gia (F07).
 * - Lãnh đạo Khoa: Vẫn xem được Kinh phí của Khoa mình, ẩn Ghi chú xung đột lợi ích chuyên gia.
 */
export function maskRecordForUser(record, user) {
  if (!record || !user) return record;
  const role = user.role;
  if (role === ROLES.ADMIN || role === ROLES.STAFF) {
    return record;
  }

  const cloned = { ...record };
  if (role === ROLES.FACULTY_LEADER) {
    if ('conflictOfInterestNote' in cloned) cloned.conflictOfInterestNote = '';
    if ('contractInfo' in cloned) cloned.contractInfo = '';
    return cloned;
  }

  // lecturer & student
  const isOwnProject = isUserParticipantOnRecord(cloned, user);
  if ('budget' in cloned && !isOwnProject) {
    cloned.budget = null;
    if ('disbursedAmount' in cloned) cloned.disbursedAmount = null;
    if ('confirmedDisbursedAmount' in cloned) cloned.confirmedDisbursedAmount = null;
    if ('pendingDisbursementAmount' in cloned) cloned.pendingDisbursementAmount = null;
  }
  if ('conflictOfInterestNote' in cloned) cloned.conflictOfInterestNote = '';
  if ('contractInfo' in cloned) cloned.contractInfo = '';
  return cloned;
}

export function maskListForUser(items = [], user) {
  if (!Array.isArray(items) || !user) return items;
  if (user.role === ROLES.ADMIN || user.role === ROLES.STAFF) return items;
  return items.map((item) => maskRecordForUser(item, user));
}
