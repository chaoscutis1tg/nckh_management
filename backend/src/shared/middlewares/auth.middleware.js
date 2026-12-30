import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { hasPermission, ROLE_SCOPE } from '../../config/permissions.js';
import { ApiError } from '../utils/apiResponse.js';

export const requireAuth = (req, _res, next) => {
  const cookieToken = req.cookies?.access_token;
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
  const token = cookieToken || bearerToken;

  if (!token) {
    return next(new ApiError(401, 'Vui lòng đăng nhập để tiếp tục.'));
  }

  try {
    const decoded = jwt.verify(token, env.jwtSecret);
    req.user = {
      ...decoded,
      scope: ROLE_SCOPE[decoded.role] || 'self',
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
