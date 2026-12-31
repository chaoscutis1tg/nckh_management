import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import mongoose from 'mongoose';
import { env, PROJECT_ROOT_DIR } from '../../config/env.js';
import { recordAudit } from './auditLog.service.js';
import { buildFullDatabaseBackupPayload, scanUploadDirectory } from './storage.service.js';

export const BACKUP_ROOT_DIR = env.backupDir
  ? path.resolve(env.backupDir)
  : path.resolve(PROJECT_ROOT_DIR, 'backups');

if (!fs.existsSync(BACKUP_ROOT_DIR)) {
  fs.mkdirSync(BACKUP_ROOT_DIR, { recursive: true });
}

const CHECK_CHUNK_MAX_MS = 15 * 60 * 1000;

const cronState = {
  enabled: env.backupCronEnabled,
  schedule: '0 0 * * *',
  timeZone: env.backupTimezone || 'Asia/Ho_Chi_Minh',
  maxFiles: env.backupMaxFiles || 5,
  timer: null,
  isRunning: false,
  lastExecutedDateKey: '',
  lastRunAt: null,
  lastBackupFile: '',
  lastBackupSizeBytes: 0,
  lastStatus: 'idle',
  lastError: null,
  nextRunAt: null,
};

/**
 * Đọc ngày giờ chính xác theo múi giờ Việt Nam (Asia/Ho_Chi_Minh - GMT+7) và tính số mili-giây còn lại tới đúng 00:00:00 (12h đêm).
 */
export function getMidnightScheduleInfo(now = new Date(), timeZone = 'Asia/Ho_Chi_Minh') {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });

  const partsMap = {};
  for (const p of formatter.formatToParts(now)) {
    if (p.type !== 'literal') partsMap[p.type] = p.value;
  }

  const year = Number(partsMap.year);
  const month = Number(partsMap.month);
  const day = Number(partsMap.day);
  const hour = Number(partsMap.hour) % 24;
  const minute = Number(partsMap.minute);
  const second = Number(partsMap.second);

  const dateKey = `${partsMap.year}-${partsMap.month}-${partsMap.day}`;
  const secondsElapsedToday = hour * 3600 + minute * 60 + second;
  const msElapsedToday = secondsElapsedToday * 1000 + now.getMilliseconds();
  const msUntilMidnight = Math.max(250, 86400 * 1000 - msElapsedToday);
  const nextMidnightDate = new Date(now.getTime() + msUntilMidnight);

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    dateKey,
    msUntilMidnight,
    nextMidnightIso: nextMidnightDate.toISOString(),
  };
}

/**
 * Xoay vòng nghiêm ngặt theo số lượng: Chỉ giữ đúng `maxFiles` (mặc định 5) bản sao lưu gần nhất trong `dirPath`,
 * tự động xóa các bản cũ thứ 6 trở đi để tiết kiệm ổ cứng lâu dài.
 */
