import path from 'node:path';
import fs from 'node:fs';
import mongoose from 'mongoose';
import { Router } from 'express';
import { z } from 'zod';
import { EVIDENCE_TYPES } from '../../config/constants.js';
import { PERMISSIONS, ROLES, hasPermission } from '../../config/permissions.js';
import { requireAuth, requirePermission } from '../../shared/middlewares/auth.middleware.js';
import { UPLOAD_ROOT_DIR, uploadEvidence } from '../../shared/middlewares/upload.middleware.js';
import { validate } from '../../shared/middlewares/validate.middleware.js';
import { ApiError, sendSuccess } from '../../shared/utils/apiResponse.js';
import { asyncHandler } from '../../shared/utils/asyncHandler.js';
import { isUserParticipantOnRecord } from '../../shared/utils/scopeFilter.js';
import { IpAsset } from '../ip-events/ipAsset.model.js';
import { Event } from '../ip-events/event.model.js';
import { Person } from '../people/person.model.js';
import { Project } from '../projects/project.model.js';
import { Publication } from '../publications/publication.model.js';
import { ResearchGroup } from '../research-groups/researchGroup.model.js';
import { StudentProject } from '../student-projects/studentProject.model.js';
import { recordAudit } from '../system/auditLog.service.js';
import { TeachingMaterial } from '../teaching-materials/teachingMaterial.model.js';
import { Attachment } from './attachment.model.js';

const router = Router();

/**
 * Kiểm tra đường dẫn tệp vật lý an toàn tuyệt đối bên trong UPLOAD_ROOT_DIR (chống Path Traversal & Sibling Prefix).
 */
export function resolveSafeAttachmentPath(storedName, rootDir = UPLOAD_ROOT_DIR) {
  const cleanStored = String(storedName || '').trim();
  if (!cleanStored) return null;
  const normalizedRoot = path.resolve(rootDir);
  const resolvedPath = path.resolve(normalizedRoot, cleanStored);
  const rootWithSep = normalizedRoot.endsWith(path.sep)
    ? normalizedRoot
    : `${normalizedRoot}${path.sep}`;
  if (!resolvedPath.startsWith(rootWithSep)) {
    return null;
  }
  return resolvedPath;
}

/**
 * Kiểm tra quyền xem / tải tệp minh chứng theo phạm vi Khoa:
 * - Admin & Chuyên viên: Toàn trường.
 * - Văn bản quản lý M10: Phổ biến toàn trường.
 * - Trưởng khoa, Giảng viên, Sinh viên trên M03–M09: Chỉ được xem minh chứng của hồ sơ thuộc đúng Khoa mình.
 */
async function assertCanViewRecordAttachments(user, refModule, refId) {
  if (!user || user.role === ROLES.ADMIN || user.role === ROLES.STAFF) {
    return true;
  }
  const mod = String(refModule || '').trim().toUpperCase();
  if (mod === 'M10') {
    return true;
  }
  if (!mongoose.Types.ObjectId.isValid(refId)) {
    throw new ApiError(404, 'Mã hồ sơ liên kết không hợp lệ.');
  }
  if (!user.unitId || !mongoose.Types.ObjectId.isValid(user.unitId)) {
    throw new ApiError(403, 'Tài khoản chưa được gán Khoa/Đơn vị để truy cập minh chứng.');
  }

  let record = null;
  if (mod === 'M03') {
    record = await Person.findOne({ _id: refId, deletedAt: null }).select('_id unitId personType').lean();
    if (
      record &&
      (user.role === ROLES.LECTURER || user.role === ROLES.STUDENT) &&
      String(record._id) !== String(user.personId || '')
    ) {
      throw new ApiError(403, 'Bạn chỉ được xem tệp minh chứng hồ sơ nhân sự của chính mình.');
    }
  } else if (mod === 'M04') {
    record = await Project.findOne({ _id: refId, deletedAt: null }).select('unitId').lean();
  } else if (mod === 'M05') {
    record = await StudentProject.findOne({ _id: refId, deletedAt: null }).select('unitId').lean();
  } else if (mod === 'M06') {
    record = await Publication.findOne({ _id: refId, deletedAt: null }).select('unitId').lean();
  } else if (mod === 'M07') {
    record = await TeachingMaterial.findOne({ _id: refId, deletedAt: null }).select('unitId').lean();
  } else if (mod === 'M08' || mod === 'M08_IP' || mod === 'M08_EVENT') {
    record =
      (await IpAsset.findOne({ _id: refId, deletedAt: null }).select('unitId').lean()) ||
      (await Event.findOne({ _id: refId, deletedAt: null }).select('unitId').lean());
  } else if (mod === 'M09') {
    record = await ResearchGroup.findOne({ _id: refId, deletedAt: null }).select('unitId').lean();
  } else {
    return true;
  }

  if (!record) {
    throw new ApiError(404, 'Không tìm thấy hồ sơ gốc của tệp minh chứng.');
  }
  if (String(record.unitId || '') !== String(user.unitId)) {
    throw new ApiError(403, 'Hồ sơ minh chứng không thuộc phạm vi Khoa/Đơn vị của bạn.');
  }
  return true;
}

