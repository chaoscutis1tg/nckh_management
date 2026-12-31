import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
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
        scriptSrc: isProd ? ["'self'"] : ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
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
          ? ["'self'", 'https://api.crossref.org']
          : ["'self'", 'ws:', 'wss:', 'http:', 'https:', 'https://api.crossref.org'],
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

const allowedOrigins = new Set(
  String(env.clientUrl || '')
    .split(',')
    .map((s) => s.trim())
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

// Toàn bộ API nghiệp vụ & tệp minh chứng có kiểm soát quyền RBAC tại /api
app.use('/api', apiRateLimiter, apiRoutes);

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
      })(req, res, next);
    }
  );

  app.use((req, res, next) => {
    if (dynamicFrontendMiddleware || !fs.existsSync(indexHtmlPath)) return next();
    return express.static(FRONTEND_DIST_DIR, {
      index: false,
      maxAge: '1h',
    })(req, res, next);
  });

  // Điều hướng SPA cho mọi route giao diện (không đè lên /api/*)
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || dynamicFrontendMiddleware || !fs.existsSync(indexHtmlPath)) {
      return next();
    }
    res.setHeader('Cache-Control', 'no-cache');
    return res.sendFile(indexHtmlPath);
  });
}

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
