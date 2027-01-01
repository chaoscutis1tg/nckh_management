import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import multer from 'multer';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { ROLES } from '../../config/permissions.js';
import {
  invalidateAuthUserCache,
  requireAuth,
} from '../../shared/middlewares/auth.middleware.js';
import { authLoginRateLimiter } from '../../shared/middlewares/rateLimit.middleware.js';
import {
  resolveCurrentUploadSubdir,
  UPLOAD_ROOT_DIR,
} from '../../shared/middlewares/upload.middleware.js';
import { validate } from '../../shared/middlewares/validate.middleware.js';
import { ApiError, sendSuccess } from '../../shared/utils/apiResponse.js';
import { asyncHandler } from '../../shared/utils/asyncHandler.js';
import { normalizeVietnamese } from '../../shared/utils/vietnamese.js';
import { Catalog } from '../catalogs/catalog.model.js';
import { ConversionResult } from '../conversions/conversionResult.model.js';
import { Disbursement } from '../disbursements/disbursement.model.js';
import { Person } from '../people/person.model.js';
import { Project } from '../projects/project.model.js';
import { Publication } from '../publications/publication.model.js';
import { StudentProject } from '../student-projects/studentProject.model.js';
import { TeachingMaterial } from '../teaching-materials/teachingMaterial.model.js';
import { AuditLog } from './auditLog.model.js';
import { recordAudit } from './auditLog.service.js';
import {
  buildPasswordResetOtpTemplate,
  sendSystemEmail,
} from './email.service.js';
import { getRuntimeSettings } from './systemSetting.service.js';
import { PROFILE_BANNER_PRESETS, User } from './user.model.js';

const router = Router();

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000; // 15 phút theo UC01
const COOKIE_MAX_AGE_MS = 8 * 60 * 60 * 1000;

function resolveCookieOptions(req) {
  const mode = String(env.cookieSecure || 'auto').toLowerCase();
  let secure = false;
  if (mode === 'true' || mode === '1') {
    secure = true;
  } else if (mode === 'false' || mode === '0') {
    secure = false;
  } else {
    // Chế độ 'auto': Tự bật Secure khi chạy qua HTTPS / Reverse Proxy TLS, và cho phép HTTP nội bộ mạng LAN / localhost
    const forwardedProto = String(req?.headers?.['x-forwarded-proto'] || '').toLowerCase();
    secure = Boolean(req?.secure || forwardedProto.includes('https'));
  }

  return {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
  };
}

const AVATAR_ALLOWED_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const uploadAvatar = multer({
  storage: multer.diskStorage({
    destination: (req, _file, cb) => {
      const { relativeSubdir, fullDir } = resolveCurrentUploadSubdir();
      req._uploadRelativeSubdir = relativeSubdir;
      cb(null, fullDir);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const baseName = `avatar-${req.user?.sub || 'u'}-${Date.now()}${ext}`;
      file._relativeStoredPath = req._uploadRelativeSubdir
        ? `${req._uploadRelativeSubdir}/${baseName}`
        : baseName;
      cb(null, baseName);
    },
  }),
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!AVATAR_ALLOWED_EXT.has(ext)) {
      return cb(new ApiError(400, 'Ảnh đại diện chỉ hỗ trợ định dạng JPG, PNG hoặc WEBP.'));
    }
    return cb(null, true);
  },
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB cho ảnh đại diện
  },
});

function serializeUserProfile(user) {
  const person = user.personId && typeof user.personId === 'object' ? user.personId : null;
  const unit = user.unitId && typeof user.unitId === 'object' ? user.unitId : null;

  return {
    _id: user._id,
    username: user.username,
    fullName: user.fullName,
    role: user.role,
    unitId: unit ? unit._id : user.unitId || null,
    unit: unit || null,
    personId: person ? person._id : user.personId || null,
    person: person || null,
    avatarUrl: user.avatarUrl || '',
    bannerPreset: user.bannerPreset || 'royal_indigo',
    bannerCustomColor: user.bannerCustomColor || '#2B3B96',
    positionTitle:
      user.positionTitle ||
      (person?.academicDegree ? `${person.academicDegree}` : '') ||
      '',
    bio: user.bio || '',
    email: user.email || person?.email || '',
    phone: user.phone || person?.phone || '',
    orcid: user.orcid || person?.orcid || '',
    googleScholarUrl: user.googleScholarUrl || person?.googleScholarUrl || '',
    scopusId: user.scopusId || person?.scopusId || '',
    bankInfo: {
      bankName: user.bankInfo?.bankName || '',
      accountNumber: user.bankInfo?.accountNumber || '',
      accountHolder: user.bankInfo?.accountHolder || user.fullName || '',
      branch: user.bankInfo?.branch || '',
    },
    createdAt: user.createdAt,
  };
}

