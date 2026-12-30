import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { PERMISSIONS, ROLES } from '../../config/permissions.js';
import { BaseRepository } from '../../shared/base/base.repository.js';
import { requireAuth, requirePermission } from '../../shared/middlewares/auth.middleware.js';
import { validate } from '../../shared/middlewares/validate.middleware.js';
import { ApiError, sendSuccess } from '../../shared/utils/apiResponse.js';
import { asyncHandler } from '../../shared/utils/asyncHandler.js';
import { User } from './user.model.js';
import { AuditLog } from './auditLog.model.js';
import { recordAudit } from './auditLog.service.js';
import {
  BACKUP_ROOT_DIR,
  executeDatabaseBackupToDisk,
  getBackupCronStatus,
  listSavedBackupFiles,
} from './backup.cron.js';
import {
  buildFullDatabaseBackupPayload,
  cleanupOrphanUploadFiles,
  getSystemStorageOverview,
  trimOldRoutineAuthLogs,
} from './storage.service.js';

const router = Router();
const userRepo = new BaseRepository(User, {
  defaultSearchFields: ['fullNameNormalized', 'username'],
});
const auditRepo = new BaseRepository(AuditLog, {
  defaultSearchFields: ['actorUsername', 'targetCode', 'summary'],
});

// ================= UC02: QUẢN LÝ TÀI KHOẢN & PHÂN QUYỀN =================

router.get(
  '/users',
  requireAuth,
  requirePermission(PERMISSIONS.USERS_MANAGE),
  asyncHandler(async (req, res) => {
    const { page, limit, keyword, role, isActive, includeDeleted } = req.query;
    const filters = {};
    if (role) filters.role = role;
    if (isActive === 'true') filters.isActive = true;
    if (isActive === 'false') filters.isActive = false;

    const result = await userRepo.paginate({
      page,
      limit,
      keyword,
      filters,
      populate: [
        { path: 'unitId', select: 'code name' },
        { path: 'personId', select: 'code fullName personType' },
      ],
      includeDeleted: includeDeleted === 'true',
      sort: { createdAt: -1 },
      sortBy: req.query.sortBy,
    });

    sendSuccess(res, { data: result.items, meta: result.meta });
  })
);

const createUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Tên đăng nhập tối thiểu 3 ký tự')
    .max(50)
    .regex(/^[a-zA-Z0-9._-]+$/, 'Tên đăng nhập chỉ gồm chữ không dấu, số và dấu . _ -'),
  password: z.string().min(6, 'Mật khẩu tối thiểu 6 ký tự'),
  fullName: z.string().trim().min(2, 'Vui lòng nhập họ và tên'),
  role: z.enum(Object.values(ROLES)).default(ROLES.STAFF),
  unitId: z.string().nullable().optional(),
  personId: z.string().nullable().optional(),
  isActive: z.boolean().optional().default(true),
});

router.post(
  '/users',
  requireAuth,
  requirePermission(PERMISSIONS.USERS_MANAGE),
  validate({ body: createUserSchema }),
  asyncHandler(async (req, res) => {
    const { username, password, fullName, role, unitId, personId, isActive } = req.body;
    const passwordHash = await bcrypt.hash(password, 10);

    const created = await userRepo.create(
      {
        username: username.toLowerCase(),
        passwordHash,
        fullName,
        role,
        unitId: unitId || null,
        personId: personId || null,
        isActive,
      },
      req.user.sub
    );

    await recordAudit(req, {
      action: 'CREATE',
      module: 'M01',
      targetId: created._id,
      targetCode: created.username,
      summary: `Tạo mới tài khoản "${created.username}" (${created.fullName} – vai trò: ${created.role})`,
    });

    const plain = created.toObject();
    delete plain.passwordHash;

    sendSuccess(res, {
      statusCode: 201,
      message: 'Tạo tài khoản thành công.',
      data: plain,
    });
  })
);

const updateUserSchema = z.object({
  fullName: z.string().trim().min(2, 'Vui lòng nhập họ và tên').optional(),
  role: z.enum(Object.values(ROLES)).optional(),
  unitId: z.string().nullable().optional(),
  personId: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
});

