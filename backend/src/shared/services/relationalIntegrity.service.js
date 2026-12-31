import mongoose from 'mongoose';
import { ApiError } from '../utils/apiResponse.js';
import { normalizeVietnamese } from '../utils/vietnamese.js';
import { Attachment } from '../../modules/attachments/attachment.model.js';
import { Unit } from '../../modules/catalogs/unit.model.js';
import { ConversionResult } from '../../modules/conversions/conversionResult.model.js';
import { Disbursement } from '../../modules/disbursements/disbursement.model.js';
import {
  extractProjectParticipants,
  getTargetProjectModel,
  syncProjectDisbursementSummary,
} from '../../modules/disbursements/disbursement.service.js';
import { Event } from '../../modules/ip-events/event.model.js';
import { IpAsset } from '../../modules/ip-events/ipAsset.model.js';
import { Person } from '../../modules/people/person.model.js';
import { Project } from '../../modules/projects/project.model.js';
import { Publication } from '../../modules/publications/publication.model.js';
import { ResearchGroup } from '../../modules/research-groups/researchGroup.model.js';
import { StudentProject } from '../../modules/student-projects/studentProject.model.js';
import { invalidateAuthUserCache } from '../middlewares/auth.middleware.js';
import { User } from '../../modules/system/user.model.js';
import { TeachingMaterial } from '../../modules/teaching-materials/teachingMaterial.model.js';

/**
 * 1. Xử lý toàn vẹn liên kết khi XÓA MỀM một Đề tài KHCN (M04) hoặc Đề tài NCKH Sinh viên (M05):
 * - CHẶN xóa nếu đề tài đã có đợt giải ngân đang chờ xác nhận hoặc đã chi trả tiền thực tế (tránh lệch sổ kế toán).
 * - Nếu chỉ có đơn nháp 'cho_duyet' / 'da_duyet' / 'tu_choi' hoặc tệp minh chứng đính kèm:
 *   tự động xóa mềm theo dây chuyền (cascade soft-delete) kèm dấu thời gian đồng bộ để khi Khôi phục (hoặc Ctrl+Z) hoàn nguyên trọn vẹn.
 */
export async function cascadeBeforeProjectSoftDelete({
  refModule = 'M04',
  projectDoc,
  actorId = null,
}) {
  if (!projectDoc?._id) return { cascadedDisbursements: 0, cascadedAttachments: 0 };

  const activeDisbursements = await Disbursement.find({
    deletedAt: null,
    refModule,
    projectId: projectDoc._id,
  })
    .select('_id requestCode status amount')
    .lean();

  const paidOrDispatched = activeDisbursements.filter(
    (d) => d.status === 'cho_xac_nhan' || d.status === 'da_chi_tra'
  );
  if (paidOrDispatched.length > 0) {
    const codes = paidOrDispatched.map((d) => d.requestCode).join(', ');
    throw new ApiError(
      409,
      `Không thể xóa đề tài "${projectDoc.code}" vì đã phát sinh ${paidOrDispatched.length} đợt giải ngân kinh phí thực tế (${codes}). Vui lòng chuyển trạng thái đề tài sang "Tạm dừng / Hủy bỏ" hoặc xử lý chứng từ giải ngân trước.`
    );
  }

  // Kiểm tra nếu đề tài đã nằm trong bảng chốt giờ quy đổi chính thức năm học (M11)
  const lockedConversions = await ConversionResult.countDocuments({
    deletedAt: null,
    isLatestBatch: true,
    sourceId: projectDoc._id,
  });
  if (lockedConversions > 0) {
    throw new ApiError(
      409,
      `Không thể xóa đề tài "${projectDoc.code}" vì sản phẩm này đã được chốt trong bảng quy đổi giờ chuẩn NCKH.`
    );
  }

  const now = new Date();
  const [disbRes, attRes] = await Promise.all([
    activeDisbursements.length > 0
      ? Disbursement.updateMany(
          {
            _id: { $in: activeDisbursements.map((d) => d._id) },
            deletedAt: null,
          },
          { $set: { deletedAt: now, deletedBy: actorId, updatedBy: actorId } }
        )
      : Promise.resolve({ modifiedCount: 0 }),
    Attachment.updateMany(
      {
        deletedAt: null,
        refModule,
        refId: projectDoc._id,
      },
      { $set: { deletedAt: now, deletedBy: actorId, updatedBy: actorId } }
    ),
  ]);

  return {
    cascadedDisbursements: disbRes.modifiedCount || 0,
    cascadedAttachments: attRes.modifiedCount || 0,
  };
}