const loginBodySchema = z
  .object({
    username: z.string().trim().optional(),
    identifier: z.string().trim().optional(),
    password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
  })
  .refine((val) => Boolean((val.username || val.identifier || '').trim()), {
    message: 'Vui lòng nhập tên đăng nhập, Email, Mã giảng viên hoặc Mã sinh viên',
    path: ['username'],
  });

const RESET_OTP_TTL_MINUTES = 10;
const MAX_RESET_OTP_ATTEMPTS = 5;
const RESET_RESEND_COOLDOWN_MS = 30 * 1000;

function hashResetOtp(userId, otpCode) {
  return crypto
    .createHash('sha256')
    .update(`${env.jwtSecret}:pwd-reset:${String(userId)}:${String(otpCode).trim()}`)
    .digest('hex');
}

function maskEmailAddress(email = '') {
  const raw = String(email || '').trim();
  const atIdx = raw.indexOf('@');
  if (atIdx <= 0) return raw;
  const local = raw.slice(0, atIdx);
  const domain = raw.slice(atIdx + 1);
  if (local.length <= 2) {
    return `${local[0] || '*'}***@${domain}`;
  }
  if (local.length <= 4) {
    return `${local.slice(0, 1)}***${local.slice(-1)}@${domain}`;
  }
  return `${local.slice(0, 2)}***${local.slice(-2)}@${domain}`;
}

/**
 * Tra cứu tài khoản người dùng đa định danh:
 * Hỗ trợ đăng nhập & khôi phục mật khẩu bằng:
 * 1) Tên đăng nhập (username)
 * 2) Địa chỉ Email (email trên User hoặc hồ sơ Person)
 * 3) Mã giảng viên / Mã cán bộ (Person.code)
 * 4) Mã sinh viên / MSSV (Person.code)
 */
async function resolveUserByLoginIdentifier(rawInput, { extraSelect = '' } = {}) {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return { user: null, linkedPerson: null };

  const lower = trimmed.toLowerCase();
  const upper = trimmed.toUpperCase();
  const isEmailLike = lower.includes('@');
  const safeCodeUsername = lower.replace(/[^a-z0-9._-]+/g, '').slice(0, 48);

  const applySelect = (q) => (extraSelect ? q.select(extraSelect) : q);

  // 1. Khớp trực tiếp theo Tên đăng nhập
  let user = await applySelect(User.findOne({ deletedAt: null, username: lower }));
  if (user) {
    const linkedPerson = user.personId
      ? await Person.findOne({ _id: user.personId, deletedAt: null })
          .select('_id code email fullName personType')
          .lean()
      : null;
    return { user, linkedPerson };
  }

  // 2. Khớp trực tiếp theo Email trên bảng User
  if (isEmailLike) {
    user = await applySelect(User.findOne({ deletedAt: null, email: lower }));
    if (user) {
      const linkedPerson = user.personId
        ? await Person.findOne({ _id: user.personId, deletedAt: null })
            .select('_id code email fullName personType')
            .lean()
        : null;
      return { user, linkedPerson };
    }
  }

  // 3. Khớp qua Hồ sơ Nhân sự / Giảng viên / Sinh viên (Mã GV, Mã SV/MSSV hoặc Email học thuật)
  const personOrClauses = [{ code: upper }];
  if (isEmailLike) {
    personOrClauses.push({ email: lower });
  }
  const personDoc = await Person.findOne({
    deletedAt: null,
    $or: personOrClauses,
  })
    .select('_id code email fullName personType')
    .lean();

  if (personDoc) {
    const userOrClauses = [{ personId: personDoc._id }];
    if (safeCodeUsername && safeCodeUsername.length >= 3) {
      userOrClauses.push({ username: safeCodeUsername });
    }
    if (personDoc.code) {
      userOrClauses.push({ username: personDoc.code.toLowerCase() });
    }
    if (personDoc.email) {
      userOrClauses.push({ email: personDoc.email.toLowerCase() });
    }
    user = await applySelect(
      User.findOne({
        deletedAt: null,
        $or: userOrClauses,
      })
    );
    if (user) {
      return { user, linkedPerson: personDoc };
    }
  }

  // 4. Dự phòng khớp mã nhân sự viết liền thành username (khi gõ có dấu gạch ngang nhưng username lưu dạng gộp)
  if (safeCodeUsername && safeCodeUsername !== lower && safeCodeUsername.length >= 3) {
    user = await applySelect(User.findOne({ deletedAt: null, username: safeCodeUsername }));
    if (user) {
      return { user, linkedPerson: personDoc || null };
    }
  }

  return { user: null, linkedPerson: personDoc || null };
}

