import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import { ensureDbReconnecting, isDbConnected } from './config/db.js';
import { env, FRONTEND_DIST_DIR } from './config/env.js';
import apiRoutes from './routes/index.js';
import { compressionMiddleware } from './shared/middlewares/compression.middleware.js';
import { apiRateLimiter } from './shared/middlewares/rateLimit.middleware.js';
import { errorHandler, notFoundHandler } from './shared/middlewares/error.middleware.js';

const app = express();
const isProd = env.nodeEnv === 'production';

let dynamicFrontendMiddleware = null;
export function setFrontendMiddleware(middlewareFn) {
  dynamicFrontendMiddleware = middlewareFn;
}

/**
 * Kiểm tra đường dẫn có phải là route điều hướng SPA hợp lệ hay không.
 * Tuyệt đối KHÔNG trả `index.html` cho `/api/*`, `/assets/*`, `/uploads/*` hoặc tệp tĩnh có phần mở rộng (`.js`, `.css`...)
 * để tránh lỗi `MIME type text/html` khi người dùng đang mở tab cũ giữa lúc nâng cấp phiên bản mới.
 */
export function shouldFallbackToSpaIndex(reqPath = '') {
  const cleanPath = String(reqPath || '/');
  if (
    cleanPath.startsWith('/api') ||
    cleanPath.startsWith('/assets/') ||
    cleanPath.startsWith('/uploads/') ||
    cleanPath.startsWith('/@')
  ) {
    return false;
  }
  if (path.extname(cleanPath)) {
    return false;
  }
  return true;
}

/**
 * Middleware bảo vệ sẵn sàng CSDL:
 * Khi MongoDB mất kết nối tạm thời, trả ngay mã `503 DB_UNAVAILABLE` trong < 2ms (thay vì treo request 10-30 giây)
 * để giao diện giữ nguyên dữ liệu người dùng đang nhập trên form và bật thanh tự động kết nối lại.
 */
export function createDbReadinessGuard({
  checkConnected = isDbConnected,
  triggerReconnect = ensureDbReconnecting,
} = {}) {
  return (req, res, next) => {
    if (req.path === '/health' || req.path === '/modules') {
      return next();
    }
    if (!checkConnected()) {
      triggerReconnect();
      res.setHeader('Retry-After', '3');
      return res.status(503).json({
        success: false,
        code: 'DB_UNAVAILABLE',
        retryable: true,
        message:
          'Cơ sở dữ liệu đang tạm gián đoạn kết nối và hệ thống đang tự động khôi phục. Mọi thông tin bạn vừa nhập trên màn hình vẫn được giữ nguyên — vui lòng chờ vài giây rồi thử lại.',
      });
    }
    return next();
  };
}

// Hỗ trợ nhận diện HTTPS chính xác khi đặt sau Nginx / Cloudflare / IIS Reverse Proxy
app.set('trust proxy', 1);

app.use(
  helmet({
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: false,
    originAgentCluster: false,
    strictTransportSecurity: false,
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: isProd
          ? ["'self'", 'https://static.cloudflareinsights.com']
          : ["'self'", "'unsafe-inline'", "'unsafe-eval'", 'https://static.cloudflareinsights.com'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:', 'http:'],
        mediaSrc: ["'self'", 'data:', 'blob:', 'https:', 'http:'],
        frameSrc: [
          "'self'",
          'blob:',
          'https://drive.google.com',
          'https://docs.google.com',
          'https://www.youtube.com',
          'https://www.youtube-nocookie.com',
          'https://onedrive.live.com',
        ],
        connectSrc: isProd
          ? ["'self'", 'https://api.crossref.org', 'https://cloudflareinsights.com']
          : [
              "'self'",
              'ws:',
              'wss:',
              'http:',
              'https:',
              'https://api.crossref.org',
              'https://cloudflareinsights.com',
            ],
        objectSrc: ["'none'"],
        // Tắt upgrade-insecure-requests để truy cập qua HTTP IP mạng LAN (VD: http://192.168.x.x:3005) trên Điện thoại / PC không bị trình duyệt ép sang HTTPS gây ERR_SSL_PROTOCOL_ERROR
        upgradeInsecureRequests: null,
      },
    },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  })
);

