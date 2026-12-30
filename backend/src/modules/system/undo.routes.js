import mongoose from 'mongoose';
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../shared/middlewares/auth.middleware.js';
import {
  assertParentProjectActive,
  cascadeAfterRecordRestore,
  cascadeBeforeGenericRecordSoftDelete,
  cascadeBeforeProjectSoftDelete,
  syncLinkedDisbursementsAfterProjectUpdate,
  syncLinkedUsersWithPersonState,
  syncUnitDenormalizedFields,
} from '../../shared/services/relationalIntegrity.service.js';
import { validate } from '../../shared/middlewares/validate.middleware.js';
import { ApiError, sendSuccess } from '../../shared/utils/apiResponse.js';
import { asyncHandler } from '../../shared/utils/asyncHandler.js';
import { Attachment } from '../attachments/attachment.model.js';
import { Catalog } from '../catalogs/catalog.model.js';
import { Unit } from '../catalogs/unit.model.js';
import { ConversionRule } from '../conversions/conversionRule.model.js';
import { Disbursement } from '../disbursements/disbursement.model.js';
import { syncProjectDisbursementSummary } from '../disbursements/disbursement.service.js';
import { OfficialDocument } from '../documents/document.model.js';
import { Event } from '../ip-events/event.model.js';
import { IpAsset } from '../ip-events/ipAsset.model.js';
import { Person } from '../people/person.model.js';
import { Project } from '../projects/project.model.js';
import { Publication } from '../publications/publication.model.js';
import { ResearchGroup } from '../research-groups/researchGroup.model.js';
import { StudentProject } from '../student-projects/studentProject.model.js';
import { TeachingMaterial } from '../teaching-materials/teachingMaterial.model.js';
import { AuditLog } from './auditLog.model.js';
import { recordAudit } from './auditLog.service.js';

const router = Router();

const ENTITY_REGISTRY = {
  unit: { Model: Unit, module: 'M02', label: 'Đơn vị' },
  catalog: { Model: Catalog, module: 'M02', label: 'Danh mục' },
  person: { Model: Person, module: 'M03', label: 'Hồ sơ Nhân sự' },
  project: { Model: Project, module: 'M04', label: 'Đề tài KHCN' },
  studentProject: { Model: StudentProject, module: 'M05', label: 'Đề tài NCKH Sinh viên' },
  publication: { Model: Publication, module: 'M06', label: 'Công bố Khoa học' },
  teachingMaterial: { Model: TeachingMaterial, module: 'M07', label: 'Tài liệu Giảng dạy & Sách' },
  ipAsset: { Model: IpAsset, module: 'M08', label: 'Hồ sơ Sở hữu trí tuệ' },
  event: { Model: Event, module: 'M08', label: 'Triển lãm & Hội thảo' },
  researchGroup: { Model: ResearchGroup, module: 'M09', label: 'Nhóm Nghiên cứu' },
  document: { Model: OfficialDocument, module: 'M10', label: 'Văn bản Quản lý KHCN' },
  conversionRule: { Model: ConversionRule, module: 'M11', label: 'Quy tắc Quy đổi' },
  disbursement: { Model: Disbursement, module: 'M04', label: 'Đơn Duyệt chi & Giải ngân' },
  attachment: { Model: Attachment, module: 'UC08', label: 'Tệp Minh chứng / Link Cloud' },
};

const IMMUTABLE_FIELDS = new Set([
  '_id',
  '__v',
  'createdAt',
  'updatedAt',
  'createdBy',
  'deletedAt',
  'deletedBy',
]);

const undoBodySchema = z.object({
  entityKey: z.enum(Object.keys(ENTITY_REGISTRY)),
  targetId: z.string().trim().min(1),
  operation: z.enum(['create', 'delete', 'deactivate', 'update']),
  label: z.string().trim().optional().default(''),
});

