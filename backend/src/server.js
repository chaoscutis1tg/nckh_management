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
import {
  startMidnightBackupCron,
  stopMidnightBackupCron,
} from './modules/system/backup.cron.js';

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

const gracefulShutdown = async (signal) => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`\n[Server] Nhận tín hiệu ${signal}, đang đóng kết nối an toàn...`);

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
    await mongoose.connection.close(false);
    console.log('[MongoDB] Đã đóng kết nối cơ sở dữ liệu an toàn.');
  }

  process.exit(0);
};

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => {
  console.error('[Process] Unhandled Promise Rejection:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[Process] Uncaught Exception:', err);
});

const startServer = async () => {
  await connectDB();

  if (mongoose.connection.readyState === 1) {
    try {
      await ensureInitialSeedData();
      await ensureInitialDisbursementsSeeded();
    } catch (err) {
      console.error('[Seed] Lỗi khởi tạo dữ liệu ban đầu:', err.message);
    }
  }

  httpServer = http.createServer(app);

  // Khi chạy Backend ở chế độ Development, tự động khởi chạy kèm Giao diện Frontend (Vite HMR) chung cổng 3005
  const viteEntryPath = path.resolve(
    FRONTEND_ROOT_DIR,
    'node_modules',
    'vite',
    'dist',
    'node',
    'index.js'
  );
  if (env.serveStatic && env.nodeEnv !== 'production' && env.nodeEnv !== 'test') {
    if (fs.existsSync(viteEntryPath)) {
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
  }

  const hasBuiltFrontend =
    !viteServer &&
    env.serveStatic &&
    fs.existsSync(path.join(FRONTEND_DIST_DIR, 'index.html'));
  const lanIp = getLocalLanAddress();

  httpServer.listen(env.port, env.host, () => {
    console.log(
      `[Server] Hệ thống NCKH VHB (Backend + Frontend · ${env.nodeEnv}) đang hoạt động tại: http://localhost:${env.port}`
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
        `[Production SPA] Đang phục vụ giao diện đóng gói trực tiếp từ: ${FRONTEND_DIST_DIR}`
      );
    }
    startMidnightBackupCron();
  });
};

startServer();
