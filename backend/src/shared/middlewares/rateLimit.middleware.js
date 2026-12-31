import { env } from '../../config/env.js';
import { ApiError } from '../utils/apiResponse.js';

/**
 * Bộ giới hạn tần suất truy cập (Sliding-Window Rate Limiter) bảo vệ API & Đăng nhập (Mục 9).
 */
export function createRateLimiter({
  windowMs = 60 * 1000,
  maxRequests = 300,
  skipInTestUnlessHeader = false,
  message = 'Bạn gửi quá nhiều yêu cầu trong thời gian ngắn. Vui lòng thử lại sau ít phút.',
} = {}) {
  const buckets = new Map();
  const MAX_BUCKETS = 10_000;

  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of buckets.entries()) {
      if (entry.resetAt <= now) buckets.delete(key);
    }
  }, windowMs);
  cleanupTimer.unref?.();

  return (req, res, next) => {
    if (
      skipInTestUnlessHeader &&
      env.nodeEnv === 'test' &&
      req.headers['x-test-ratelimit'] !== '1'
    ) {
      return next();
    }

    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    let entry = buckets.get(ip);

    if (!entry || entry.resetAt <= now) {
      if (!entry && buckets.size >= MAX_BUCKETS) {
        const oldestKey = buckets.keys().next().value;
        if (oldestKey !== undefined) buckets.delete(oldestKey);
      }
      entry = { count: 0, resetAt: now + windowMs };
      buckets.set(ip, entry);
    }

    entry.count += 1;
    const remaining = Math.max(0, maxRequests - entry.count);
    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(remaining));

    if (entry.count > maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return next(new ApiError(429, message));
    }
    return next();
  };
}

export const apiRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 900,
  skipInTestUnlessHeader: true,
});

export const authLoginRateLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  maxRequests: 35,
  skipInTestUnlessHeader: true,
  message: 'Quá nhiều lượt thử đăng nhập từ địa chỉ mạng này. Vui lòng thử lại sau 5 phút.',
});