router.post(
  '/login',
  authLoginRateLimiter,
  validate({ body: loginBodySchema }),
  asyncHandler(async (req, res) => {
    const rawIdentifier = (req.body.username || req.body.identifier || '').trim();
    const { password } = req.body;
    const sysCfg = await getRuntimeSettings();
    const maxAttempts = Math.max(3, Number(sysCfg.maxFailedLoginAttempts) || MAX_FAILED_ATTEMPTS);
    const lockDurationMs =
      Math.max(1, Number(sysCfg.lockoutDurationMinutes) || 15) * 60 * 1000;
    const sessionHours = Math.max(1, Number(sysCfg.sessionDurationHours) || 8);
    const dynamicCookieMaxAge = sessionHours * 60 * 60 * 1000;

    const { user, linkedPerson } = await resolveUserByLoginIdentifier(rawIdentifier, {
      extraSelect: '+passwordHash',
    });

    if (!user || !user.isActive) {
      throw new ApiError(401, 'Thông tin đăng nhập hoặc mật khẩu không đúng.');
    }

    // Tự động đồng bộ liên kết personId & email nếu tài khoản đăng nhập bằng Mã GV/SV hoặc Email hồ sơ nhân sự
    if (linkedPerson && !user.personId) {
      user.personId = linkedPerson._id;
    }
    if (linkedPerson?.email && !user.email) {
      user.email = linkedPerson.email.toLowerCase();
    }

    // Khi bật Chế độ Bảo trì Hệ thống, chỉ cho phép Quản trị viên đăng nhập điều hành
    if (sysCfg.maintenanceMode && user.role !== ROLES.ADMIN) {
      throw new ApiError(
        503,
        sysCfg.maintenanceMessage ||
          'Hệ thống đang tạm bảo trì nâng cấp định kỳ. Vui lòng đăng nhập lại sau.'
      );
    }

    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      const remainingMins = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
      throw new ApiError(
        423,
        `Tài khoản đang tạm khóa do nhập sai mật khẩu quá ${maxAttempts} lần. Vui lòng thử lại sau ${remainingMins} phút.`
      );
    }

    const matched = await bcrypt.compare(password, user.passwordHash);
    if (!matched) {
      const nextFailures = (user.failedLoginAttempts || 0) + 1;
      user.failedLoginAttempts = nextFailures;

      if (nextFailures >= maxAttempts) {
        user.lockedUntil = new Date(Date.now() + lockDurationMs);
        user.failedLoginAttempts = 0;
      }
      await user.save();

      await recordAudit(req, {
        action: 'LOGIN_FAILED',
        module: 'M01',
        targetId: user._id,
        targetCode: user.username,
        summary: `Đăng nhập thất bại vào tài khoản "${user.username}"`,
        actorOverride: { _id: user._id, username: user.username, fullName: user.fullName },
      });

      if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
        throw new ApiError(
          423,
          `Bạn đã nhập sai mật khẩu ${maxAttempts} lần liên tiếp. Tài khoản tạm khóa trong ${Math.round(lockDurationMs / 60000)} phút.`
        );
      }
      throw new ApiError(401, 'Thông tin đăng nhập hoặc mật khẩu không đúng.');
    }

    user.failedLoginAttempts = 0;
    user.lockedUntil = null;
    await user.save();

    const populatedUser = await User.findById(user._id)
      .populate('unitId', 'code name')
      .populate('personId', 'code fullName personType academicDegree email phone orcid googleScholarUrl scopusId hIndex')
      .lean();

    const tokenPayload = {
      sub: String(user._id),
      username: user.username,
      fullName: user.fullName,
      role: user.role,
      unitId: user.unitId ? String(user.unitId) : null,
      personId: user.personId ? String(user.personId) : null,
      sv: user.sessionVersion || 1,
    };

    const token = jwt.sign(tokenPayload, env.jwtSecret, { expiresIn: `${sessionHours}h` });

    res.cookie('access_token', token, {
      ...resolveCookieOptions(req),
      maxAge: dynamicCookieMaxAge,
    });

    await recordAudit(req, {
      action: 'LOGIN',
      module: 'M01',
      targetId: user._id,
      targetCode: user.username,
      summary: `Đăng nhập hệ thống thành công (${user.username})`,
      actorOverride: tokenPayload,
    });

    sendSuccess(res, {
      message: 'Đăng nhập thành công',
      data: serializeUserProfile(populatedUser || user),
    });
  })
);

const forgotPasswordSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập Email, tên đăng nhập, mã giảng viên hoặc mã sinh viên')
    .max(120),
});