/**
 * Hoàn tác (Ctrl + Z) thao tác dữ liệu vừa thực hiện bởi chính tài khoản đang đăng nhập:
 * - 'delete'     -> Khôi phục bản ghi vừa xóa mềm (deletedAt = null).
 * - 'deactivate' -> Kích hoạt lại danh mục / nhân sự vừa bị chuyển Ngừng sử dụng (isActive = true).
 * - 'create'     -> Thu hồi (xóa mềm) bản ghi vừa tạo nhầm trong vòng 30 phút.
 * - 'update'     -> Phục hồi trạng thái trước khi cập nhật từ snapshot AuditLog gần nhất của người dùng.
 */
router.post(
  '/',
  requireAuth,
  validate({ body: undoBodySchema }),
  asyncHandler(async (req, res) => {
    const { entityKey, targetId, operation, label } = req.body;
    const entry = ENTITY_REGISTRY[entityKey];
    if (!entry || !mongoose.Types.ObjectId.isValid(targetId)) {
      throw new ApiError(400, 'Thông tin bản ghi cần hoàn tác không hợp lệ.');
    }

    const { Model, module: defaultModule, label: entityLabel } = entry;
    const actorId = String(req.user.sub || '');
    const isAdmin = req.user.role === 'admin';
    const doc = await Model.findById(targetId);

    if (!doc) {
      throw new ApiError(404, `Không tìm thấy ${entityLabel.toLowerCase()} để hoàn tác.`);
    }

    let summaryText = '';

    if (operation === 'delete') {
      if (!doc.deletedAt) {
        return sendSuccess(res, {
          message: `${entityLabel} này đã ở trạng thái hoạt động.`,
          data: doc,
        });
      }
      if (!isAdmin && doc.deletedBy && String(doc.deletedBy) !== actorId) {
        throw new ApiError(403, 'Bạn chỉ có thể hoàn tác thao tác xóa do chính mình thực hiện.');
      }

      if (entityKey === 'disbursement') {
        await assertParentProjectActive(doc.refModule, doc.projectId);
      }

      const prevDeletedAt = doc.deletedAt;
      doc.deletedAt = null;
      doc.deletedBy = null;
      doc.updatedBy = req.user.sub;
      await doc.save();

      if (entityKey === 'disbursement') {
        await syncProjectDisbursementSummary(doc.refModule, doc.projectId);
      } else if (entityKey === 'person') {
        await syncLinkedUsersWithPersonState(doc);
      } else if (
        ['project', 'studentProject', 'publication', 'teachingMaterial', 'ipAsset', 'event', 'researchGroup', 'document'].includes(
          entityKey
        )
      ) {
        await cascadeAfterRecordRestore({
          refModule: defaultModule,
          recordId: doc._id,
          previousDeletedAt: prevDeletedAt,
          actorId: req.user.sub,
        });
      }

      summaryText = `Hoàn tác (Ctrl+Z): Khôi phục ${entityLabel.toLowerCase()} "${label || doc.code || doc.originalName || doc._id}"`;
    } else if (operation === 'deactivate') {
      if (!isAdmin && doc.updatedBy && String(doc.updatedBy) !== actorId) {
        throw new ApiError(403, 'Bạn chỉ có thể hoàn tác thao tác do chính mình thực hiện.');
      }
      doc.isActive = true;
      doc.updatedBy = req.user.sub;
      await doc.save();
      if (entityKey === 'person') {
        await syncLinkedUsersWithPersonState(doc, { isActiveOverride: true });
      }
      summaryText = `Hoàn tác (Ctrl+Z): Kích hoạt lại ${entityLabel.toLowerCase()} "${label || doc.code || doc._id}"`;
    } else if (operation === 'create') {
      if (doc.deletedAt) {
        return sendSuccess(res, {
          message: `${entityLabel} vừa tạo đã được thu hồi trước đó.`,
          data: doc,
        });
      }
      if (!isAdmin && doc.createdBy && String(doc.createdBy) !== actorId) {
        throw new ApiError(403, 'Bạn chỉ có thể thu hồi hồ sơ vừa tạo bởi chính tài khoản của mình.');
      }

      // Giới hạn thu hồi bản ghi vừa tạo trong vòng 30 phút để tránh xóa nhầm hồ sơ cũ
      const createdTime = doc.createdAt ? new Date(doc.createdAt).getTime() : Date.now();
      if (!isAdmin && Date.now() - createdTime > 30 * 60 * 1000) {
        throw new ApiError(400, 'Chỉ hỗ trợ Ctrl+Z thu hồi hồ sơ mới tạo trong vòng 30 phút gần nhất.');
      }

      if (entityKey === 'project' || entityKey === 'studentProject') {
        await cascadeBeforeProjectSoftDelete({
          refModule: defaultModule,
          projectDoc: doc,
          actorId: req.user.sub,
        });
      } else if (
        ['publication', 'teachingMaterial', 'ipAsset', 'event', 'researchGroup', 'document'].includes(
          entityKey
        )
      ) {
        await cascadeBeforeGenericRecordSoftDelete({
          refModule: defaultModule,
          recordDoc: doc,
          actorId: req.user.sub,
          checkConversionLock: ['publication', 'teachingMaterial', 'ipAsset'].includes(entityKey),
        });
      }

      doc.deletedAt = new Date();
      doc.deletedBy = req.user.sub;
      await doc.save();

      if (entityKey === 'disbursement') {
        await syncProjectDisbursementSummary(doc.refModule, doc.projectId);
      } else if (entityKey === 'person') {
        await syncLinkedUsersWithPersonState(doc, { isActiveOverride: false });
      }

      summaryText = `Hoàn tác (Ctrl+Z): Thu hồi ${entityLabel.toLowerCase()} vừa tạo "${label || doc.code || doc.originalName || doc._id}"`;
    } else if (operation === 'update') {
      const latestUpdateLog = await AuditLog.findOne({
        targetId: String(doc._id),
        ...(isAdmin ? {} : { actorId: req.user.sub }),
        'changes.before': { $ne: null },
      })
        .sort({ createdAt: -1 })
        .lean();

      const beforeSnap = latestUpdateLog?.changes?.before;
      if (!beforeSnap || typeof beforeSnap !== 'object') {
        throw new ApiError(
          400,
          'Không tìm thấy bản chụp dữ liệu trước khi sửa để hoàn tác cho thao tác này.'
        );
      }

      for (const [k, val] of Object.entries(beforeSnap)) {
        if (!IMMUTABLE_FIELDS.has(k)) {
          doc.set(k, val);
        }
      }
      doc.updatedBy = req.user.sub;
      await doc.save();

      if (entityKey === 'project') {
        await syncLinkedDisbursementsAfterProjectUpdate('M04', doc);
        await syncProjectDisbursementSummary('M04', doc._id);
      } else if (entityKey === 'studentProject') {
        await syncLinkedDisbursementsAfterProjectUpdate('M05', doc);
        await syncProjectDisbursementSummary('M05', doc._id);
      } else if (entityKey === 'disbursement') {
        await syncProjectDisbursementSummary(doc.refModule, doc.projectId);
      } else if (entityKey === 'unit') {
        await syncUnitDenormalizedFields(doc);
      } else if (entityKey === 'person') {
        await syncLinkedUsersWithPersonState(doc);
      }

      // Gỡ cờ snapshot trên bản ghi log vừa dùng để lần Ctrl+Z kế tiếp lùi về mốc trước đó nữa
      await AuditLog.updateOne(
        { _id: latestUpdateLog._id },
        { $unset: { 'changes.before': '' } }
      );

      summaryText = `Hoàn tác (Ctrl+Z): Khôi phục nội dung trước khi sửa của ${entityLabel.toLowerCase()} "${label || doc.code || doc._id}"`;
    }

    await recordAudit(req, {
      action: 'UNDO_ACTION',
      module: doc.refModule || defaultModule,
      targetId: doc._id,
      targetCode: doc.code || doc.requestCode || '',
      summary: summaryText,
    });

    sendSuccess(res, {
      message: summaryText,
      data: doc,
    });
  })
);

export default router;
