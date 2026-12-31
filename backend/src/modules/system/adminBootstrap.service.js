import bcrypt from 'bcryptjs';
import { ROLES } from '../../config/permissions.js';
import { normalizeVietnamese } from '../../shared/utils/vietnamese.js';
import { Unit } from '../catalogs/unit.model.js';
import { User } from './user.model.js';

export const DEFAULT_ADMIN_PASSWORD = process.env.DEFAULT_ADMIN_PASSWORD || '123456';

export const DEFAULT_ADMIN_ACCOUNTS = [
  {
    username: 'admin',
    email: 'dovankhoa091@gmail.com',
    fullName: 'Quản trị viên Hệ thống VHB',
    positionTitle: 'Quản trị viên Hệ thống',
  },
  {
    username: 'subadmin',
    email: 'vankhoa020214@gmail.com',
    fullName: 'Phó Quản trị viên Hệ thống VHB',
    positionTitle: 'Phó Quản trị viên Hệ thống',
  },
];

/**
 * Tự động kiểm tra và khởi tạo 02 tài khoản Quản trị viên mặc định (admin & subadmin)
 * nếu hệ thống chưa có bất kỳ tài khoản Admin đang hoạt động nào.
 */
export async function ensureDefaultAdminAccounts({ syncLegacySeedAdmins = false } = {}) {
  const activeAdminCount = await User.countDocuments({
    role: ROLES.ADMIN,
    deletedAt: null,
    isActive: { $ne: false },
  });

  const qlkhUnit = await Unit.findOne({ code: 'QLKH', deletedAt: null })
    .select('_id')
    .lean()
    .catch(() => null);
  const unitId = qlkhUnit?._id || null;

  if (activeAdminCount === 0) {
    const defaultHash = await bcrypt.hash(DEFAULT_ADMIN_PASSWORD, 10);

    for (const acc of DEFAULT_ADMIN_ACCOUNTS) {
      await User.findOneAndUpdate(
        { username: acc.username },
        {
          $set: {
            username: acc.username,
            passwordHash: defaultHash,
            fullName: acc.fullName,
            fullNameNormalized: normalizeVietnamese(acc.fullName),
            email: acc.email.toLowerCase(),
            positionTitle: acc.positionTitle,
            role: ROLES.ADMIN,
            ...(unitId ? { unitId } : {}),
            isActive: true,
            failedLoginAttempts: 0,
            lockedUntil: null,
            deletedAt: null,
            deletedBy: null,
          },
          $setOnInsert: {
            sessionVersion: 1,
          },
        },
        { upsert: true, returnDocument: 'after' }
      );
    }

    console.log(
      '[AdminBootstrap] Chưa có tài khoản Quản trị viên -> Đã tự động khởi tạo 02 tài khoản Admin mặc định: admin (dovankhoa091@gmail.com) & subadmin (vankhoa020214@gmail.com).'
    );
    return { bootstrapped: true, count: DEFAULT_ADMIN_ACCOUNTS.length };
  }

  // Đồng bộ bổ sung tài khoản subadmin & email mặc định cho CSDL đã chạy seed cũ trước đó
  if (syncLegacySeedAdmins) {
    let defaultHash = null;
    const getHash = async () => {
      if (!defaultHash) {
        defaultHash = await bcrypt.hash(DEFAULT_ADMIN_PASSWORD, 10);
      }
      return defaultHash;
    };

    const existingPrimary = await User.findOne({ username: 'admin' }).select('+passwordHash');
    if (existingPrimary && !existingPrimary.email) {
      existingPrimary.email = 'dovankhoa091@gmail.com';
      existingPrimary.passwordHash = await getHash();
      if (unitId && !existingPrimary.unitId) existingPrimary.unitId = unitId;
      await existingPrimary.save();
    }

    const existingSub = await User.findOne({ username: 'subadmin' });
    if (!existingSub) {
      await User.create({
        username: 'subadmin',
        passwordHash: await getHash(),
        fullName: 'Phó Quản trị viên Hệ thống VHB',
        fullNameNormalized: normalizeVietnamese('Phó Quản trị viên Hệ thống VHB'),
        email: 'vankhoa020214@gmail.com',
        positionTitle: 'Phó Quản trị viên Hệ thống',
        role: ROLES.ADMIN,
        unitId,
        isActive: true,
      });
    } else if (!existingSub.email) {
      existingSub.email = 'vankhoa020214@gmail.com';
      await existingSub.save();
    }
  }

  return { bootstrapped: false, count: activeAdminCount };
}