router.post(
  '/forgot-password',
  authLoginRateLimiter,
  validate({ body: forgotPasswordSchema }),
  asyncHandler(async (req, res) => {
    const { identifier } = req.body;
    const { user, linkedPerson } = await resolveUserByLoginIdentifier(identifier, {
      extraSelect: '+resetPasswordSentAt +resetPasswordExpiresAt +resetPasswordAttempts',
    });

    if (!user || !user.isActive) {
      throw new ApiError(
        404,
        'Không tìm thấy tài khoản đang hoạt động khớp với Email, tên đăng nhập hoặc mã số vừa nhập.'
      );
    }

    const targetEmail = String(user.email || linkedPerson?.email || '')
      .trim()
      .toLowerCase();
    if (!targetEmail || !targetEmail.includes('@')) {
      throw new ApiError(
        400,
        'Tài khoản này chưa cập nhật địa chỉ Email nhận mã xác thực. Vui lòng liên hệ Quản trị viên hệ thống để bổ sung Email.'
      );
    }

    if (
      env.nodeEnv !== 'test' &&
      user.resetPasswordSentAt &&
      Date.now() - user.resetPasswordSentAt.getTime() < RESET_RESEND_COOLDOWN_MS
    ) {
      const waitSec = Math.ceil(
        (RESET_RESEND_COOLDOWN_MS - (Date.now() - user.resetPasswordSentAt.getTime())) / 1000
      );
      throw new ApiError(
        429,
        `Mã xác thực vừa được gửi. Vui lòng đợi ${waitSec} giây trước khi yêu cầu gửi lại mã mới.`
      );
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    user.resetPasswordOtpHash = hashResetOtp(user._id, otpCode);
    user.resetPasswordExpiresAt = new Date(Date.now() + RESET_OTP_TTL_MINUTES * 60 * 1000);
    user.resetPasswordAttempts = 0;
    user.resetPasswordSentAt = new Date();
    if (!user.email) {
      user.email = targetEmail;
    }
    await user.save();

    const tpl = buildPasswordResetOtpTemplate({
      recipientName: user.fullName,
      username: user.username,
      identifierLabel: linkedPerson?.code || '',
      otpCode,
      expiresInMinutes: RESET_OTP_TTL_MINUTES,
    });

    const mailRes = await sendSystemEmail({
      to: targetEmail,
      recipientName: user.fullName,
      subject: tpl.subject,
      text: tpl.text,
      html: tpl.html,
      category: 'password_reset_otp',
      triggerKey: 'password_reset_otp',
    });

    const maskedEmail = maskEmailAddress(targetEmail);

    await recordAudit(req, {
      action: 'REQUEST_PASSWORD_RESET',
      module: 'M01',
      targetId: user._id,
      targetCode: user.username,
      summary: `Yêu cầu gửi mã OTP đặt lại mật khẩu cho tài khoản "${user.username}" (${maskedEmail})`,
      actorOverride: { _id: user._id, username: user.username, fullName: user.fullName },
    });

    const isSimulatedDev = mailRes.mode !== 'smtp' && env.nodeEnv !== 'production';

    sendSuccess(res, {
      message:
        mailRes.mode === 'smtp'
          ? `Đã gửi mã xác thực OTP 6 chữ số tới hộp thư ${maskedEmail}. Vui lòng kiểm tra Email (bao gồm mục Thư rác/Quảng cáo).`
          : `Đã tạo mã xác thực OTP 6 chữ số cho tài khoản "${user.username}" (${maskedEmail}).`,
      data: {
        username: user.username,
        maskedEmail,
        expiresInMinutes: RESET_OTP_TTL_MINUTES,
        deliveryMode: mailRes.mode,
        ...(isSimulatedDev ? { devOtpPreview: otpCode } : {}),
      },
    });
  })
);

const resetPasswordWithOtpSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, 'Thiếu thông tin định danh tài khoản')
    .max(120),
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Mã xác thực OTP phải gồm đúng 6 chữ số'),
  newPassword: z
    .string()
    .min(6, 'Mật khẩu mới phải có tối thiểu 6 ký tự')
    .max(100, 'Mật khẩu mới tối đa 100 ký tự'),
});

