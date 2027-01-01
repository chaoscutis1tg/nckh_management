import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import multer from 'multer';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { PERMISSIONS, ROLES } from '../../config/permissions.js';
import { BaseRepository } from '../../shared/base/base.repository.js';
import {
  invalidateAuthUserCache,
  requireAuth,
  requirePermission,
} from '../../shared/middlewares/auth.middleware.js';
import { UPLOAD_ROOT_DIR } from '../../shared/middlewares/upload.middleware.js';
import { validate } from '../../shared/middlewares/validate.middleware.js';
import { ApiError, sendSuccess } from '../../shared/utils/apiResponse.js';
import { asyncHandler } from '../../shared/utils/asyncHandler.js';
import { normalizeVietnamese } from '../../shared/utils/vietnamese.js';
import { Person } from '../people/person.model.js';
import { User } from './user.model.js';
import { AuditLog } from './auditLog.model.js';
import { recordAudit } from './auditLog.service.js';
import {
  applyBackupCronRuntimeConfig,
  BACKUP_ROOT_DIR,
  executeDatabaseBackupToDisk,
  getBackupCronStatus,
  listSavedBackupFiles,
} from './backup.cron.js';
import {
  getEmailServiceStatusAsync,
  isEmailTriggerEnabled,
  resetEmailTransporterCache,
  sendTriggeredTemplateEmail,
} from './email.service.js';
import {
  DEFAULT_EMAIL_TRIGGERS,
  EMAIL_TEMPLATE_CATALOG,
  EMAIL_TONE_PALETTES,
  renderVhbIrisEmailTemplate,
} from './emailTemplates.service.js';
import {
  notifyAccountProvisioned,
  notifyAdminPasswordReset,
} from './emailWorkflowNotifications.js';
import {
  buildFullDatabaseBackupPayload,
  cleanupOrphanUploadFiles,
  getSystemStorageOverview,
  parseBackupBuffer,
  restoreDatabaseFromBackupPayload,
  trimOldRoutineAuthLogs,
} from './storage.service.js';
import { ANNOUNCEMENT_VARIANTS } from './systemSetting.model.js';
import {
  getAdminSettingsView,
  getRuntimeSettings,
  updateRuntimeSettings,
} from './systemSetting.service.js';

const uploadBackupMemory = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
});