export function pruneExcessBackupFiles(maxFiles = 5, dirPath = BACKUP_ROOT_DIR) {
  if (!fs.existsSync(dirPath)) return 0;
  const safeMax = Math.max(1, Number(maxFiles) || 5);

  const entries = fs
    .readdirSync(dirPath, { withFileTypes: true })
    .filter(
      (e) =>
        e.isFile() &&
        e.name.startsWith('vhb_nckh_backup_') &&
        /\.(json\.gz|gz|json)$/i.test(e.name)
    )
    .map((e) => {
      const fullPath = path.join(dirPath, e.name);
      const stat = fs.statSync(fullPath);
      return {
        name: e.name,
        fullPath,
        mtimeMs: stat.mtimeMs,
      };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs || b.name.localeCompare(a.name));

  const excess = entries.slice(safeMax);
  let removed = 0;
  for (const oldFile of excess) {
    try {
      fs.unlinkSync(oldFile.fullPath);
      removed += 1;
    } catch {
      // ignore
    }
  }
  return removed;
}

/**
 * Thực thi tạo bản sao lưu nén Gzip (.json.gz) toàn bộ 15 Collections MongoDB + Danh mục tệp vật lý vào thư mục backups/.
 */
export async function executeDatabaseBackupToDisk({
  trigger = 'cron_midnight',
  actor = null,
} = {}) {
  if (cronState.isRunning) {
    return {
      skipped: true,
      reason: 'Tiến trình sao lưu đang chạy.',
    };
  }

  if (mongoose.connection.readyState !== 1) {
    cronState.lastStatus = 'skipped_db_offline';
    return {
      skipped: true,
      reason: 'MongoDB chưa sẵn sàng kết nối.',
    };
  }

  cronState.isRunning = true;
  try {
    if (!fs.existsSync(BACKUP_ROOT_DIR)) {
      fs.mkdirSync(BACKUP_ROOT_DIR, { recursive: true });
    }

    const now = new Date();
    const info = getMidnightScheduleInfo(now, cronState.timeZone);
    const pad = (n) => String(n).padStart(2, '0');
    const stamp = `${info.year}${pad(info.month)}${pad(info.day)}_${pad(info.hour)}${pad(info.minute)}${pad(info.second)}`;
    const fileName = `vhb_nckh_backup_${stamp}.json.gz`;
    const tempPath = path.join(BACKUP_ROOT_DIR, `${fileName}.tmp`);
    const finalPath = path.join(BACKUP_ROOT_DIR, fileName);

    const payload = await buildFullDatabaseBackupPayload();
    const physicalManifest = scanUploadDirectory().map((f) => ({
      relPath: f.relPath,
      sizeBytes: f.sizeBytes,
      mtime: f.mtime,
    }));

    const fullArchiveObject = {
      ...payload,
      backupMeta: {
        ...payload.backupMeta,
        trigger,
        timeZone: cronState.timeZone,
        physicalUploadsCount: physicalManifest.length,
      },
      physicalUploadsManifest: physicalManifest,
    };

    const compressedBuffer = zlib.gzipSync(Buffer.from(JSON.stringify(fullArchiveObject), 'utf8'), {
      level: 6,
    });

    fs.writeFileSync(tempPath, compressedBuffer);
    fs.renameSync(tempPath, finalPath);

    // Xoay vòng nghiêm ngặt: Chỉ giữ đúng 5 bản sao lưu gần nhất (cronState.maxFiles = 5)
    const prunedCount = pruneExcessBackupFiles(cronState.maxFiles);

    cronState.lastRunAt = now.toISOString();
    cronState.lastBackupFile = fileName;
    cronState.lastBackupSizeBytes = compressedBuffer.length;
    cronState.lastStatus = 'success';
    cronState.lastError = null;
    if (trigger === 'cron_midnight') {
      cronState.lastExecutedDateKey = info.dateKey;
    }

    await recordAudit(null, {
      action: trigger === 'cron_midnight' ? 'AUTO_BACKUP' : 'EXPORT_BACKUP',
      module: 'M01',
      targetCode: fileName,
      summary:
        trigger === 'cron_midnight'
          ? `Cronjob 00:00 tự động sao lưu CSDL thành công: ${fileName} (giữ tối đa ${cronState.maxFiles} bản gần nhất)`
          : `Sao lưu CSDL trực tiếp vào kho máy chủ: ${fileName} (giữ tối đa ${cronState.maxFiles} bản gần nhất)`,
      changes: {
        fileName,
        sizeBytes: compressedBuffer.length,
        trigger,
        maxFilesKept: cronState.maxFiles,
        prunedOldBackups: prunedCount,
      },
      actorOverride:
        actor || {
          username: 'cron_backup',
          fullName: 'Hệ thống Sao lưu Tự động (00:00)',
        },
    });

    return {
      skipped: false,
      fileName,
      sizeBytes: compressedBuffer.length,
      createdAt: cronState.lastRunAt,
      prunedCount,
    };
  } catch (err) {
    cronState.lastStatus = 'failed';
    cronState.lastError = err.message;
    console.error('[BackupCron] Lỗi sao lưu CSDL:', err.message);
    throw err;
  } finally {
    cronState.isRunning = false;
  }
}

export function listSavedBackupFiles() {
  if (!fs.existsSync(BACKUP_ROOT_DIR)) return [];
  const list = [];
  for (const entry of fs.readdirSync(BACKUP_ROOT_DIR, { withFileTypes: true })) {
    if (!entry.isFile() || !/\.(json\.gz|gz|json)$/i.test(entry.name)) continue;
    const fullPath = path.join(BACKUP_ROOT_DIR, entry.name);
    const stat = fs.statSync(fullPath);
    list.push({
      fileName: entry.name,
      sizeBytes: stat.size,
      createdAt: stat.mtime.toISOString(),
    });
  }
  return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function scheduleNextTick() {
  if (!cronState.enabled) return;
  if (cronState.timer) {
    clearTimeout(cronState.timer);
    cronState.timer = null;
  }

  const now = new Date();
  const info = getMidnightScheduleInfo(now, cronState.timeZone);
  cronState.nextRunAt = info.nextMidnightIso;

  if (
    info.hour === 0 &&
    info.minute < 5 &&
    cronState.lastExecutedDateKey !== info.dateKey
  ) {
    cronState.lastExecutedDateKey = info.dateKey;
    executeDatabaseBackupToDisk({ trigger: 'cron_midnight' })
      .then((res) => {
        if (!res.skipped) {
          console.log(`[BackupCron 00:00] Đã sao lưu tự động thành công: ${res.fileName}`);
        }
      })
      .catch(() => {})
      .finally(() => {
        const refreshed = getMidnightScheduleInfo(new Date(), cronState.timeZone);
        cronState.nextRunAt = refreshed.nextMidnightIso;
        cronState.timer = setTimeout(
          scheduleNextTick,
          Math.min(refreshed.msUntilMidnight, CHECK_CHUNK_MAX_MS)
        );
        cronState.timer.unref?.();
      });
    return;
  }

  const waitMs = Math.min(info.msUntilMidnight, CHECK_CHUNK_MAX_MS);
  cronState.timer = setTimeout(scheduleNextTick, waitMs);
  cronState.timer.unref?.();
}

export function startMidnightBackupCron() {
  if (!cronState.enabled) {
    console.log('[BackupCron] Đang tắt theo cấu hình BACKUP_CRON_ENABLED=false.');
    return;
  }

  // Đảm bảo ngay khi khởi động cũng chỉ giữ tối đa 5 bản sao lưu gần nhất
  pruneExcessBackupFiles(cronState.maxFiles);

  const existing = listSavedBackupFiles();
  if (existing.length > 0 && !cronState.lastBackupFile) {
    cronState.lastBackupFile = existing[0].fileName;
    cronState.lastBackupSizeBytes = existing[0].sizeBytes;
    cronState.lastRunAt = existing[0].createdAt;
  }

  scheduleNextTick();
  console.log(
    `[BackupCron] Đã kích hoạt lịch tự động sao lưu CSDL hằng đêm lúc 00:00 (${cronState.timeZone}, giữ ${cronState.maxFiles} bản gần nhất) · Lần chạy tới: ${cronState.nextRunAt}`
  );
}

export function stopMidnightBackupCron() {
  if (cronState.timer) {
    clearTimeout(cronState.timer);
    cronState.timer = null;
  }
}

/**
 * Cho phép Quản trị viên cập nhật nóng cấu hình Sao lưu tự động 00:00 & số bản lưu xoay vòng ngay trên Giao diện mà không cần khởi động lại Server.
 */
export function applyBackupCronRuntimeConfig({ enabled, maxFiles } = {}) {
  if (typeof maxFiles === 'number' && maxFiles >= 1) {
    cronState.maxFiles = Math.min(30, Math.max(1, Math.round(maxFiles)));
    pruneExcessBackupFiles(cronState.maxFiles);
  }
  if (typeof enabled === 'boolean') {
    const wasEnabled = cronState.enabled;
    cronState.enabled = enabled;
    if (!enabled) {
      stopMidnightBackupCron();
      cronState.nextRunAt = null;
    } else if (!wasEnabled || !cronState.timer) {
      scheduleNextTick();
    }
  }
  return getBackupCronStatus();
}

export function getBackupCronStatus() {
  const info = getMidnightScheduleInfo(new Date(), cronState.timeZone);
  return {
    enabled: cronState.enabled,
    schedule: cronState.schedule,
    scheduleLabel: '00:00 hằng đêm (12h tối – Giờ Việt Nam GMT+7)',
    timeZone: cronState.timeZone,
    maxFiles: cronState.maxFiles,
    isRunning: cronState.isRunning,
    nextRunAt: info.nextMidnightIso,
    lastRunAt: cronState.lastRunAt,
    lastBackupFile: cronState.lastBackupFile,
    lastBackupSizeBytes: cronState.lastBackupSizeBytes,
    lastStatus: cronState.lastStatus,
    lastError: cronState.lastError,
  };
}
