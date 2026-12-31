/**
 * Trình Giám sát Tự phục hồi Máy chủ (Zero-Dependency Self-Healing Process Supervisor)
 * - Tự động theo dõi và hồi sinh tiến trình `backend/src/server.js` trong < 800ms nếu gặp sự cố sập bất ngờ (OOM, Crash, Kill nhầm).
 * - Có cơ chế giãn cách thông minh (Exponential Backoff có trần 5 giây) và tự reset bộ đếm lỗi khi máy chủ chạy ổn định >= 15 giây.
 * - Dừng sạch sẽ khi nhận `SIGINT` / `SIGTERM` hoặc khi cổng đã bị giữ bởi tiến trình khác (mã thoát `78`).
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverEntry = path.resolve(__dirname, '../src/server.js');

const BACKOFF_STEPS_MS = [700, 1500, 3000, 5000];
const HEALTHY_UPTIME_RESET_MS = 15_000;
const EXIT_CODE_PORT_IN_USE = 78;

let child = null;
let stopping = false;
let consecutiveCrashes = 0;
let lastSpawnTime = 0;
let restartTimer = null;

function launchWorker() {
  if (stopping) return;
  lastSpawnTime = Date.now();

  child = spawn(process.execPath, [serverEntry], {
    cwd: path.resolve(__dirname, '../..'),
    stdio: 'inherit',
    env: {
      ...process.env,
      SERVE_DIST: process.env.SERVE_DIST || 'true',
      VHB_SUPERVISED: '1',
    },
  });

  child.on('exit', (code, signal) => {
    child = null;
    if (stopping) {
      process.exit(0);
      return;
    }

    if (code === 0) {
      process.exit(0);
      return;
    }

    if (code === EXIT_CODE_PORT_IN_USE) {
      console.error('[Supervisor] Dừng giám sát vì cổng máy chủ đang được giữ bởi một tiến trình khác.');
      process.exit(EXIT_CODE_PORT_IN_USE);
      return;
    }

    const uptimeMs = Date.now() - lastSpawnTime;
    if (uptimeMs >= HEALTHY_UPTIME_RESET_MS) {
      consecutiveCrashes = 0;
    } else {
      consecutiveCrashes += 1;
    }

    const delayMs =
      BACKOFF_STEPS_MS[Math.min(consecutiveCrashes, BACKOFF_STEPS_MS.length - 1)];
    console.warn(
      `[Supervisor] Tiến trình máy chủ vừa dừng bất ngờ (code=${code ?? 'null'}, signal=${signal ?? 'none'}). Đang tự động hồi sinh sau ${delayMs}ms...`
    );

    restartTimer = setTimeout(() => {
      restartTimer = null;
      launchWorker();
    }, delayMs);
  });
}

function forwardShutdown(sig) {
  if (stopping) return;
  stopping = true;
  if (restartTimer) {
    clearTimeout(restartTimer);
    restartTimer = null;
  }
  if (!child) {
    process.exit(0);
    return;
  }
  try {
    child.kill(sig);
  } catch {
    process.exit(0);
  }
  setTimeout(() => {
    process.exit(0);
  }, 6500).unref?.();
}

process.on('SIGINT', () => forwardShutdown('SIGINT'));
process.on('SIGTERM', () => forwardShutdown('SIGTERM'));

console.log('[Supervisor] Đã kích hoạt Trình giám sát Tự phục hồi Máy chủ NCKH VHB.');
launchWorker();