/**
 * Kiểm tra quyền đính kèm minh chứng:
 * - Admin & Chuyên viên (RECORDS_WRITE): Toàn quyền trên mọi phân hệ M03–M10.
 * - Giảng viên (trên M04, M05) & Sinh viên (trên M05): Được phép tải báo cáo / gắn link Cloud trên chính đề tài mình tham gia.
 */
async function assertCanAttachToRecord(user, refModule, refId) {
  if (hasPermission(user?.role, PERMISSIONS.RECORDS_WRITE)) {
    return true;
  }

  const mod = String(refModule || '').trim().toUpperCase();
  const allowedSelfModule =
    (user?.role === ROLES.FACULTY_LEADER && (mod === 'M04' || mod === 'M05')) ||
    (user?.role === ROLES.LECTURER && (mod === 'M04' || mod === 'M05')) ||
    (user?.role === ROLES.STUDENT && mod === 'M05');

  if (!allowedSelfModule || !mongoose.Types.ObjectId.isValid(refId)) {
    throw new ApiError(403, 'Tài khoản của bạn không được cấp quyền đính kèm minh chứng vào hồ sơ này.');
  }

  const TargetModel = mod === 'M05' ? StudentProject : Project;
  const record = await TargetModel.findOne({ _id: refId, deletedAt: null }).lean();
  if (!record) {
    throw new ApiError(404, 'Không tìm thấy hồ sơ đề tài cần đính kèm minh chứng.');
  }

  if (user?.role === ROLES.FACULTY_LEADER) {
    if (!user.unitId || String(record.unitId || '') !== String(user.unitId)) {
      throw new ApiError(403, 'Bạn chỉ được phép đính kèm tư liệu cho đề tài thuộc Khoa của mình.');
    }
    return true;
  }

  const isCreatorOrSubmitter =
    (user?.sub && String(record.createdBy || '') === String(user.sub)) ||
    (user?.sub && String(record.proposalWorkflow?.submittedBy || '') === String(user.sub));

  if (!isCreatorOrSubmitter && !isUserParticipantOnRecord(record, user)) {
    throw new ApiError(403, 'Chỉ thành viên thực hiện hoặc giảng viên hướng dẫn của đề tài mới được phép tải minh chứng.');
  }

  return true;
}

export function detectCloudProvider(rawUrl = '') {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    if (host.includes('drive.google.com') || host.includes('docs.google.com')) {
      return { code: 'google_drive', label: 'Google Drive' };
    }
    if (
      host.includes('onedrive.live.com') ||
      host.includes('1drv.ms') ||
      host.includes('sharepoint.com')
    ) {
      return { code: 'onedrive', label: 'OneDrive / SharePoint' };
    }
    if (host.includes('dropbox.com')) {
      return { code: 'dropbox', label: 'Dropbox' };
    }
    if (host.includes('icloud.com')) {
      return { code: 'icloud', label: 'iCloud Drive' };
    }
    if (host.includes('box.com')) {
      return { code: 'box', label: 'Box Cloud' };
    }
    if (host.includes('mega.nz')) {
      return { code: 'mega', label: 'MEGA Cloud' };
    }
    if (host.includes('github.com') || host.includes('gitlab.com')) {
      return { code: 'git', label: 'Git Repository' };
    }
    if (host.includes('youtube.com') || host.includes('youtu.be')) {
      return { code: 'youtube', label: 'YouTube' };
    }
    return { code: 'cloud_link', label: parsed.hostname.replace(/^www\./, '') || 'Cloud Link' };
  } catch {
    return { code: 'cloud_link', label: 'Cloud Link' };
  }
}