router.post(
  '/reset-password',
  authLoginRateLimiter,
  validate({ body: resetPasswordWithOtpSchema }),
  asyncHandler(async (req, res) => {
    const { identifier, otp, newPassword } = req.body;
    const { user } = await resolveUserByLoginIdentifier(identifier, {
      extraSelect:
        '+passwordHash +resetPasswordOtpHash +resetPasswordExpiresAt +resetPasswordAttempts',
    });

    if (!user || !user.isActive) {
      throw new ApiError(404, 'Tài khoản không tồn tại hoặc đã bị khóa.');
    }

    if (
      !user.resetPasswordOtpHash ||
      !user.resetPasswordExpiresAt ||
      user.resetPasswordExpiresAt.getTime() < Date.now()
    ) {
      throw new ApiError(
        400,
        'Mã xác thực OTP đã hết hạn hoặc chưa được khởi tạo. Vui lòng bấm gửi lại mã xác thực mới.'
      );
    }

    if ((user.resetPasswordAttempts || 0) >= MAX_RESET_OTP_ATTEMPTS) {
      user.resetPasswordOtpHash = '';
      user.resetPasswordExpiresAt = null;
      user.resetPasswordAttempts = 0;
      await user.save();
      throw new ApiError(
        429,
        'Bạn đã nhập sai mã xác thực quá 5 lần. Vui lòng yêu cầu gửi lại mã OTP mới.'
      );
    }

    const expectedHash = hashResetOtp(user._id, otp);
    const actualBuf = Buffer.from(user.resetPasswordOtpHash, 'utf8');
    const expectedBuf = Buffer.from(expectedHash, 'utf8');
    const isValidOtp =
      actualBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(actualBuf, expectedBuf);

    if (!isValidOtp) {
      const nextAttempts = (user.resetPasswordAttempts || 0) + 1;
      user.resetPasswordAttempts = nextAttempts;
      if (nextAttempts >= MAX_RESET_OTP_ATTEMPTS) {
        user.resetPasswordOtpHash = '';
        user.resetPasswordExpiresAt = null;
      }
      await user.save();

      const remaining = Math.max(0, MAX_RESET_OTP_ATTEMPTS - nextAttempts);
      throw new ApiError(
        400,
        remaining > 0
          ? `Mã xác thực OTP không chính xác (còn ${remaining} lần thử).`
          : 'Mã xác thực OTP đã bị hủy do nhập sai quá số lần cho phép. Vui lòng gửi lại mã mới.'
      );
    }

    user.passwordHash = await bcrypt.hash(newPassword, 10);
    user.sessionVersion = (user.sessionVersion || 1) + 1;
    user.failedLoginAttempts = 0;
    user.lockedUntil = null;
    user.resetPasswordOtpHash = '';
    user.resetPasswordExpiresAt = null;
    user.resetPasswordAttempts = 0;
    user.resetPasswordSentAt = null;
    await user.save();
    invalidateAuthUserCache(user._id);

    await recordAudit(req, {
      action: 'RESET_PASSWORD',
      module: 'M01',
      targetId: user._id,
      targetCode: user.username,
      summary: `Đặt lại mật khẩu thành công qua xác thực Email OTP cho tài khoản "${user.username}"`,
      actorOverride: { _id: user._id, username: user.username, fullName: user.fullName },
    });

    sendSuccess(res, {
      message: 'Đặt lại mật khẩu thành công! Bạn có thể đăng nhập ngay bằng mật khẩu mới.',
      data: {
        username: user.username,
      },
    });
  })
);

router.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const cookieToken = req.cookies?.access_token;
    if (cookieToken) {
      try {
        const decoded = jwt.verify(cookieToken, env.jwtSecret);
        await recordAudit(req, {
          action: 'LOGOUT',
          module: 'M01',
          targetId: decoded.sub,
          targetCode: decoded.username,
          summary: `Đăng xuất khỏi hệ thống (${decoded.username})`,
          actorOverride: decoded,
        });
      } catch {
        // Bỏ qua nếu token đã hết hạn
      }
    }

    res.clearCookie('access_token', resolveCookieOptions(req));
    sendSuccess(res, { message: 'Bạn đã đăng xuất.' });
  })
);

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await User.findOne({ _id: req.user.sub, deletedAt: null, isActive: true })
      .populate('unitId', 'code name')
      .populate('personId', 'code fullName personType academicDegree email phone orcid googleScholarUrl scopusId hIndex')
      .lean();

    if (!user) {
      res.clearCookie('access_token', resolveCookieOptions(req));
      throw new ApiError(401, 'Tài khoản không còn hoạt động. Vui lòng đăng nhập lại.');
    }

    sendSuccess(res, {
      data: serializeUserProfile(user),
    });
  })
);

// ==================== CẬP NHẬT HỒ SƠ CÁ NHÂN KIỂU DISCORD & TẢI ẢNH AVATAR ====================

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Họ và tên tối thiểu 2 ký tự').max(120).optional(),
  positionTitle: z.string().trim().max(120).optional(),
  bio: z.string().trim().max(500, 'Tiểu sử tối đa 500 ký tự').optional(),
  email: z
    .string()
    .trim()
    .max(120)
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Email không hợp lệ')
    .optional(),
  phone: z.string().trim().max(30).optional(),
  orcid: z.string().trim().max(60).optional(),
  googleScholarUrl: z.string().trim().max(300).optional(),
  scopusId: z.string().trim().max(60).optional(),
  bannerPreset: z.enum(PROFILE_BANNER_PRESETS).optional(),
  bannerCustomColor: z
    .string()
    .trim()
    .refine((v) => !v || /^#[0-9a-fA-F]{6}$/.test(v), 'Mã màu không hợp lệ')
    .optional(),
  avatarUrl: z.string().trim().max(500).optional(),
  bankInfo: z
    .object({
      bankName: z.string().trim().max(100).optional().default(''),
      accountNumber: z.string().trim().max(50).optional().default(''),
      accountHolder: z.string().trim().max(120).optional().default(''),
      branch: z.string().trim().max(120).optional().default(''),
    })
    .optional(),
});