/**
 * 2. Xử lý toàn vẹn liên kết cho các hồ sơ sản phẩm khác (M06 Công bố, M07 Giáo trình, M08 SHTT/Sự kiện, M09 Nhóm, M10 Văn bản):
 * - Chặn xóa nếu sản phẩm đang được chốt giờ trong bảng kết quả M11 hiện hành.
 * - Tự động xóa mềm đồng bộ các tệp minh chứng / link Cloud đính kèm của hồ sơ đó để không tạo bản ghi minh chứng mồ côi.
 */
export async function cascadeBeforeGenericRecordSoftDelete({
  refModule,
  recordDoc,
  actorId = null,
  checkConversionLock = true,
}) {
  if (!recordDoc?._id) return { cascadedAttachments: 0 };

  if (checkConversionLock) {
    const lockedConversions = await ConversionResult.countDocuments({
      deletedAt: null,
      isLatestBatch: true,
      sourceId: recordDoc._id,
    });
    if (lockedConversions > 0) {
      const codeLabel = recordDoc.code || recordDoc.documentNumber || String(recordDoc._id);
      throw new ApiError(
        409,
        `Không thể xóa hồ sơ "${codeLabel}" vì sản phẩm này đã được chốt trong sổ quy đổi giờ chuẩn NCKH.`
      );
    }
  }

  const attRes = await Attachment.updateMany(
    {
      deletedAt: null,
      refModule,
      refId: recordDoc._id,
    },
    { $set: { deletedAt: new Date(), deletedBy: actorId, updatedBy: actorId } }
  );

  return { cascadedAttachments: attRes.modifiedCount || 0 };
}

/**
 * 3. Khi KHÔI PHỤC (Restore hoặc Ctrl + Z) một hồ sơ gốc (M04..M10), tự động khôi phục các tệp minh chứng
 * và đơn chi phí nháp đã bị xóa mềm dây chuyền cùng thời điểm với hồ sơ đó.
 */
export async function cascadeAfterRecordRestore({
  refModule,
  recordId,
  previousDeletedAt = null,
  actorId = null,
}) {
  if (!recordId || !mongoose.Types.ObjectId.isValid(recordId)) return;
  const oid = new mongoose.Types.ObjectId(recordId);

  // Khoảng dung sai +-10 giây quanh thời điểm hồ sơ cha bị xóa để không khôi phục nhầm các tệp đã chủ động xóa từ lâu trước đó
  const timeWindowFilter = previousDeletedAt
    ? {
        deletedAt: {
          $gte: new Date(new Date(previousDeletedAt).getTime() - 10000),
          $lte: new Date(new Date(previousDeletedAt).getTime() + 10000),
        },
      }
    : { deletedAt: { $ne: null } };

  await Attachment.updateMany(
    {
      refModule,
      refId: oid,
      ...timeWindowFilter,
    },
    { $set: { deletedAt: null, deletedBy: null, updatedBy: actorId } }
  );

  if (refModule === 'M04' || refModule === 'M05') {
    await Disbursement.updateMany(
      {
        refModule,
        projectId: oid,
        ...timeWindowFilter,
      },
      { $set: { deletedAt: null, deletedBy: null, updatedBy: actorId } }
    );
    await syncProjectDisbursementSummary(refModule, oid);
  }
}

/**
 * 4. Đồng bộ các trường phi chuẩn hóa (denormalized) trên các phiếu Giải ngân đang hoạt động
 * khi Đề tài (M04 / M05) được cập nhật Mã đề tài, Tên đề tài, Khoa quản lý, Năm học, Kinh phí hoặc Chủ nhiệm/Thành viên.
 */