export function inferLinkDisplayTitle(rawUrl = '', fallbackLabel = 'Liên kết lưu trữ đám mây') {
  const provider = detectCloudProvider(rawUrl);
  try {
    const parsed = new URL(rawUrl);
    const segments = parsed.pathname
      .split('/')
      .map((s) => decodeURIComponent(s).trim())
      .filter((s) => s && !['file', 'd', 'view', 'edit', 'usp', 'sharing', 'folders'].includes(s.toLowerCase()));
    const tail = segments[segments.length - 1];
    if (tail && tail.length >= 3 && tail.length <= 80 && /\.[a-z0-9]{2,5}$/i.test(tail)) {
      return tail;
    }
  } catch {
    // ignore
  }
  return `${provider.label} – ${fallbackLabel}`;
}

const EVIDENCE_LABELS = {
  thuyet_minh: 'Thuyết minh',
  de_cuong: 'Đề cương',
  quyet_dinh: 'Quyết định',
  bai_bao: 'Bài báo / Toàn văn',
  bang_cap: 'Bằng cấp / Văn bằng',
  hop_dong: 'Hợp đồng',
  khac: 'Tài liệu minh chứng',
};

const listQuerySchema = z.object({
  refModule: z.string().trim().min(1),
  refId: z.string().trim().min(1),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(5).max(100).optional().default(10),
});

