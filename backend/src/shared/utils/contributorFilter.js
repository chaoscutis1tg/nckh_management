import mongoose from 'mongoose';
import { ROLES } from '../../config/permissions.js';
import { Person } from '../../modules/people/person.model.js';
import { buildContributorGroupClause } from './scopeFilter.js';

/**
 * Tra cứu nhanh danh sách ID & Họ tên của Giảng viên / Sinh viên (giới hạn theo Khoa nếu có)
 * để tạo điều kiện lọc MongoDB theo Nhóm đối tượng thực hiện ('lecturer' | 'student').
 */
export async function resolveContributorGroupFilter(
  contributorGroup,
  { arrayPaths = ['members'], user = null, unitId = '' } = {}
) {
  if (!contributorGroup || !['lecturer', 'student'].includes(contributorGroup)) {
    return [];
  }

  let effectiveUnitId = null;
  if (
    user &&
    [ROLES.FACULTY_LEADER, ROLES.LECTURER, ROLES.STUDENT].includes(user.role) &&
    user.unitId &&
    mongoose.Types.ObjectId.isValid(user.unitId)
  ) {
    effectiveUnitId = new mongoose.Types.ObjectId(user.unitId);
  } else if (unitId && mongoose.Types.ObjectId.isValid(unitId)) {
    effectiveUnitId = new mongoose.Types.ObjectId(unitId);
  }

  const personQuery = {
    deletedAt: null,
    personType: { $in: ['lecturer', 'student'] },
    ...(effectiveUnitId ? { unitId: effectiveUnitId } : {}),
  };

  const people = await Person.find(personQuery)
    .select('_id personType fullName')
    .lean();

  const lecturerIds = [];
  const lecturerNames = [];
  const studentIds = [];
  const studentNames = [];

  for (const p of people) {
    if (p.personType === 'student') {
      studentIds.push(p._id);
      if (p.fullName) studentNames.push(p.fullName);
    } else if (p.personType === 'lecturer') {
      lecturerIds.push(p._id);
      if (p.fullName) lecturerNames.push(p.fullName);
    }
  }

  const clause = buildContributorGroupClause(contributorGroup, {
    lecturerIds,
    lecturerNames,
    studentIds,
    studentNames,
    arrayPaths,
  });

  return clause ? [clause] : [];
}