export async function syncLinkedDisbursementsAfterProjectUpdate(refModule, projectDoc) {
  if (!projectDoc?._id) return;
  const unitId = projectDoc.unitId?._id || projectDoc.unitId || null;
  const unitDoc = unitId
    ? await Unit.findById(unitId).select('code name').lean()
    : null;
  const part = extractProjectParticipants(projectDoc, refModule);

  // Với tất cả đơn của đề tài: cập nhật mã, tên đề tài, đơn vị, năm học, danh sách thành viên tham gia
  await Disbursement.updateMany(
    { refModule, projectId: projectDoc._id },
    {
      $set: {
        projectCode: projectDoc.code,
        projectTitle: projectDoc.titleVi,
        projectTitleNormalized: normalizeVietnamese(projectDoc.titleVi),
        projectBudgetSnapshot: Number(projectDoc.budget) || 0,
        academicYear: projectDoc.academicYear || '2026-2027',
        unitId: unitId || null,
        unitCode: unitDoc?.code || '',
        unitName: unitDoc?.name || '',
        participantPersonIds: part.participantPersonIds,
      },
    }
  );

  // Với các đơn chưa hoàn tất chi trả 2 phía ('cho_duyet', 'da_duyet', 'cho_xac_nhan'): đồng bộ luôn người thụ hưởng nếu đổi Chủ nhiệm
  await Disbursement.updateMany(
    {
      refModule,
      projectId: projectDoc._id,
      status: { $in: ['cho_duyet', 'da_duyet', 'cho_xac_nhan'] },
    },
    {
      $set: {
        recipientPersonId: part.recipientPersonId,
        recipientName: part.recipientName,
        recipientNameNormalized: normalizeVietnamese(part.recipientName),
        recipientRoleLabel: part.recipientRoleLabel,
      },
    }
  );
}

/**
 * 5. Đồng bộ tên / mã Đơn vị trên các bảng lưu bản chụp tên Đơn vị (Disbursement, ConversionResult) khi sửa Unit M02.
 */
export async function syncUnitDenormalizedFields(unitDoc) {
  if (!unitDoc?._id) return;
  await Promise.all([
    Disbursement.updateMany(
      { unitId: unitDoc._id },
      { $set: { unitCode: unitDoc.code, unitName: unitDoc.name } }
    ),
    ConversionResult.updateMany(
      { unitId: unitDoc._id },
      { $set: { unitCode: unitDoc.code, unitName: unitDoc.name } }
    ),
  ]);
}

/**
 * 6. Toàn vẹn liên kết giữa Hồ sơ Nhân sự (Person M03) và Tài khoản Đăng nhập (User M01):
 * - Đếm đầy đủ tham chiếu của Person trên cả 10 bảng (bao gồm cả User M01 và Disbursement).
 * - Khi Person bị xóa mềm hoặc ngừng sử dụng -> tự động khóa đăng nhập các User liên kết (ngoại trừ Admin) và thu hồi phiên JWT tức thì.
 * - Khi Person được khôi phục / kích hoạt lại -> mở lại User liên kết.
 * - Khi Person cập nhật họ tên, email, SĐT, đơn vị -> đồng bộ sang User liên kết.
 */
export async function countAllPersonReferences(personId) {
  const counts = await Promise.all([
    Project.countDocuments({
      deletedAt: null,
      $or: [{ 'members.personId': personId }, { 'councilEvaluation.members.personId': personId }],
    }),
    StudentProject.countDocuments({
      deletedAt: null,
      $or: [
        { 'members.personId': personId },
        { 'supervisors.personId': personId },
        { 'councilEvaluation.members.personId': personId },
      ],
    }),
    Publication.countDocuments({ deletedAt: null, 'authors.personId': personId }),
    TeachingMaterial.countDocuments({
      deletedAt: null,
      $or: [{ 'members.personId': personId }, { 'councilEvaluation.members.personId': personId }],
    }),
    IpAsset.countDocuments({ deletedAt: null, 'authors.personId': personId }),
    Event.countDocuments({ deletedAt: null, 'participants.personId': personId }),
    ResearchGroup.countDocuments({ deletedAt: null, 'members.personId': personId }),
    ConversionResult.countDocuments({ deletedAt: null, personId }),
    Disbursement.countDocuments({
      deletedAt: null,
      $or: [{ recipientPersonId: personId }, { participantPersonIds: personId }],
    }),
  ]);
  return counts.reduce((a, b) => a + b, 0);
}

