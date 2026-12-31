import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const BACKEND_ROOT_DIR = path.resolve(__dirname, '../..');
export const PROJECT_ROOT_DIR = path.resolve(BACKEND_ROOT_DIR, '..');
export const FRONTEND_ROOT_DIR = path.resolve(PROJECT_ROOT_DIR, 'frontend');
export const FRONTEND_DIST_DIR = path.resolve(FRONTEND_ROOT_DIR, 'dist');

// Ưu tiên nạp .env từ thư mục gốc dự án hoặc backend/.env bất kể lệnh node khởi chạy từ đâu
const rootEnvPath = path.resolve(PROJECT_ROOT_DIR, '.env');
const backendEnvPath = path.resolve(BACKEND_ROOT_DIR, '.env');
if (fs.existsSync(backendEnvPath)) {
  dotenv.config({ path: backendEnvPath });
}
if (fs.existsSync(rootEnvPath)) {
  dotenv.config({ path: rootEnvPath });
}

export const env = {
  port: Number(process.env.PORT) || 3005,
  host: process.env.HOST || '0.0.0.0',
  nodeEnv: process.env.NODE_ENV || 'development',
  systemName: process.env.SYSTEM_NAME || 'VHB IRIS',
  publicDomain: process.env.PUBLIC_DOMAIN || 'vhbiris.io.vn',
  publicBaseUrl:
    process.env.PUBLIC_BASE_URL ||
    (process.env.NODE_ENV === 'production'
      ? `https://${process.env.PUBLIC_DOMAIN || 'vhbiris.io.vn'}`
      : String(process.env.CLIENT_URL || 'http://localhost:3005')
          .split(',')[0]
          .trim()),
  mongoUri:
    process.env.MONGODB_URI ||
    process.env.MONGO_URI ||
    'mongodb://127.0.0.1:27017/nckh_vhb',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:3005',
  jwtSecret: process.env.JWT_SECRET || 'vhb_nckh_dev_secret_change_in_production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB) || 25,
  serveStatic: process.env.SERVE_STATIC !== 'false',
  cookieSecure: process.env.COOKIE_SECURE || 'auto',
  backupCronEnabled: process.env.BACKUP_CRON_ENABLED !== 'false',
  backupTimezone: process.env.BACKUP_TIMEZONE || 'Asia/Ho_Chi_Minh',
  backupDir: process.env.BACKUP_DIR || '',
  backupMaxFiles: Math.max(1, Number(process.env.BACKUP_MAX_FILES) || 5),
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: Number(process.env.SMTP_PORT) || 587,
  smtpSecure: process.env.SMTP_SECURE === 'true',
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  smtpFrom:
    process.env.SMTP_FROM ||
    '"VHB IRIS – Phòng QLKH & Xuất bản" <qlkh@vhbiris.io.vn>',
};

if (
  env.nodeEnv === 'production' &&
  env.jwtSecret === 'vhb_nckh_dev_secret_change_in_production'
) {
  console.warn(
    '[Security Warning] Hệ thống đang chạy ở chế độ production với JWT_SECRET mặc định. Vui lòng thiết lập biến môi trường JWT_SECRET riêng biệt trong tệp .env!'
  );
}