app.use((_req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

const normalizedDomain = String(env.publicDomain || 'vhbiris.io.vn')
  .replace(/^https?:\/\//i, '')
  .replace(/\/+$/, '')
  .trim();

const allowedOrigins = new Set(
  [
    ...String(env.clientUrl || '').split(','),
    env.publicBaseUrl,
    `https://${normalizedDomain}`,
    `https://www.${normalizedDomain}`,
    'https://vhbiris.io.vn',
    'https://www.vhbiris.io.vn',
  ]
    .map((s) => String(s || '').trim().replace(/\/+$/, ''))
    .filter(Boolean)
);

app.use(
  cors({
    origin: (origin, callback) => {
      // Cho phép truy cập cùng nguồn (same-origin Production, Mobile/LAN, Server-to-Server) và các origin cấu hình
      if (!origin || allowedOrigins.has('*') || allowedOrigins.has(origin)) {
        return callback(null, true);
      }
      if (env.nodeEnv !== 'production') {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(cookieParser());
app.use(compressionMiddleware);

if (env.nodeEnv !== 'test') {
  app.use(
    morgan(isProd ? 'combined' : 'dev', {
      skip: (req) =>
        !isProd &&
        (req.url.startsWith('/@') ||
          req.url.startsWith('/src/') ||
          req.url.startsWith('/node_modules/')),
    })
  );
}

// Toàn bộ API nghiệp vụ & tệp minh chứng có kiểm soát quyền RBAC + bảo vệ đứt kết nối CSDL tại /api
app.use('/api', apiRateLimiter, createDbReadinessGuard(), apiRoutes);

// Phục vụ trực tiếp Giao diện Vite HMR (Development) khi khởi chạy gộp từ Backend trên cổng 3005
app.use((req, res, next) => {
  if (req.path.startsWith('/api') || !dynamicFrontendMiddleware) {
    return next();
  }
  if (req.method === 'GET' && !path.extname(req.path)) {
    delete req.headers['if-none-match'];
    delete req.headers['if-modified-since'];
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  }
  return dynamicFrontendMiddleware(req, res, next);
});

// Shim chuyển tiếp an toàn cho tab trình duyệt cũ từng mở Vite Dev (`/@vite/client`) khi máy chủ chuyển sang chạy Production SPA
app.get('/@vite/client', (_req, res, next) => {
  if (dynamicFrontendMiddleware) return next();
  res.setHeader('Cache-Control', 'no-store, must-revalidate');
  res.type('application/javascript; charset=utf-8');
  return res.send(
    'if (typeof window !== "undefined" && !window.__VHB_VITE_MIGRATED__) { window.__VHB_VITE_MIGRATED__ = true; window.location.reload(); }\nexport {};'
  );
});

// Phục vụ trọn gói bản dựng Production Frontend (SPA) trên cùng cổng 3005 khi đã chạy `npm run build`
const indexHtmlPath = path.join(FRONTEND_DIST_DIR, 'index.html');
if (env.serveStatic && env.nodeEnv !== 'test') {
  app.use(
    '/assets',
    (req, res, next) => {
      if (dynamicFrontendMiddleware || !fs.existsSync(indexHtmlPath)) return next();
      return express.static(path.join(FRONTEND_DIST_DIR, 'assets'), {
        maxAge: '365d',
        immutable: true,
        fallthrough: false,
      })(req, res, (err) => {
        if (err && err.statusCode === 404) {
          return res.status(404).end();
        }
        return next(err);
      });
    }
  );

  app.use((req, res, next) => {
    if (dynamicFrontendMiddleware || !fs.existsSync(indexHtmlPath)) return next();
    return express.static(FRONTEND_DIST_DIR, {
      index: false,
      maxAge: '1h',
    })(req, res, next);
  });

  // Điều hướng SPA chỉ cho các đường dẫn trang giao diện (không đè lên /api/*, /assets/* hoặc tệp có đuôi mở rộng)
  app.get('*', (req, res, next) => {
    if (
      dynamicFrontendMiddleware ||
      !shouldFallbackToSpaIndex(req.path) ||
      !fs.existsSync(indexHtmlPath)
    ) {
      return next();
    }
    res.setHeader('Cache-Control', 'no-cache');
    return res.sendFile(indexHtmlPath);
  });
}

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
