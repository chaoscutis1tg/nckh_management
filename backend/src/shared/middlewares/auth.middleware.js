import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { hasPermission, ROLE_SCOPE } from '../../config/permissions.js';
import { User } from '../../modules/system/user.model.js';
import { ApiError } from '../utils/apiResponse.js';

// Cache ngắn 5 giây trạng thái tài khoản để không tạo áp lực đọc DB nhưng vẫn đảm bảo thu hồi quyền / khóa tài khoản tức thì
const authUserStateCache = new Map();
const AUTH_STATE_TTL_MS = 5000;

export function invalidateAuthUserCache(userId) {
  if (!userId) {
    authUserStateCache.clear();
    return;
  }
  authUserStateCache.delete(String(userId));
}

async function resolveActiveUserState(userId) {
  const key = String(userId || '');
  const now = Date.now();
  const cached = authUserStateCache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.user;
  }

  const user = await User.findOne({ _id: key, deletedAt: null, isActive: true })
    .select('_id username fullName role unitId personId sessionVersion isActive deletedAt')
    .lean();

  if (authUserStateCache.size > 500) {
    authUserStateCache.clear();
  }
  authUserStateCache.set(key, { user, expiresAt: now + AUTH_STATE_TTL_MS });
  return user;
}

export const requireAuth = async (req, res, next) => {
  const cookieToken = req.cookies?.access_token;
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
  const token = cookieToken || bearerToken;

  if (!token) {
    return next(new ApiError(401, 'Vui lòng đăng nhập để tiếp tục.'));
  }

  try {
    const decoded = jwt.verify(token, env.jwtSecret);
    const liveUser = await resolveActiveUserState(decoded.sub);

    if (!liveUser) {
      res.clearCookie?.('access_token', { path: '/' });
      return next(new ApiError(401, 'Tài khoản đã bị khóa hoặc không còn hoạt động. Vui lòng đăng nhập lại.'));
    }

    const tokenSv = decoded.sv || 1;
    const liveSv = liveUser.sessionVersion || 1;
    if (tokenSv !== liveSv) {
      res.clearCookie?.('access_token', { path: '/' });
      return next(new ApiError(401, 'Mật khẩu tài khoản vừa thay đổi. Vui lòng đăng nhập lại.'));
    }

    // Đồng bộ trực tiếp role / unitId / personId mới nhất từ DB để khi Admin đổi quyền có hiệu lực ngay lập tức
    req.user = {
      ...decoded,
      sub: String(liveUser._id),
      username: liveUser.username,
      fullName: liveUser.fullName,
      role: liveUser.role,
      unitId: liveUser.unitId ? String(liveUser.unitId) : null,
      personId: liveUser.personId ? String(liveUser.personId) : null,
      scope: ROLE_SCOPE[liveUser.role] || 'self',
    };
    return next();
  } catch {
    return next(new ApiError(401, 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.'));
  }
};

export const requireRole = (...allowedRoles) => (req, _res, next) => {
  if (!req.user || !allowedRoles.includes(req.user.role)) {
    return next(new ApiError(403, 'Bạn không có quyền truy cập chức năng này.'));
  }
  return next();
};

export const requirePermission = (permission) => (req, _res, next) => {
  if (!req.user || !hasPermission(req.user.role, permission)) {
    return next(new ApiError(403, 'Tài khoản của bạn không được cấp quyền thực hiện thao tác này.'));
  }
  return next();
};