router.patch(
  '/users/:id',
  requireAuth,
  requirePermission(PERMISSIONS.USERS_MANAGE),
  validate({ body: updateUserSchema }),
  asyncHandler(async (req, res) => {
    if (String(req.params.id) === String(req.user.sub) && req.body.isActive === false) {
      throw new ApiError(400, 'Bạn không thể tự khóa tài khoản đang đăng nhập của chính mình.');
    }

    const updated = await userRepo.updateById(req.params.id, req.body, { actorId: req.user.sub });

    await recordAudit(req, {
      action: 'UPDATE',
      module: 'M01',
      targetId: updated._id,
      targetCode: updated.username,
      summary: `Cập nhật thông tin/quyền tài khoản "${updated.username}"`,
      changes: req.body,
    });

    sendSuccess(res, {
      message: 'Cập nhật tài khoản thành công.',
      data: updated,
    });
  })
);

const resetPasswordSchema = z.object({
  newPassword: z.string().min(6, 'Mật khẩu mới tối thiểu 6 ký tự'),
});

router.post(
  '/users/:id/reset-password',
  requireAuth,
  requirePermission(PERMISSIONS.USERS_MANAGE),
  validate({ body: resetPasswordSchema }),
  asyncHandler(async (req, res) => {
    const user = await userRepo.findByIdOrFail(req.params.id);
    user.passwordHash = await bcrypt.hash(req.body.newPassword, 10);
    user.failedLoginAttempts = 0;
    user.lockedUntil = null;
    user.updatedBy = req.user.sub;
    await user.save();

    await recordAudit(req, {
      action: 'RESET_PASSWORD',
      module: 'M01',
      targetId: user._id,
      targetCode: user.username,
      summary: `Đặt lại mật khẩu và mở khóa tài khoản "${user.username}"`,
    });

    sendSuccess(res, { message: 'Đã đặt lại mật khẩu và mở khóa tài khoản.' });
  })
);

router.delete(
  '/users/:id',
  requireAuth,
  requirePermission(PERMISSIONS.USERS_MANAGE),
  asyncHandler(async (req, res) => {
    if (String(req.params.id) === String(req.user.sub)) {
      throw new ApiError(400, 'Không thể xóa tài khoản đang đăng nhập của chính bạn.');
    }

    const deleted = await userRepo.softDelete(req.params.id, req.user.sub);

    await recordAudit(req, {
      action: 'SOFT_DELETE',
      module: 'M01',
      targetId: deleted._id,
      targetCode: deleted.username,
      summary: `Xóa mềm tài khoản "${deleted.username}"`,
    });

    sendSuccess(res, { message: 'Đã đánh dấu xóa tài khoản.' });
  })
);

router.post(
  '/users/:id/restore',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_RESTORE),
  asyncHandler(async (req, res) => {
    const restored = await userRepo.restore(req.params.id, req.user.sub);

    await recordAudit(req, {
      action: 'RESTORE',
      module: 'M01',
      targetId: restored._id,
      targetCode: restored.username,
      summary: `Khôi phục tài khoản "${restored.username}"`,
    });

    sendSuccess(res, { message: 'Đã khôi phục tài khoản thành công.', data: restored });
  })
);

// ================= UC15: NHẬT KÝ HOẠT ĐỘNG =================

router.get(
  '/audit-logs',
  requireAuth,
  requirePermission(PERMISSIONS.AUDIT_VIEW),
  asyncHandler(async (req, res) => {
    const { page = 1, limit = 20, keyword = '', module, action, fromDate, toDate } = req.query;
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(10, Number(limit) || 20));

    const query = {};
    if (module) query.module = module;
    if (action) query.action = action;
    if (fromDate || toDate) {
      query.createdAt = {};
      if (fromDate) query.createdAt.$gte = new Date(fromDate);
      if (toDate) {
        const end = new Date(toDate);
        end.setHours(23, 59, 59, 999);
        query.createdAt.$lte = end;
      }
    }
    if (keyword && String(keyword).trim()) {
      const escaped = String(keyword).trim().slice(0, 120).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = [
        { actorUsername: { $regex: escaped, $options: 'i' } },
        { actorFullName: { $regex: escaped, $options: 'i' } },
        { targetCode: { $regex: escaped, $options: 'i' } },
        { summary: { $regex: escaped, $options: 'i' } },
      ];
    }

    const [items, total] = await Promise.all([
      AuditLog.find(query)
        .sort({ createdAt: -1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .lean(),
      AuditLog.countDocuments(query),
    ]);

    sendSuccess(res, {
      data: items,
      meta: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.ceil(total / safeLimit) || 1,
      },
    });
  })
);