router.patch(
  '/profile',
  requireAuth,
  validate({ body: updateProfileSchema }),
  asyncHandler(async (req, res) => {
    const user = await User.findOne({ _id: req.user.sub, deletedAt: null });
    if (!user) throw new ApiError(404, 'Không tìm thấy tài khoản.');

    const patch = req.body;
    if (patch.fullName !== undefined) user.fullName = patch.fullName;
    if (patch.positionTitle !== undefined) user.positionTitle = patch.positionTitle;
    if (patch.bio !== undefined) user.bio = patch.bio;
    if (patch.email !== undefined) user.email = patch.email;
    if (patch.phone !== undefined) user.phone = patch.phone;
    if (patch.orcid !== undefined) user.orcid = patch.orcid;
    if (patch.googleScholarUrl !== undefined) user.googleScholarUrl = patch.googleScholarUrl;
    if (patch.scopusId !== undefined) user.scopusId = patch.scopusId;
    if (patch.bannerPreset !== undefined) user.bannerPreset = patch.bannerPreset;
    if (patch.bannerCustomColor !== undefined && patch.bannerCustomColor) {
      user.bannerCustomColor = patch.bannerCustomColor;
    }
    if (patch.avatarUrl !== undefined) {
      user.avatarUrl = patch.avatarUrl;
      if (!patch.avatarUrl.startsWith('/api/auth/avatar/')) {
        user.avatarStoredPath = '';
        user.avatarMimeType = '';
      }
    }
    if (patch.bankInfo !== undefined) {
      user.bankInfo = {
        bankName: patch.bankInfo.bankName ?? user.bankInfo?.bankName ?? '',
        accountNumber: patch.bankInfo.accountNumber ?? user.bankInfo?.accountNumber ?? '',
        accountHolder: patch.bankInfo.accountHolder ?? user.bankInfo?.accountHolder ?? '',
        branch: patch.bankInfo.branch ?? user.bankInfo?.branch ?? '',
      };
    }

    user.updatedBy = req.user.sub;
    await user.save();

    // Đồng bộ thông tin liên hệ & học thuật sang hồ sơ Person M03 liên kết (nếu có)
    if (user.personId) {
      const personPatch = {};
      if (patch.fullName !== undefined) {
        personPatch.fullName = patch.fullName;
        personPatch.fullNameNormalized = normalizeVietnamese(patch.fullName);
      }
      if (patch.email !== undefined) personPatch.email = patch.email;
      if (patch.phone !== undefined) personPatch.phone = patch.phone;
      if (patch.orcid !== undefined) personPatch.orcid = patch.orcid;
      if (patch.googleScholarUrl !== undefined) {
        personPatch.googleScholarUrl = patch.googleScholarUrl;
      }
      if (patch.scopusId !== undefined) personPatch.scopusId = patch.scopusId;

      if (Object.keys(personPatch).length > 0) {
        await Person.updateOne({ _id: user.personId }, { $set: personPatch });
      }
    }

    await recordAudit(req, {
      action: 'UPDATE_PROFILE',
      module: 'M01',
      targetId: user._id,
      targetCode: user.username,
      summary: `${user.fullName} cập nhật thông tin hồ sơ cá nhân`,
    });

    const populated = await User.findById(user._id)
      .populate('unitId', 'code name')
      .populate('personId', 'code fullName personType academicDegree email phone orcid googleScholarUrl scopusId hIndex')
      .lean();

    sendSuccess(res, {
      message: 'Đã lưu cập nhật hồ sơ cá nhân thành công.',
      data: serializeUserProfile(populated || user),
    });
  })
);

router.post(
  '/avatar',
  requireAuth,
  uploadAvatar.single('avatar'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw new ApiError(400, 'Vui lòng chọn tệp ảnh đại diện (JPG, PNG, WEBP ≤ 5 MB).');
    }

    const user = await User.findOne({ _id: req.user.sub, deletedAt: null });
    if (!user) throw new ApiError(404, 'Không tìm thấy tài khoản.');

    // Dọn tệp avatar cũ của chính người dùng này trên đĩa nếu có
    if (user.avatarStoredPath) {
      const oldFull = path.resolve(UPLOAD_ROOT_DIR, user.avatarStoredPath);
      if (oldFull.startsWith(UPLOAD_ROOT_DIR) && fs.existsSync(oldFull)) {
        try {
          fs.unlinkSync(oldFull);
        } catch {
          // ignore
        }
      }
    }

    user.avatarStoredPath = req.file._relativeStoredPath || req.file.filename;
    user.avatarMimeType = req.file.mimetype || 'image/jpeg';
    user.avatarUrl = `/api/auth/avatar/${user._id}?v=${Date.now()}`;
    user.updatedBy = req.user.sub;
    await user.save();

    await recordAudit(req, {
      action: 'UPDATE_PROFILE',
      module: 'M01',
      targetId: user._id,
      targetCode: user.username,
      summary: `${user.fullName} cập nhật ảnh đại diện cá nhân`,
    });

    const populated = await User.findById(user._id)
      .populate('unitId', 'code name')
      .populate('personId', 'code fullName personType academicDegree email phone orcid googleScholarUrl scopusId hIndex')
      .lean();

    sendSuccess(res, {
      message: 'Đã tải lên ảnh đại diện mới.',
      data: serializeUserProfile(populated || user),
    });
  })
);