router.get(
  '/',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_VIEW),
  validate({ query: listQuerySchema }),
  asyncHandler(async (req, res) => {
    await assertCanViewRecordAttachments(req.user, req.query.refModule, req.query.refId);
    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 10;
    const filter = {
      deletedAt: null,
      refModule: req.query.refModule,
      refId: req.query.refId,
    };

    const [items, total] = await Promise.all([
      Attachment.find(filter)
        .populate('createdBy', 'fullName username')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Attachment.countDocuments(filter),
    ]);

    sendSuccess(res, {
      data: items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  })
);

router.post(
  '/',
  requireAuth,
  uploadEvidence.array('files', 10),
  asyncHandler(async (req, res) => {
    const { refModule, refId, evidenceType = 'quyet_dinh', note = '' } = req.body;
    if (!refModule || !refId) {
      throw new ApiError(422, 'Thiếu thông tin hồ sơ liên kết (refModule, refId).');
    }
    await assertCanAttachToRecord(req.user, refModule, refId);
    if (!EVIDENCE_TYPES.includes(evidenceType)) {
      throw new ApiError(422, 'Loại tệp minh chứng không hợp lệ.');
    }
    if (!req.files || req.files.length === 0) {
      throw new ApiError(400, 'Vui lòng chọn ít nhất 1 tệp minh chứng để tải lên.');
    }

    const docs = await Attachment.insertMany(
      req.files.map((file) => {
        const decodedOriginalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
        return {
          refModule,
          refId,
          storageType: 'local',
          evidenceType,
          originalName: decodedOriginalName,
          storedName: file._relativeStoredPath || file.filename,
          mimeType: file.mimetype,
          sizeBytes: file.size,
          note,
          createdBy: req.user.sub,
          updatedBy: req.user.sub,
        };
      })
    );

    await recordAudit(req, {
      action: 'UPLOAD_EVIDENCE',
      module: refModule,
      targetId: refId,
      summary: `Tải lên ${docs.length} tệp minh chứng (${evidenceType})`,
      changes: { files: docs.map((d) => d.originalName) },
    });

    sendSuccess(res, {
      statusCode: 201,
      message: `Đã tải lên ${docs.length} tệp minh chứng thành công.`,
      data: docs,
    });
  })
);

const singleLinkSchema = z.object({
  url: z
    .string()
    .trim()
    .min(8, 'Vui lòng nhập đường dẫn lưu trữ đám mây')
    .max(2000, 'Đường dẫn tối đa 2000 ký tự')
    .refine((val) => {
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    }, 'Đường dẫn không hợp lệ (cần bắt đầu bằng https:// hoặc http://)'),
  title: z.string().trim().max(240).optional().default(''),
  evidenceType: z.enum(EVIDENCE_TYPES).optional().default('quyet_dinh'),
  note: z.string().trim().max(500).optional().default(''),
});

const attachLinksBodySchema = z.object({
  refModule: z.string().trim().min(1, 'Thiếu mã phân hệ refModule'),
  refId: z.string().trim().min(1, 'Thiếu mã hồ sơ refId'),
  links: z.array(singleLinkSchema).min(1, 'Vui lòng nhập ít nhất 1 liên kết lưu trữ').max(20),
});

router.post(
  '/links',
  requireAuth,
  validate({ body: attachLinksBodySchema }),
  asyncHandler(async (req, res) => {
    const { refModule, refId, links } = req.body;
    await assertCanAttachToRecord(req.user, refModule, refId);

    const docs = await Attachment.insertMany(
      links.map((item) => {
        const provider = detectCloudProvider(item.url);
        const typeLabel = EVIDENCE_LABELS[item.evidenceType] || 'Minh chứng';
        const displayTitle = item.title || inferLinkDisplayTitle(item.url, typeLabel);
        return {
          refModule,
          refId,
          storageType: 'link',
          evidenceType: item.evidenceType || 'quyet_dinh',
          originalName: displayTitle,
          storedName: '',
          externalUrl: item.url,
          provider: provider.code,
          mimeType: 'text/uri-list',
          sizeBytes: 0,
          note: item.note || '',
          createdBy: req.user.sub,
          updatedBy: req.user.sub,
        };
      })
    );

    await recordAudit(req, {
      action: 'ATTACH_CLOUD_LINK',
      module: refModule,
      targetId: refId,
      summary: `Gắn ${docs.length} liên kết lưu trữ đám mây (${docs.map((d) => d.originalName).join(', ')})`,
      changes: { links: docs.map((d) => ({ title: d.originalName, url: d.externalUrl })) },
    });

    sendSuccess(res, {
      statusCode: 201,
      message: `Đã gắn ${docs.length} liên kết lưu trữ đám mây thành công (0 KB dung lượng máy chủ).`,
      data: docs,
    });
  })
);

router.get(
  '/:id/download',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_VIEW),
  asyncHandler(async (req, res) => {
    const doc = await Attachment.findOne({ _id: req.params.id, deletedAt: null }).lean();
    if (!doc) {
      throw new ApiError(404, 'Không tìm thấy tệp minh chứng.');
    }
    await assertCanViewRecordAttachments(req.user, doc.refModule, doc.refId);

    if (doc.storageType === 'link' && doc.externalUrl) {
      return res.redirect(302, doc.externalUrl);
    }

    const filePath = resolveSafeAttachmentPath(doc.storedName, UPLOAD_ROOT_DIR);
    if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      throw new ApiError(404, 'Tệp vật lý không tồn tại trên máy chủ.');
    }

    const disposition = req.query.inline === '1' ? 'inline' : 'attachment';
    res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `${disposition}; filename*=UTF-8''${encodeURIComponent(doc.originalName)}`
    );
    return fs.createReadStream(filePath).pipe(res);
  })
);

router.delete(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const doc = await Attachment.findOne({ _id: req.params.id, deletedAt: null });
    if (!doc) {
      throw new ApiError(404, 'Không tìm thấy tệp minh chứng.');
    }

    const canManageAll = hasPermission(req.user?.role, PERMISSIONS.RECORDS_WRITE);
    const isUploader = doc.createdBy && String(doc.createdBy) === String(req.user?.sub);
    if (!canManageAll && !isUploader) {
      throw new ApiError(403, 'Bạn chỉ có thể xóa minh chứng do chính mình tải lên.');
    }

    doc.deletedAt = new Date();
    doc.deletedBy = req.user.sub;
    await doc.save();

    await recordAudit(req, {
      action: 'DELETE_EVIDENCE',
      module: doc.refModule,
      targetId: doc.refId,
      summary: `Xóa mềm minh chứng "${doc.originalName}"`,
    });

    sendSuccess(res, { message: 'Đã xóa minh chứng đính kèm.' });
  })
);

export default router;