// ================= QUẢN LÝ LƯU TRỮ DÀI HẠN & SAO LƯU HỆ THỐNG =================

router.get(
  '/storage-overview',
  requireAuth,
  requirePermission(PERMISSIONS.USERS_MANAGE),
  asyncHandler(async (_req, res) => {
    const overview = await getSystemStorageOverview();
    sendSuccess(res, {
      data: {
        ...overview,
        backupCron: getBackupCronStatus(),
        backupFiles: listSavedBackupFiles(),
      },
    });
  })
);

router.post(
  '/backup/run-now',
  requireAuth,
  requirePermission(PERMISSIONS.USERS_MANAGE),
  asyncHandler(async (req, res) => {
    const result = await executeDatabaseBackupToDisk({
      trigger: 'manual',
      actor: req.user,
    });
    if (result.skipped) {
      throw new ApiError(409, result.reason);
    }
    sendSuccess(res, {
      statusCode: 201,
      message: `Đã tạo bản sao lưu nén Gzip thành công: ${result.fileName}`,
      data: result,
    });
  })
);

router.get(
  '/backup/files/:fileName',
  requireAuth,
  requirePermission(PERMISSIONS.USERS_MANAGE),
  asyncHandler(async (req, res) => {
    const fileName = String(req.params.fileName || '').trim();
    if (!/^[a-zA-Z0-9._-]+$/.test(fileName)) {
      throw new ApiError(400, 'Tên tệp sao lưu không hợp lệ.');
    }
    const targetPath = path.resolve(BACKUP_ROOT_DIR, fileName);
    if (!targetPath.startsWith(BACKUP_ROOT_DIR) || !fs.existsSync(targetPath)) {
      throw new ApiError(404, 'Không tìm thấy tệp sao lưu yêu cầu.');
    }
    res.setHeader('Content-Type', 'application/gzip');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    return fs.createReadStream(targetPath).pipe(res);
  })
);

router.get(
  '/backup/export',
  requireAuth,
  requirePermission(PERMISSIONS.USERS_MANAGE),
  asyncHandler(async (req, res) => {
    const snapshot = await buildFullDatabaseBackupPayload();
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');

    await recordAudit(req, {
      action: 'EXPORT_BACKUP',
      module: 'M01',
      summary: `Tải bản sao lưu toàn bộ cơ sở dữ liệu NCKH VHB (${stamp})`,
    });

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="Sao_Luu_CSDL_NCKH_VHB_${stamp}.json"`
    );
    return res.send(JSON.stringify(snapshot, null, 2));
  })
);

router.post(
  '/storage/cleanup-orphans',
  requireAuth,
  requirePermission(PERMISSIONS.USERS_MANAGE),
  asyncHandler(async (req, res) => {
    const result = await cleanupOrphanUploadFiles();

    await recordAudit(req, {
      action: 'STORAGE_MAINTENANCE',
      module: 'M01',
      summary: `Dọn dẹp tệp vật lý mồ côi trên ổ đĩa: xóa ${result.removedCount} tệp rác`,
      changes: result,
    });

    sendSuccess(res, {
      message:
        result.removedCount > 0
          ? `Đã dọn sạch ${result.removedCount} tệp rác không còn tham chiếu trên ổ đĩa.`
          : 'Ổ đĩa lưu trữ sạch sẽ, không phát hiện tệp rác mồ côi nào.',
      data: result,
    });
  })
);

router.post(
  '/storage/trim-auth-logs',
  requireAuth,
  requirePermission(PERMISSIONS.USERS_MANAGE),
  asyncHandler(async (req, res) => {
    const retentionDays = Number(req.body?.retentionDays) || 365;
    const result = await trimOldRoutineAuthLogs(retentionDays);

    await recordAudit(req, {
      action: 'STORAGE_MAINTENANCE',
      module: 'M01',
      summary: `Thu gọn nhật ký đăng nhập cũ quá ${result.retentionDays} ngày (đã dọn ${result.deletedCount} bản ghi)`,
      changes: result,
    });

    sendSuccess(res, {
      message: `Đã thu gọn ${result.deletedCount} nhật ký đăng nhập/đăng xuất cũ hơn ${result.retentionDays} ngày (bảo toàn 100% nhật ký nghiệp vụ).`,
      data: result,
    });
  })
);

export default router;