export async function syncLinkedUsersWithPersonState(personDoc, { isActiveOverride = null } = {}) {
  if (!personDoc?._id) return;
  const linkedUsers = await User.find({
    personId: personDoc._id,
    deletedAt: null,
  })
    .select('_id role')
    .lean();

  if (linkedUsers.length === 0) return;

  const shouldBeActive =
    isActiveOverride !== null
      ? Boolean(isActiveOverride)
      : !personDoc.deletedAt && personDoc.isActive !== false;

  const nonAdminIds = linkedUsers
    .filter((u) => u.role !== 'admin')
    .map((u) => u._id);

  const patch = {
    fullName: personDoc.fullName,
    fullNameNormalized: personDoc.fullNameNormalized || normalizeVietnamese(personDoc.fullName),
    unitId: personDoc.unitId?._id || personDoc.unitId || null,
    ...(personDoc.email ? { email: personDoc.email } : {}),
    ...(personDoc.phone ? { phone: personDoc.phone } : {}),
  };

  await User.updateMany({ _id: { $in: linkedUsers.map((u) => u._id) } }, { $set: patch });
  if (nonAdminIds.length > 0) {
    await User.updateMany(
      { _id: { $in: nonAdminIds } },
      { $set: { isActive: shouldBeActive } }
    );
  }
  for (const u of linkedUsers) {
    invalidateAuthUserCache(u._id);
  }
}

/**
 * 7. Kiểm tra hồ sơ cha của một Đơn giải ngân hoặc Tệp minh chứng còn tồn tại và chưa bị xóa mềm trước khi khôi phục.
 */
export async function assertParentProjectActive(refModule, projectId) {
  const TargetModel = getTargetProjectModel(refModule);
  const parent = await TargetModel.findOne({ _id: projectId, deletedAt: null })
    .select('_id code budget status')
    .lean();
  if (!parent) {
    throw new ApiError(
      409,
      'Đề tài gốc của chứng từ này hiện đang bị xóa mềm hoặc không tồn tại. Vui lòng khôi phục đề tài gốc trước.'
    );
  }
  return parent;
}

/**
 * 8. Bảo vệ vòng đời liên phân hệ với Sổ chốt giờ chuẩn NCKH (M11):
 * Nếu một sản phẩm (Đề tài GV/SV, Tài liệu giảng dạy, SHTT) đã nằm trong bảng chốt giờ NCKH chính thức hiện hành,
 * chặn thao tác sửa lùi trạng thái khiến sản phẩm mất điều kiện nghiệm thu/cấp bằng (tránh làm lệch bảng giờ đã khóa sổ).
 */
export async function assertConversionLockedStatusNotRegressed({
  recordDoc,
  nextStatus,
  eligibleStatuses = ['da_nghiem_thu'],
}) {
  if (!recordDoc?._id || !nextStatus) return true;
  if (eligibleStatuses.includes(nextStatus)) return true;
  if (!eligibleStatuses.includes(recordDoc.status)) return true;

  const lockedCount = await ConversionResult.countDocuments({
    deletedAt: null,
    isLatestBatch: true,
    sourceId: recordDoc._id,
  });
  if (lockedCount > 0) {
    const codeLabel = recordDoc.code || String(recordDoc._id);
    throw new ApiError(
      409,
      `Không thể lùi trạng thái hồ sơ "${codeLabel}" rời khỏi diện đã nghiệm thu/cấp bằng vì sản phẩm này đang được khóa trong sổ chốt giờ chuẩn NCKH chính thức.`
    );
  }
  return true;
}