router.get(
  '/avatar/:userId',
  asyncHandler(async (req, res) => {
    if (!mongoose.Types.ObjectId.isValid(req.params.userId)) {
      throw new ApiError(404, 'Không tìm thấy ảnh đại diện.');
    }
    const user = await User.findById(req.params.userId)
      .select('avatarStoredPath avatarMimeType')
      .lean();
    if (!user?.avatarStoredPath) {
      throw new ApiError(404, 'Tài khoản chưa có ảnh đại diện tải lên.');
    }

    const fullPath = path.resolve(UPLOAD_ROOT_DIR, user.avatarStoredPath);
    if (!fullPath.startsWith(UPLOAD_ROOT_DIR) || !fs.existsSync(fullPath)) {
      throw new ApiError(404, 'Tệp ảnh đại diện không tồn tại trên máy chủ.');
    }

    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Content-Type', user.avatarMimeType || 'image/jpeg');
    return res.sendFile(fullPath);
  })
);

// ==================== TỔNG HỢP KHÔNG GIAN CÁ NHÂN 4 TAB TRONG MODAL PROFILE ====================

router.get(
  '/my-workspace',
  requireAuth,
  asyncHandler(async (req, res) => {
    const activityPage = Math.max(1, Number(req.query.activityPage) || 1);
    const activityLimit = Math.min(20, Math.max(5, Number(req.query.activityLimit) || 6));
    const academicYear = String(req.query.academicYear || '2026-2027').trim();

    const user = await User.findOne({ _id: req.user.sub, deletedAt: null })
      .populate('unitId', 'code name')
      .populate('personId', 'code fullName personType academicDegree email phone orcid googleScholarUrl scopusId hIndex')
      .lean();
    if (!user) throw new ApiError(404, 'Không tìm thấy tài khoản.');

    const personObj = user.personId && typeof user.personId === 'object' ? user.personId : null;
    const pid = personObj?._id || null;
    const normName = normalizeVietnamese(user.fullName || '').replace(
      /[.*+?^${}()|[\]\\]/g,
      '\\$&'
    );

    const isOpsRole = user.role === ROLES.ADMIN || user.role === ROLES.STAFF;
    const isFacultyLeader = user.role === ROLES.FACULTY_LEADER;

    const buildPersonalOr = (idFields, nameField = '') => {
      // Tài khoản điều hành toàn trường (Admin / Chuyên viên) chưa gắn hồ sơ cá nhân M03 -> hiển thị toàn bộ hồ sơ đang điều hành
      if (isOpsRole && !pid) {
        return { deletedAt: null };
      }
      if (isFacultyLeader && !pid && user.unitId) {
        return { deletedAt: null, unitId: user.unitId._id || user.unitId };
      }

      const clauses = [];
      if (pid) {
        for (const f of idFields) {
          clauses.push({ [f]: pid });
          clauses.push({ [f]: String(pid) });
        }
      }
      if (normName && nameField) {
        clauses.push({ [nameField]: { $regex: normName, $options: 'i' } });
      }
      if (clauses.length === 0) {
        clauses.push({ createdBy: user._id });
      }
      return { deletedAt: null, $or: clauses };
    };

    const disbursementFilter =
      pid || !isOpsRole
        ? buildPersonalOr(['participantPersonIds', 'recipientPersonId'], 'recipientNameNormalized')
        : { deletedAt: null };

    const activityFilter = {
      $or: [{ actorId: user._id }, { actorUsername: user.username }],
    };

    const [
      quotaItems,
      myProjects,
      myStudentProjects,
      myPublications,
      myMaterials,
      conversionAgg,
      myDisbursements,
      recentActivities,
      totalActivities,
    ] = await Promise.all([
      Catalog.find({ type: 'dinh_muc_gio', deletedAt: null, isActive: true }).lean(),
      Project.find(buildPersonalOr(['members.personId'], 'leaderNameNormalized'))
        .select('code titleVi level status academicYear budget disbursedAmount paymentStatus')
        .sort({ updatedAt: -1 })
        .limit(8)
        .lean(),
      StudentProject.find(
        buildPersonalOr(['members.personId', 'supervisors.personId'], 'leaderNameNormalized')
      )
        .select('code titleVi projectType status academicYear budget disbursedAmount paymentStatus')
        .sort({ updatedAt: -1 })
        .limit(6)
        .lean(),
      Publication.find(buildPersonalOr(['authors.personId'], 'authorsNormalized'))
        .select('code title publicationType publishYear journalName conferenceName')
        .sort({ publishYear: -1, updatedAt: -1 })
        .limit(8)
        .lean(),
      TeachingMaterial.find(buildPersonalOr(['members.personId'], 'editorNameNormalized'))
        .select('code title materialType publishYear status')
        .sort({ publishYear: -1, updatedAt: -1 })
        .limit(6)
        .lean(),
      pid
        ? ConversionResult.aggregate([
            {
              $match: {
                deletedAt: null,
                isLatestBatch: true,
                academicYear,
                personId: pid,
              },
            },
            {
              $group: {
                _id: null,
                totalHours: { $sum: '$convertedHours' },
                totalPoints: { $sum: '$convertedPoints' },
                productCount: { $sum: 1 },
              },
            },
          ])
        : Promise.resolve([]),
      Disbursement.find(disbursementFilter)
        .sort({ status: 1, updatedAt: -1 })
        .limit(12)
        .lean(),
      AuditLog.find(activityFilter)
        .sort({ createdAt: -1 })
        .skip((activityPage - 1) * activityLimit)
        .limit(activityLimit)
        .lean(),
      AuditLog.countDocuments(activityFilter),
    ]);

    // Tính định mức giờ chuẩn theo học vị nếu là giảng viên / nhân sự học thuật
    let quotaHours = 120;
    const degNorm = normalizeVietnamese(personObj?.academicDegree || user.positionTitle || '');
    for (const q of quotaItems) {
      const qNorm = q.nameNormalized || normalizeVietnamese(q.name || '');
      if (qNorm && degNorm.includes(qNorm) && typeof q.numericValue === 'number') {
        quotaHours = q.numericValue;
        break;
      }
    }
    if (degNorm.includes('giao su')) quotaHours = 240;
    else if (degNorm.includes('tien si')) quotaHours = 180;

    const achievedHours = Math.round((conversionAgg?.[0]?.totalHours || 0) * 100) / 100;
    const achievedPoints = Math.round((conversionAgg?.[0]?.totalPoints || 0) * 100) / 100;
    const convertedProductsCount = conversionAgg?.[0]?.productCount || 0;
    const quotaPct = quotaHours > 0 ? Math.min(200, Math.round((achievedHours / quotaHours) * 100)) : 0;

    const waitingConfirmList = myDisbursements.filter((d) => d.status === 'cho_xac_nhan');
    const totalConfirmedReceived = myDisbursements
      .filter((d) => d.status === 'da_chi_tra')
      .reduce((sum, d) => sum + (Number(d.amount) || 0), 0);

    sendSuccess(res, {
      data: {
        profile: serializeUserProfile(user),
        research: {
          academicYear,
          hasLinkedPerson: Boolean(pid),
          achievedHours,
          achievedPoints,
          quotaHours,
          quotaPct,
          convertedProductsCount,
          projects: myProjects,
          studentProjects: myStudentProjects,
          publications: myPublications,
          materials: myMaterials,
          totalWorksCount:
            myProjects.length +
            myStudentProjects.length +
            myPublications.length +
            myMaterials.length,
        },
        finance: {
          waitingConfirmCount: waitingConfirmList.length,
          totalConfirmedReceived,
          items: myDisbursements,
        },
        activities: {
          items: recentActivities,
          meta: {
            page: activityPage,
            limit: activityLimit,
            total: totalActivities,
          },
        },
      },
    });
  })
);

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Vui lòng nhập mật khẩu hiện tại'),
  newPassword: z.string().min(6, 'Mật khẩu mới phải có ít nhất 6 ký tự'),
});

