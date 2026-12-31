import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import app, { setFrontendMiddleware } from './app.js';
import { connectDB } from './config/db.js';
import { env, FRONTEND_DIST_DIR, FRONTEND_ROOT_DIR } from './config/env.js';
import { ensureInitialSeedData } from './database/seed.js';
import { ensureInitialDisbursementsSeeded } from './modules/disbursements/disbursement.service.js';
import { ensureDefaultAdminAccounts } from './modules/system/adminBootstrap.service.js';
import {
  startMidnightBackupCron,
  stopMidnightBackupCron,
} from './modules/system/backup.cron.js';
import { attachStaleViteHmrUpgradeBridge } from './shared/utils/viteHmrBridge.js';

let httpServer = null;
let viteServer = null;
let isShuttingDown = false;

function getLocalLanAddress() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return null;
}

const gracefulShutdown = async (signal, exitCode = 0) => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`\n[Server] Nhận tín hiệu ${signal}, đang đóng kết nối an toàn...`);

  // Bảo vệ chống treo quá trình tắt quá 6 giây để Supervisor có thể khởi động lại tức thì
  const forceExitTimer = setTimeout(() => {
    process.exit(exitCode);
  }, 6000);
  forceExitTimer.unref?.();

  stopMidnightBackupCron();

  if (viteServer) {
    try {
      await viteServer.close();
    } catch {
      // ignore
    }
    viteServer = null;
  }

  if (httpServer) {
    await new Promise((resolve) => httpServer.close(resolve));
  }

  if (mongoose.connection.readyState !== 0) {
    try {
      await mongoose.connection.close(false);
      console.log('[MongoDB] Đã đóng kết nối cơ sở dữ liệu an toàn.');
    } catch {
      // ignore
    }
  }

  clearTimeout(forceExitTimer);
  process.exit(exitCode);
};

process.on('SIGINT', () => gracefulShutdown('SIGINT', 0));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM', 0));
process.on('unhandledRejection', (reason) => {
  console.error('[Process] Unhandled Promise Rejection (đã chặn không cho sập tiến trình):', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[Process] Uncaught Exception:', err);
  // Lỗi EADDRINUSE trả mã 78 để Supervisor biết cổng đã có tiến trình khác giữ và không lặp vô hạn
  if (err && err.code === 'EADDRINUSE') {
    process.exit(78);
    return;
  }
  // Các lỗi socket client ngắt kết nối đột ngột (ECONNRESET / EPIPE) không làm hỏng state máy chủ -> giữ sống tiến trình
  if (err && (err.code === 'ECONNRESET' || err.code === 'EPIPE' || err.code === 'ERR_STREAM_WRITE_AFTER_END')) {
    return;
  }
  // Với ngoại lệ nghiêm trọng làm hỏng trạng thái V8, đóng gọn rồi thoát mã 1 để Supervisor tự hồi sinh trong < 1 giây
  gracefulShutdown('UNCAUGHT_EXCEPTION', 1);
});

const runPostConnectInitialization = async () => {
  if (mongoose.connection.readyState !== 1) return;
  try {
    await ensureDefaultAdminAccounts();
    await ensureInitialSeedData();
    await ensureInitialDisbursementsSeeded();
  } catch (err) {
    console.error('[Seed] Lỗi khởi tạo dữ liệu ban đầu:', err.message);
  }
};

const startServer = async () => {
  const connectedImmediately = await connectDB();
  if (connectedImmediately) {
    await runPostConnectInitialization();
  } else {
    // Nếu lúc máy chủ vừa bật mà MongoDB chưa chạy xong, tự động khởi tạo Admin mặc định ngay khi MongoDB kết nối được!
    mongoose.connection.once('connected', () => {
      runPostConnectInitialization();
    });
  }

  httpServer = http.createServer(app);
  // Tránh lỗi trình duyệt tái sử dụng kết nối Keep-Alive đúng lúc Node vừa đóng socket gây ERR_CONNECTION_RESET
  httpServer.keepAliveTimeout = 65_000;
  httpServer.headersTimeout = 66_000;
  httpServer.requestTimeout = 120_000;

  httpServer.on('error', (err) => {
    if (err && err.code === 'EADDRINUSE') {
      console.error(
        `[Server] Cổng ${env.port} đang được sử dụng bởi một tiến trình khác. Vui lòng tắt tiến trình cũ hoặc đổi PORT.`
      );
      process.exit(78);
      return;
    }
    console.error('[HTTP Server] Lỗi tầng socket:', err.message);
  });

  // Chỉ bật Vite HMR Dev Middleware khi chạy lệnh `dev` trực tiếp và không bật cờ SERVE_DIST;
  // Khi chạy `npm start` / `npm run prod` hoặc có `SERVE_DIST=true`, phục vụ trực tiếp gói build nén Gzip siêu tốc từ frontend/dist!
  const hasDistBuild = fs.existsSync(path.join(FRONTEND_DIST_DIR, 'index.html'));
  const wantViteDev =
    env.serveStatic &&
    env.nodeEnv !== 'production' &&
    env.nodeEnv !== 'test' &&
    process.env.SERVE_DIST !== 'true' &&
    (process.env.VITE_HMR === 'true' ||
      process.env.npm_lifecycle_event === 'dev' ||
      !hasDistBuild);

  const viteEntryPath = path.resolve(
    FRONTEND_ROOT_DIR,
    'node_modules',
    'vite',
    'dist',
    'node',
    'index.js'
  );
  if (wantViteDev && fs.existsSync(viteEntryPath)) {
    try {
      const { createServer: createViteServer } = await import(
        pathToFileURL(viteEntryPath).href
      );
      viteServer = await createViteServer({
        root: FRONTEND_ROOT_DIR,
        configFile: path.join(FRONTEND_ROOT_DIR, 'vite.config.js'),
        appType: 'spa',
        server: {
          middlewareMode: true,
          allowedHosts: true,
          hmr: { server: httpServer },
        },
      });
      setFrontendMiddleware(viteServer.middlewares);
    } catch (err) {
      console.warn(
        '[Vite Middleware] Không thể gắn Vite HMR, chuyển sang phục vụ bản build frontend/dist:',
        err.message
      );
    }
  }

  // Cầu nối WebSocket tự động chuyển các tab Vite Dev cũ sang bản Production SPA (chấm dứt triệt để lỗi ws://localhost:3005/ failed)
  attachStaleViteHmrUpgradeBridge(httpServer, () => Boolean(viteServer));

  const hasBuiltFrontend =
    !viteServer &&
    env.serveStatic &&
    fs.existsSync(path.join(FRONTEND_DIST_DIR, 'index.html'));
  const lanIp = getLocalLanAddress();

  httpServer.listen(env.port, env.host, () => {
    console.log(
      `[VHB IRIS] Hệ thống Quản lý NCKH & Xuất bản (${env.nodeEnv} · Domain: https://${env.publicDomain}) đang hoạt động tại: http://localhost:${env.port}`
    );
    if (lanIp) {
      console.log(
        `[Network] Truy cập trên Điện thoại / Laptop cùng mạng Wi-Fi/LAN: http://${lanIp}:${env.port}`
      );
    }
    if (viteServer) {
      console.log(
        `[Unified Dev] Đã tích hợp trực tiếp Frontend Vite HMR + Backend API trên cùng cổng ${env.port}.`
      );
    } else if (hasBuiltFrontend) {
      console.log(
        `[Production SPA] Đang phục vụ giao diện đóng gói tốc độ cao (0 WebSocket) trực tiếp từ: ${FRONTEND_DIST_DIR}`
      );
    }
    startMidnightBackupCron();
  });
};

startServer();