const router = Router();
const userRepo = new BaseRepository(User, {
  defaultSearchFields: ['fullNameNormalized', 'username', 'email'],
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
  email: z
    .string()
    .trim()
    .max(120)
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Email không hợp lệ')
    .optional()
    .default(''),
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
    const { username, password, fullName, email, role, unitId, personId, isActive } = req.body;
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (normalizedEmail) {
      const dupEmail = await User.exists({ email: normalizedEmail, deletedAt: null });
      if (dupEmail) {
        throw new ApiError(
          409,
          `Địa chỉ Email "${normalizedEmail}" đã được gắn với một tài khoản khác.`
        );
      }
    }
    const passwordHash = await bcrypt.hash(password, 10);

    const created = await userRepo.create(
      {
        username: username.toLowerCase(),
        passwordHash,
        fullName,
        email: normalizedEmail,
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

    notifyAccountProvisioned({
      email: normalizedEmail,
      fullName: created.fullName,
      username: created.username,
      roleLabel: created.role,
      temporaryPassword: password,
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
  email: z
    .string()
    .trim()
    .max(120)
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Email không hợp lệ')
    .optional(),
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

    const patchBody = { ...req.body };
    if (patchBody.email !== undefined) {
      patchBody.email = String(patchBody.email || '').trim().toLowerCase();
      if (patchBody.email) {
        const dupEmail = await User.exists({
          _id: { $ne: req.params.id },
          email: patchBody.email,
          deletedAt: null,
        });
        if (dupEmail) {
          throw new ApiError(
            409,
            `Địa chỉ Email "${patchBody.email}" đã được gắn với một tài khoản khác.`
          );
        }
      }
    }

    const updated = await userRepo.updateById(req.params.id, patchBody, { actorId: req.user.sub });
    invalidateAuthUserCache(updated._id);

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
    user.sessionVersion = (user.sessionVersion || 1) + 1;
    user.failedLoginAttempts = 0;
    user.lockedUntil = null;
    user.updatedBy = req.user.sub;
    await user.save();
    invalidateAuthUserCache(user._id);

    await recordAudit(req, {
      action: 'RESET_PASSWORD',
      module: 'M01',
      targetId: user._id,
      targetCode: user.username,
      summary: `Đặt lại mật khẩu và mở khóa tài khoản "${user.username}"`,
    });

    notifyAdminPasswordReset({
      email: user.email,
      fullName: user.fullName,
      username: user.username,
      newPassword: req.body.newPassword,
      actorName: req.user.fullName || 'Quản trị viên Hệ thống',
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
    invalidateAuthUserCache(deleted._id);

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
    invalidateAuthUserCache(restored._id);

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

// ================= CẤP PHÁT TÀI KHOẢN TỰ ĐỘNG HÀNG LOẠT TỪ HỒ SƠ NHÂN SỰ M03 =================

const bulkProvisionSchema = z.object({
  personType: z.enum(['lecturer', 'student']),
  unitId: z.string().nullable().optional().default(''),
  cohort: z.string().trim().optional().default(''),
  defaultPassword: z.string().min(6, 'Mật khẩu khởi tạo tối thiểu 6 ký tự').max(64).default('Vhb@12345'),
  dryRun: z.boolean().optional().default(false),
});

function buildSafeUsernameFromPersonCode(code = '') {
  return String(code || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '');
}

router.post(
  '/users/bulk-provision',
  requireAuth,
  requirePermission(PERMISSIONS.USERS_MANAGE),
  validate({ body: bulkProvisionSchema }),
  asyncHandler(async (req, res) => {
    const { personType, unitId, cohort, defaultPassword, dryRun } = req.body;
    const targetRole = personType === 'lecturer' ? ROLES.LECTURER : ROLES.STUDENT;

    const personQuery = {
      deletedAt: null,
      isActive: { $ne: false },
      personType,
    };
    if (unitId) personQuery.unitId = unitId;
    if (cohort && personType === 'student') personQuery.cohort = cohort;

    const [eligiblePeople, existingUsers] = await Promise.all([
      Person.find(personQuery)
        .select('_id code fullName email phone unitId cohort studentClass academicDegree')
        .sort({ code: 1 })
        .lean(),
      User.find({})
        .select('_id username personId')
        .lean(),
    ]);

    const linkedPersonIds = new Set(
      existingUsers.map((u) => (u.personId ? String(u.personId) : '')).filter(Boolean)
    );
    const takenUsernames = new Set(existingUsers.map((u) => String(u.username || '').toLowerCase()));

    const candidates = [];
    let alreadyHaveAccountCount = 0;

    for (const p of eligiblePeople) {
      if (linkedPersonIds.has(String(p._id))) {
        alreadyHaveAccountCount += 1;
        continue;
      }
      let uname = buildSafeUsernameFromPersonCode(p.code);
      if (!uname || uname.length < 3) continue;
      if (takenUsernames.has(uname)) {
        alreadyHaveAccountCount += 1;
        continue;
      }
      takenUsernames.add(uname);
      candidates.push({
        person: p,
        username: uname,
      });
    }

    if (dryRun) {
      return sendSuccess(res, {
        message: `Xem trước: Phát hiện ${candidates.length} ${
          personType === 'lecturer' ? 'Giảng viên' : 'Sinh viên'
        } chưa có tài khoản đăng nhập (đã bỏ qua ${alreadyHaveAccountCount} hồ sơ đã có tài khoản).`,
        data: {
          dryRun: true,
          personType,
          targetRole,
          totalMatchedPeople: eligiblePeople.length,
          alreadyHaveAccountCount,
          toCreateCount: candidates.length,
          sampleUsernames: candidates.slice(0, 12).map((c) => ({
            username: c.username,
            fullName: c.person.fullName,
            code: c.person.code,
          })),
        },
      });
    }

    if (candidates.length === 0) {
      return sendSuccess(res, {
        message: 'Tất cả nhân sự/sinh viên trong phạm vi đã chọn đều đã có tài khoản đăng nhập.',
        data: {
          dryRun: false,
          createdCount: 0,
          alreadyHaveAccountCount,
        },
      });
    }

    const passwordHash = await bcrypt.hash(defaultPassword, 10);
    const now = new Date();
    const docsToInsert = candidates.map(({ person, username }) => ({
      username,
      passwordHash,
      fullName: person.fullName,
      fullNameNormalized: normalizeVietnamese(person.fullName),
      role: targetRole,
      unitId: person.unitId || null,
      personId: person._id,
      email: person.email || '',
      phone: person.phone || '',
      positionTitle:
        personType === 'lecturer'
          ? person.academicDegree || 'Giảng viên'
          : person.studentClass
            ? `Sinh viên lớp ${person.studentClass}`
            : 'Sinh viên',
      isActive: true,
      sessionVersion: 1,
      createdBy: req.user.sub,
      updatedBy: req.user.sub,
      createdAt: now,
      updatedAt: now,
    }));

    const inserted = await User.insertMany(docsToInsert, { ordered: false });

    await recordAudit(req, {
      action: 'BULK_PROVISION_USERS',
      module: 'M01',
      targetCode: `PROVISION-${personType.toUpperCase()}`,
      summary: `Cấp phát tự động hàng loạt ${inserted.length} tài khoản ${
        personType === 'lecturer' ? 'Giảng viên' : 'Sinh viên'
      } từ hồ sơ nhân sự (bỏ qua ${alreadyHaveAccountCount} tài khoản đã tồn tại)`,
      changes: {
        personType,
        unitId: unitId || 'ALL',
        cohort: cohort || 'ALL',
        createdCount: inserted.length,
        alreadyHaveAccountCount,
      },
    });

    return sendSuccess(res, {
      statusCode: 201,
      message: `Đã cấp phát tự động thành công ${inserted.length} tài khoản đăng nhập (${
        personType === 'lecturer' ? 'Giảng viên' : 'Sinh viên'
      }) theo Mã nhân sự/MSSV!`,
      data: {
        dryRun: false,
        createdCount: inserted.length,
        alreadyHaveAccountCount,
        sampleUsernames: candidates.slice(0, 10).map((c) => c.username),
      },
    });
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

router.post(
  '/backup/restore-saved/:fileName',
  requireAuth,
  requirePermission(PERMISSIONS.USERS_MANAGE),
  asyncHandler(async (req, res) => {
    const fileName = String(req.params.fileName || '').trim();
    if (!/^[a-zA-Z0-9._-]+$/.test(fileName)) {
      throw new ApiError(400, 'Tên tệp sao lưu không hợp lệ.');
    }
    const targetPath = path.resolve(BACKUP_ROOT_DIR, fileName);
    if (!targetPath.startsWith(BACKUP_ROOT_DIR) || !fs.existsSync(targetPath)) {
      throw new ApiError(404, 'Không tìm thấy tệp sao lưu trên máy chủ.');
    }

    const rawBuf = fs.readFileSync(targetPath);
    const parsed = parseBackupBuffer(rawBuf);
    const summary = await restoreDatabaseFromBackupPayload(parsed, {
      actorUserId: req.user.sub,
    });
    invalidateAuthUserCache();

    await recordAudit(req, {
      action: 'RESTORE_BACKUP',
      module: 'M01',
      targetCode: fileName,
      summary: `Khôi phục CSDL từ bản sao lưu máy chủ "${fileName}" (${summary.totalRestoredRecords} bản ghi trên ${summary.restoredCollectionsCount} bảng)`,
      changes: summary,
    });

    sendSuccess(res, {
      message: `Đã khôi phục thành công ${summary.totalRestoredRecords} bản ghi trên ${summary.restoredCollectionsCount} bảng dữ liệu từ bản sao lưu "${fileName}".`,
      data: summary,
    });
  })
);

router.post(
  '/backup/restore-upload',
  requireAuth,
  requirePermission(PERMISSIONS.USERS_MANAGE),
  uploadBackupMemory.single('backupFile'),
  asyncHandler(async (req, res) => {
    if (!req.file || !req.file.buffer) {
      throw new ApiError(400, 'Vui lòng chọn tệp sao lưu (.json hoặc .json.gz) để khôi phục.');
    }
    const parsed = parseBackupBuffer(req.file.buffer);
    const summary = await restoreDatabaseFromBackupPayload(parsed, {
      actorUserId: req.user.sub,
    });
    invalidateAuthUserCache();

    await recordAudit(req, {
      action: 'RESTORE_BACKUP',
      module: 'M01',
      targetCode: req.file.originalname,
      summary: `Khôi phục CSDL từ tệp tải lên "${req.file.originalname}" (${summary.totalRestoredRecords} bản ghi trên ${summary.restoredCollectionsCount} bảng)`,
      changes: summary,
    });

    sendSuccess(res, {
      message: `Đã khôi phục thành công ${summary.totalRestoredRecords} bản ghi từ tệp sao lưu "${req.file.originalname}".`,
      data: summary,
    });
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

// ==================== CẤU HÌNH HỆ THỐNG ĐỘNG LƯU TRONG DATABASE ====================

const updateSystemSettingsSchema = z.object({
  systemName: z.string().trim().min(2).max(120).optional(),
  publicBaseUrl: z
    .string()
    .trim()
    .max(200)
    .refine(
      (v) => !v || /^https?:\/\/[a-zA-Z0-9.-]+(?::\d+)?(?:\/.*)?$/.test(v),
      'Tên miền chính thức phải bắt đầu bằng https:// hoặc http:// (VD: https://vhbiris.io.vn)'
    )
    .optional(),
  schoolName: z.string().trim().min(2).max(200).optional(),
  departmentName: z.string().trim().min(2).max(200).optional(),
  contactEmail: z.string().trim().max(160).optional(),
  contactPhone: z.string().trim().max(60).optional(),
  currentAcademicYear: z.string().trim().min(4).max(20).optional(),
  announcementEnabled: z.boolean().optional(),
  announcementTitle: z.string().trim().max(240).optional(),
  announcementMessage: z.string().trim().max(1200).optional(),
  announcementVariant: z.enum(ANNOUNCEMENT_VARIANTS).optional(),
  maintenanceMode: z.boolean().optional(),
  maintenanceMessage: z.string().trim().max(600).optional(),
  showDemoAccountsOnLogin: z.boolean().optional(),
  maxFailedLoginAttempts: z.coerce.number().int().min(3).max(15).optional(),
  lockoutDurationMinutes: z.coerce.number().int().min(1).max(120).optional(),
  sessionDurationHours: z.coerce.number().int().min(1).max(72).optional(),
  deadlineWarningDays: z.coerce.number().int().min(3).max(180).optional(),
  maxUploadMb: z.coerce.number().int().min(1).max(50).optional(),
  backupCronEnabled: z.boolean().optional(),
  backupMaxFiles: z.coerce.number().int().min(1).max(30).optional(),
  proposalWindowEnabled: z.boolean().optional(),
  proposalWindowName: z.string().trim().max(240).optional(),
  proposalOpenAt: z.preprocess(
    (v) => (v === '' || v === null ? null : v),
    z.coerce.date().nullable().optional()
  ),
  proposalDeadlineAt: z.preprocess(
    (v) => (v === '' || v === null ? null : v),
    z.coerce.date().nullable().optional()
  ),
  proposalAllowLateSubmission: z.boolean().optional(),
  proposalClosedNote: z.string().trim().max(600).optional(),
  smtpHost: z.string().trim().max(200).optional(),
  smtpPort: z.coerce.number().int().min(1).max(65535).optional(),
  smtpSecure: z.boolean().optional(),
  smtpUser: z.string().trim().max(200).optional(),
  smtpPass: z.string().max(300).optional(),
  smtpFrom: z.string().trim().max(240).optional(),
  emailMasterEnabled: z.boolean().optional(),
  emailSignatureTitle: z.string().trim().max(200).optional(),
  emailFooterNote: z.string().trim().max(600).optional(),
  emailTriggers: z
    .object({
      password_reset_otp: z.boolean().optional(),
      account_provisioned: z.boolean().optional(),
      admin_password_reset: z.boolean().optional(),
      proposal_submitted: z.boolean().optional(),
      proposal_faculty_reviewed: z.boolean().optional(),
      proposal_office_approved: z.boolean().optional(),
      project_accepted_certificate: z.boolean().optional(),
      disbursement_review_result: z.boolean().optional(),
      disbursement_confirm_request: z.boolean().optional(),
      disbursement_discrepancy_alert: z.boolean().optional(),
      deadline_reminder: z.boolean().optional(),
      campus_announcement: z.boolean().optional(),
    })
    .optional(),
});

router.get(
  '/settings',
  requireAuth,
  requirePermission(PERMISSIONS.USERS_MANAGE),
  asyncHandler(async (_req, res) => {
    const settings = await getAdminSettingsView();
    sendSuccess(res, { data: settings });
  })
);

router.put(
  '/settings',
  requireAuth,
  requirePermission(PERMISSIONS.USERS_MANAGE),
  validate({ body: updateSystemSettingsSchema }),
  asyncHandler(async (req, res) => {
    const updated = await updateRuntimeSettings(req.body, req.user.sub);

    // Áp dụng nóng ngay lập tức cho tiến trình Sao lưu 00:00 & Bộ gửi Email SMTP mà không cần restart
    applyBackupCronRuntimeConfig({
      enabled: Boolean(updated.backupCronEnabled),
      maxFiles: Number(updated.backupMaxFiles) || 5,
    });
    resetEmailTransporterCache();

    await recordAudit(req, {
      action: 'UPDATE_SYSTEM_SETTINGS',
      module: 'M01',
      targetCode: 'GLOBAL_SETTINGS',
      summary: `${req.user.fullName} cập nhật Cấu hình Hệ thống trực tiếp trong Cơ sở dữ liệu`,
      changes: {
        systemName: updated.systemName,
        publicBaseUrl: updated.publicBaseUrl,
        currentAcademicYear: updated.currentAcademicYear,
        announcementEnabled: updated.announcementEnabled,
        maintenanceMode: updated.maintenanceMode,
        showDemoAccountsOnLogin: updated.showDemoAccountsOnLogin,
        deadlineWarningDays: updated.deadlineWarningDays,
        backupCronEnabled: updated.backupCronEnabled,
        backupMaxFiles: updated.backupMaxFiles,
        proposalWindowEnabled: updated.proposalWindowEnabled,
        proposalDeadlineAt: updated.proposalDeadlineAt || null,
        smtpHost: updated.smtpHost || '(mô phỏng nội bộ)',
      },
    });

    const view = await getAdminSettingsView();
    sendSuccess(res, {
      message: 'Đã lưu và áp dụng ngay Cấu hình Hệ thống mới vào Cơ sở dữ liệu.',
      data: view,
    });
  })
);

router.post(
  '/settings/test-email',
  requireAuth,
  requirePermission(PERMISSIONS.USERS_MANAGE),
  asyncHandler(async (req, res) => {
    const runtimeCfg = await getRuntimeSettings();
    const targetEmail =
      String(req.body?.to || '').trim() || runtimeCfg.contactEmail || 'qlkh@vhbiris.io.vn';
    const result = await sendTriggeredTemplateEmail({
      triggerKey: 'smtp_test',
      templateKey: 'smtp_test',
      to: targetEmail,
      recipientName: req.user.fullName || 'Quản trị viên Hệ thống',
      payload: {
        targetEmail,
        smtpHost: runtimeCfg.smtpHost
          ? `${runtimeCfg.smtpHost}:${runtimeCfg.smtpPort || 587}`
          : 'Simulated Outbox (Chế độ mô phỏng nội bộ)',
      },
      force: true,
    });

    sendSuccess(res, {
      message:
        result.mode === 'smtp' && result.status === 'sent'
          ? `Đã gửi thư kiểm thử chuẩn VHB IRIS thành công qua máy chủ SMTP tới ${targetEmail}.`
          : `Đã kiểm thử dịch vụ thông báo (${result.mode === 'smtp' ? 'chuyển sang hộp thư dự phòng' : 'Chế độ Hộp thư Mô phỏng An toàn'}) tới ${targetEmail}.`,
      data: result,
    });
  })
);

// ==================== TRUNG TÂM MẪU EMAIL, THANH TRƯỢT GIỚI HẠN & PHÁT THÔNG BÁO ====================

const VALID_TEMPLATE_KEYS = new Set(EMAIL_TEMPLATE_CATALOG.map((t) => t.key));

router.get(
  '/email-templates',
  requireAuth,
  requirePermission(PERMISSIONS.USERS_MANAGE),
  asyncHandler(async (_req, res) => {
    const runtimeCfg = await getRuntimeSettings({ forceRefresh: true });
    const emailStatus = await getEmailServiceStatusAsync();
    const triggers = {
      ...DEFAULT_EMAIL_TRIGGERS,
      ...(runtimeCfg.emailTriggers || {}),
    };

    const templates = EMAIL_TEMPLATE_CATALOG.map((tpl) => {
      const defaultVariant = tpl.variants?.[0]?.value || '';
      const rendered = renderVhbIrisEmailTemplate(
        tpl.key,
        defaultVariant ? { variant: defaultVariant } : {},
        runtimeCfg
      );
      return {
        ...tpl,
        enabled: tpl.triggerable ? Boolean(triggers[tpl.key]) : true,
        effectiveActive: tpl.triggerable
          ? Boolean(runtimeCfg.emailMasterEnabled !== false && triggers[tpl.key])
          : true,
        defaultVariant,
        preview: {
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
          tone: rendered.tone,
        },
      };
    });

    sendSuccess(res, {
      data: {
        emailMasterEnabled: runtimeCfg.emailMasterEnabled !== false,
        emailSignatureTitle:
          runtimeCfg.emailSignatureTitle || 'Phòng Quản lý Khoa học và Xuất bản',
        emailFooterNote: runtimeCfg.emailFooterNote || '',
        contactEmail: runtimeCfg.contactEmail || '',
        contactPhone: runtimeCfg.contactPhone || '',
        publicBaseUrl: runtimeCfg.publicBaseUrl || 'https://vhbiris.io.vn',
        emailTriggers: triggers,
        tones: Object.values(EMAIL_TONE_PALETTES),
        templates,
        emailStatus,
      },
    });
  })
);

const previewEmailBodySchema = z.object({
  templateKey: z.string().trim(),
  variant: z.string().trim().optional().default(''),
  customPayload: z.record(z.string(), z.any()).optional().default({}),
});

router.post(
  '/email-templates/preview',
  requireAuth,
  requirePermission(PERMISSIONS.USERS_MANAGE),
  validate({ body: previewEmailBodySchema }),
  asyncHandler(async (req, res) => {
    const { templateKey, variant, customPayload } = req.body;
    if (!VALID_TEMPLATE_KEYS.has(templateKey)) {
      throw new ApiError(400, `Mẫu email "${templateKey}" không tồn tại.`);
    }
    const runtimeCfg = await getRuntimeSettings();
    const rendered = renderVhbIrisEmailTemplate(
      templateKey,
      { ...customPayload, ...(variant ? { variant } : {}) },
      runtimeCfg
    );
    sendSuccess(res, { data: rendered });
  })
);

const updateEmailTriggersBodySchema = z.object({
  emailMasterEnabled: z.boolean().optional(),
  emailSignatureTitle: z.string().trim().max(200).optional(),
  emailFooterNote: z.string().trim().max(600).optional(),
  emailTriggers: z
    .object({
      password_reset_otp: z.boolean().optional(),
      account_provisioned: z.boolean().optional(),
      admin_password_reset: z.boolean().optional(),
      proposal_submitted: z.boolean().optional(),
      proposal_faculty_reviewed: z.boolean().optional(),
      proposal_office_approved: z.boolean().optional(),
      project_accepted_certificate: z.boolean().optional(),
      disbursement_review_result: z.boolean().optional(),
      disbursement_confirm_request: z.boolean().optional(),
      disbursement_discrepancy_alert: z.boolean().optional(),
      deadline_reminder: z.boolean().optional(),
      campus_announcement: z.boolean().optional(),
    })
    .optional(),
});

router.patch(
  '/email-templates/triggers',
  requireAuth,
  requirePermission(PERMISSIONS.USERS_MANAGE),
  validate({ body: updateEmailTriggersBodySchema }),
  asyncHandler(async (req, res) => {
    const updated = await updateRuntimeSettings(req.body, req.user.sub);
    const activeCount = Object.values(updated.emailTriggers || {}).filter(Boolean).length;

    await recordAudit(req, {
      action: 'UPDATE_SYSTEM_SETTINGS',
      module: 'M01',
      targetCode: 'EMAIL_TRIGGERS',
      summary: `${req.user.fullName} cập nhật Thanh trượt điều phối Email tự động (Trạng thái tổng: ${updated.emailMasterEnabled !== false ? 'BẬT' : 'TẮT'} · Đang bật ${activeCount}/12 luồng gửi)`,
      changes: {
        emailMasterEnabled: updated.emailMasterEnabled !== false,
        emailTriggers: updated.emailTriggers,
      },
    });

    sendSuccess(res, {
      message: `Đã lưu cấu hình Thanh trượt điều phối Email (Đang bật ${
        updated.emailMasterEnabled !== false ? activeCount : 0
      }/12 luồng tự động).`,
      data: {
        emailMasterEnabled: updated.emailMasterEnabled !== false,
        emailSignatureTitle: updated.emailSignatureTitle,
        emailFooterNote: updated.emailFooterNote,
        emailTriggers: updated.emailTriggers,
      },
    });
  })
);

const sendTemplateTestBodySchema = z.object({
  templateKey: z.string().trim(),
  variant: z.string().trim().optional().default(''),
  to: z.string().trim().email('Vui lòng nhập đúng định dạng địa chỉ Email nhận thư thử nghiệm'),
});

router.post(
  '/email-templates/send-test',
  requireAuth,
  requirePermission(PERMISSIONS.USERS_MANAGE),
  validate({ body: sendTemplateTestBodySchema }),
  asyncHandler(async (req, res) => {
    const { templateKey, variant, to } = req.body;
    if (!VALID_TEMPLATE_KEYS.has(templateKey)) {
      throw new ApiError(400, `Mẫu email "${templateKey}" không tồn tại.`);
    }
    const tplMeta = EMAIL_TEMPLATE_CATALOG.find((t) => t.key === templateKey);
    const runtimeCfg = await getRuntimeSettings();
    const result = await sendTriggeredTemplateEmail({
      triggerKey: templateKey,
      templateKey,
      to,
      recipientName: req.user.fullName || 'Quản trị viên Hệ thống',
      payload: {
        ...(variant ? { variant } : {}),
        ...(templateKey === 'smtp_test'
          ? {
              targetEmail: to,
              smtpHost: runtimeCfg.smtpHost
                ? `${runtimeCfg.smtpHost}:${runtimeCfg.smtpPort || 587}`
                : 'Simulated Outbox',
            }
          : {}),
      },
      force: true,
    });

    await recordAudit(req, {
      action: 'SEND_EMAIL_REMINDER',
      module: 'M01',
      targetCode: templateKey.toUpperCase(),
      summary: `${req.user.fullName} gửi thử mẫu Email "${tplMeta?.title || templateKey}" tới ${to} (${result.mode})`,
    });

    sendSuccess(res, {
      message:
        result.mode === 'smtp' && result.status === 'sent'
          ? `Đã gửi mẫu "${tplMeta?.title || templateKey}" thành công về hộp thư ${to}!`
          : `Đã gửi thử mẫu "${tplMeta?.title || templateKey}" tới ${to} ở chế độ ${
              result.mode === 'smtp' ? 'dự phòng Outbox (kiểm tra lại thông số SMTP)' : 'Hộp thư Mô phỏng Nội bộ'
            }.`,
      data: result,
    });
  })
);

const broadcastEmailBodySchema = z.object({
  targetRoles: z
    .array(z.enum([ROLES.ADMIN, ROLES.STAFF, ROLES.FACULTY_LEADER, ROLES.LECTURER, ROLES.STUDENT]))
    .min(1, 'Vui lòng chọn ít nhất 01 nhóm vai trò nhận thông báo'),
  unitId: z.string().trim().optional().default(''),
  tone: z.enum(['indigo', 'emerald', 'amber', 'rose']).optional().default('indigo'),
  badgeText: z.string().trim().max(100).optional().default('Thông báo Điều hành KH&CN'),
  subjectTitle: z.string().trim().min(5, 'Tiêu đề thông báo tối thiểu 5 ký tự').max(220),
  windowName: z.string().trim().max(200).optional().default(''),
  deadlineText: z.string().trim().max(120).optional().default(''),
  messageBody: z.string().trim().min(10, 'Nội dung thông báo tối thiểu 10 ký tự').max(3000),
  ctaLabel: z.string().trim().max(100).optional().default('Truy cập Cổng VHB IRIS'),
  ctaPath: z.string().trim().max(160).optional().default('/de-tai'),
  maxRecipients: z.coerce.number().int().min(1).max(300).optional().default(100),
  dryRun: z.boolean().optional().default(false),
});

router.post(
  '/email-templates/broadcast',
  requireAuth,
  requirePermission(PERMISSIONS.USERS_MANAGE),
  validate({ body: broadcastEmailBodySchema }),
  asyncHandler(async (req, res) => {
    const {
      targetRoles,
      unitId,
      tone,
      badgeText,
      subjectTitle,
      windowName,
      deadlineText,
      messageBody,
      ctaLabel,
      ctaPath,
      maxRecipients,
      dryRun,
    } = req.body;

    const runtimeCfg = await getRuntimeSettings();
    if (!dryRun && !isEmailTriggerEnabled('campus_announcement', runtimeCfg)) {
      throw new ApiError(
        409,
        'Công tắc gửi "Thông báo Đợt Đăng ký NCKH / Công văn Toàn trường" hoặc Công tắc Email tổng hiện đang TẮT. Vui lòng bật thanh trượt trước khi phát thông báo.'
      );
    }

    const userFilter = {
      deletedAt: null,
      isActive: { $ne: false },
      role: { $in: targetRoles },
    };
    if (unitId && mongoose.Types.ObjectId.isValid(unitId)) {
      userFilter.unitId = new mongoose.Types.ObjectId(unitId);
    }

    const matchedUsers = await User.find(userFilter)
      .populate('personId', 'email fullName code')
      .populate('unitId', 'code name')
      .select('username fullName email role unitId personId')
      .sort({ role: 1, fullName: 1 })
      .lean();

    const seenEmails = new Set();
    const recipients = [];
    for (const u of matchedUsers) {
      const addr = String(u.email || u.personId?.email || '')
        .trim()
        .toLowerCase();
      if (!addr || !addr.includes('@') || seenEmails.has(addr)) continue;
      seenEmails.add(addr);
      recipients.push({
        email: addr,
        fullName: u.fullName || u.personId?.fullName || u.username,
        role: u.role,
        unitName: u.unitId?.name || '',
      });
    }

    const cappedRecipients = recipients.slice(0, maxRecipients);

    if (dryRun) {
      return sendSuccess(res, {
        message: `Xem trước đối tượng nhận: Có ${recipients.length} tài khoản hợp lệ có địa chỉ Email (giới hạn gửi 1 đợt tối đa ${maxRecipients} thư).`,
        data: {
          dryRun: true,
          totalMatchedAccounts: matchedUsers.length,
          validEmailCount: recipients.length,
          willSendCount: cappedRecipients.length,
          sampleRecipients: cappedRecipients.slice(0, 10),
        },
      });
    }

    if (cappedRecipients.length === 0) {
      throw new ApiError(
        400,
        'Không tìm thấy tài khoản nào có địa chỉ Email hợp lệ trong phạm vi Vai trò / Đơn vị đã chọn.'
      );
    }

    let sentCount = 0;
    let simulatedCount = 0;
    for (const rec of cappedRecipients) {
      const r = await sendTriggeredTemplateEmail({
        triggerKey: 'campus_announcement',
        templateKey: 'campus_announcement',
        to: rec.email,
        recipientName: rec.fullName,
        payload: {
          tone,
          badgeText,
          subjectTitle,
          windowName,
          deadlineText,
          messageBody,
          ctaLabel,
          ctaPath,
          scopeLabel: rec.unitName || 'Toàn trường',
        },
      });
      if (r.status === 'sent') sentCount += 1;
      else if (r.status === 'queued_outbox' || r.status === 'smtp_fallback_outbox') {
        simulatedCount += 1;
      }
    }

    await recordAudit(req, {
      action: 'SEND_EMAIL_REMINDER',
      module: 'M01',
      targetCode: 'EMAIL-CAMPUS-BROADCAST',
      summary: `${req.user.fullName} phát thông báo Email "${subjectTitle}" tới ${cappedRecipients.length} người nhận`,
    });

    return sendSuccess(res, {
      message:
        sentCount > 0
          ? `Đã phát thành công ${sentCount}/${cappedRecipients.length} email thông báo "${subjectTitle}" qua máy chủ SMTP!`
          : `Đã xử lý ${cappedRecipients.length} email thông báo "${subjectTitle}" (Chế độ Hộp thư Mô phỏng: ${simulatedCount} thư).`,
      data: {
        totalSentOrQueued: cappedRecipients.length,
        sentSmtpCount: sentCount,
        simulatedCount,
      },
    });
  })
);

// ==================== GIÁM SÁT SỨC KHỎE HỆ THỐNG THỜI GIAN THỰC (HEALTH MONITOR) ====================

function checkDirectoryWritable(dirPath) {
  try {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
    fs.accessSync(dirPath, fs.constants.R_OK | fs.constants.W_OK);
    return { ok: true, path: dirPath };
  } catch (err) {
    return { ok: false, path: dirPath, error: err.message };
  }
}

router.get(
  '/health-monitor',
  requireAuth,
  requirePermission(PERMISSIONS.USERS_MANAGE),
  asyncHandler(async (_req, res) => {
    const dbReady = mongoose.connection.readyState === 1;
    let dbPingMs = null;
    let dbStats = null;

    if (dbReady && mongoose.connection.db) {
      const t0 = performance.now();
      try {
        await mongoose.connection.db.admin().ping();
        dbPingMs = Math.round((performance.now() - t0) * 100) / 100;
      } catch {
        dbPingMs = null;
      }
      try {
        dbStats = await mongoose.connection.db.stats();
      } catch {
        dbStats = null;
      }
    }

    const mem = process.memoryUsage();
    const totalOsMem = os.totalmem();
    const freeOsMem = os.freemem();
    const usedOsMem = Math.max(0, totalOsMem - freeOsMem);
    const osMemPercent = totalOsMem > 0 ? Math.round((usedOsMem / totalOsMem) * 1000) / 10 : 0;
    const heapPercent =
      mem.heapTotal > 0 ? Math.round((mem.heapUsed / mem.heapTotal) * 1000) / 10 : 0;
    const cpus = os.cpus() || [];

    const uploadDirCheck = checkDirectoryWritable(UPLOAD_ROOT_DIR);
    const backupDirCheck = checkDirectoryWritable(BACKUP_ROOT_DIR);
    const backupCron = getBackupCronStatus();
    const savedBackups = listSavedBackupFiles();
    const emailStatus = await getEmailServiceStatusAsync();
    const activeSettings = await getAdminSettingsView();

    // Tính điểm sức khỏe tổng thể 0 - 100
    let score = 100;
    const issues = [];
    if (!dbReady) {
      score -= 55;
      issues.push('Cơ sở dữ liệu MongoDB đang mất kết nối.');
    } else if (dbPingMs !== null && dbPingMs > 250) {
      score -= 15;
      issues.push(`Độ trễ truy vấn MongoDB cao (${dbPingMs} ms).`);
    }
    if (!uploadDirCheck.ok) {
      score -= 20;
      issues.push('Thư mục lưu trữ minh chứng (uploads/) không có quyền ghi.');
    }
    if (!backupDirCheck.ok) {
      score -= 15;
      issues.push('Thư mục sao lưu (backups/) không có quyền ghi.');
    }
    if (!backupCron.enabled) {
      score -= 5;
      issues.push('Lịch sao lưu tự động 00:00 đang được tắt thủ công.');
    }
    if (osMemPercent > 94) {
      score -= 10;
      issues.push(`Bộ nhớ RAM máy chủ đang sử dụng cao (${osMemPercent}%).`);
    }
    score = Math.max(0, Math.min(100, score));

    const overallStatus =
      !dbReady || score < 60 ? 'critical' : score < 88 ? 'degraded' : 'healthy';

    sendSuccess(res, {
      data: {
        checkedAt: new Date().toISOString(),
        overallStatus,
        healthScore: score,
        issues,
        environment: {
          systemName: activeSettings.systemName || env.systemName,
          publicDomain: env.publicDomain,
          publicBaseUrl: activeSettings.publicBaseUrl || env.publicBaseUrl,
          nodeEnv: env.nodeEnv,
          nodeVersion: process.version,
          platform: `${os.type()} ${os.release()} (${os.arch()})`,
          hostname: os.hostname(),
          pid: process.pid,
          port: env.port,
          uptimeSeconds: Math.floor(process.uptime()),
          osUptimeSeconds: Math.floor(os.uptime()),
          maintenanceMode: Boolean(activeSettings.maintenanceMode),
        },
        resources: {
          cpuModel: cpus[0]?.model || 'Server CPU',
          cpuCores: cpus.length || 1,
          loadAvg: os.loadavg(),
          osTotalMemBytes: totalOsMem,
          osUsedMemBytes: usedOsMem,
          osFreeMemBytes: freeOsMem,
          osMemPercent,
          processRssBytes: mem.rss,
          heapUsedBytes: mem.heapUsed,
          heapTotalBytes: mem.heapTotal,
          heapPercent,
          externalBytes: mem.external,
        },
        database: {
          connected: dbReady,
          name: mongoose.connection.name || 'nckh_vhb',
          host: mongoose.connection.host || '127.0.0.1',
          pingMs: dbPingMs,
          collectionsCount: dbStats?.collections ?? 16,
          objectsCount: dbStats?.objects ?? 0,
          dataSizeBytes: dbStats?.dataSize ?? 0,
          storageSizeBytes: dbStats?.storageSize ?? 0,
          indexSizeBytes: dbStats?.indexSize ?? 0,
        },
        storage: {
          uploadDirWritable: uploadDirCheck.ok,
          backupDirWritable: backupDirCheck.ok,
          savedBackupCount: savedBackups.length,
          maxUploadMb: activeSettings.maxUploadMb,
        },
        services: [
          {
            key: 'mongodb',
            name: 'Hệ quản trị Cơ sở dữ liệu Trung tâm',
            status: dbReady ? (dbPingMs !== null && dbPingMs > 250 ? 'warning' : 'healthy') : 'critical',
            detail: dbReady
              ? `Độ trễ phản hồi ${dbPingMs ?? '< 1'} ms · ${dbStats?.collections ?? 16} bảng dữ liệu · Chỉ mục ${Math.round(((dbStats?.indexSize || 0) / 1024 / 1024) * 100) / 100} MB`
              : 'Mất kết nối tới cơ sở dữ liệu trung tâm',
          },
          {
            key: 'uploads',
            name: 'Kho Lưu trữ Tư liệu & Đa phương tiện',
            status: uploadDirCheck.ok ? 'healthy' : 'critical',
            detail: uploadDirCheck.ok
              ? `Sẵn sàng Đọc/Ghi · Giới hạn tối đa ${activeSettings.maxUploadMb} MB/tệp + Liên kết đám mây`
              : `Lỗi quyền ghi: ${uploadDirCheck.error}`,
          },
          {
            key: 'backup_cron',
            name: 'Dịch vụ Sao lưu Tự động 00:00 & Khôi phục Dữ liệu',
            status: backupCron.enabled && backupDirCheck.ok ? 'healthy' : 'warning',
            detail: backupCron.enabled
              ? `Đang bật (Giữ ${backupCron.maxFiles} bản gần nhất · Hiện có ${savedBackups.length} bản sao lưu nén)`
              : 'Đang tạm tắt trong Cấu hình Hệ thống',
          },
          {
            key: 'email_smtp',
            name: 'Dịch vụ Gửi Thư Nhắc hạn & Giải ngân',
            status: 'healthy',
            detail: emailStatus.smtpConfigured
              ? `Kết nối máy chủ gửi thư (${emailStatus.smtpHost}:${emailStatus.smtpPort}) · Đã xử lý ${emailStatus.recentCount} thư`
              : `Chế độ hộp thư nội bộ an toàn (Sẵn sàng kết nối máy chủ gửi thư trong tab Cấu hình · ${emailStatus.recentCount} thư gần đây)`,
          },
          {
            key: 'security',
            name: 'Bảo mật Phiên Đăng nhập & Chống Quá tải Truy cập',
            status: 'healthy',
            detail: `Khóa tạm sau ${activeSettings.maxFailedLoginAttempts} lần nhập sai (${activeSettings.lockoutDurationMinutes} phút) · Thời hạn phiên ${activeSettings.sessionDurationHours} giờ`,
          },
        ],
      },
    });
  })
);

export default router;