router.patch(
  '/change-password',
  requireAuth,
  validate({ body: changePasswordSchema }),
  asyncHandler(async (req, res) => {
    const user = await User.findOne({ _id: req.user.sub, deletedAt: null }).select('+passwordHash');
    if (!user) {
      throw new ApiError(404, 'Không tìm thấy tài khoản.');
    }

    const matched = await bcrypt.compare(req.body.currentPassword, user.passwordHash);
    if (!matched) {
      throw new ApiError(400, 'Mật khẩu hiện tại không chính xác.', {
        currentPassword: 'Mật khẩu hiện tại không chính xác',
      });
    }

    user.passwordHash = await bcrypt.hash(req.body.newPassword, 10);
    user.sessionVersion = (user.sessionVersion || 1) + 1;
    user.updatedBy = req.user.sub;
    await user.save();

    // Cấp lại ngay cookie phiên mới cho thiết bị hiện tại, đồng thời vô hiệu hóa mọi token cũ trên thiết bị khác
    const refreshedToken = jwt.sign(
      {
        sub: String(user._id),
        username: user.username,
        fullName: user.fullName,
        role: user.role,
        unitId: user.unitId ? String(user.unitId) : null,
        personId: user.personId ? String(user.personId) : null,
        sv: user.sessionVersion,
      },
      env.jwtSecret,
      { expiresIn: env.jwtExpiresIn }
    );
    res.cookie('access_token', refreshedToken, {
      ...resolveCookieOptions(req),
      maxAge: COOKIE_MAX_AGE_MS,
    });

    await recordAudit(req, {
      action: 'CHANGE_PASSWORD',
      module: 'M01',
      targetId: user._id,
      targetCode: user.username,
      summary: `Người dùng "${user.username}" tự đổi mật khẩu cá nhân`,
    });

    sendSuccess(res, { message: 'Đổi mật khẩu thành công.' });
  })
);

export default router;
