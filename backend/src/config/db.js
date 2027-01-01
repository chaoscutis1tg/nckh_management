import fs from 'node:fs';
import mongoose from 'mongoose';
import { env } from './env.js';

const READY_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

const MONGO_CONNECT_OPTIONS = {
  maxPoolSize: 20,
  minPoolSize: 2,
  serverSelectionTimeoutMS: 3500,
  socketTimeoutMS: 45000,
  heartbeatFrequencyMS: 10000,
  autoIndex: true,
};

let listenersRegistered = false;
let reconnectInFlight = false;
let lastReconnectAttemptAt = 0;
let lastConnectError = '';
let watchdogTimer = null;
let activeMongoUri = env.mongoUri;

function isRunningInsideDocker() {
  return (
    process.env.IS_DOCKER_CONTAINER === 'true' ||
    fs.existsSync('/.dockerenv')
  );
}

function maskMongoTarget(uri = '') {
  try {
    return String(uri || '').replace(/\/\/([^@/]+)@/, '//***:***@');
  } catch {
    return 'mongodb://<configured>';
  }
}

/**
 * Khi chạy bên trong Docker Container, nếu tệp `.env` vô tình ghi `127.0.0.1` / `localhost`
 * (hoặc container Mongo đặt tên là `mongodb`, `mongo`, `vhb-iris-mongodb`, hoặc mở cổng ra máy chủ `host.docker.internal` / `172.17.0.1`),
 * tự động sinh danh sách URI ứng viên nội bộ Docker để tự dò kết nối thành công mà không bị kẹt ở `127.0.0.1` của chính container App.
 */
export function buildDockerMongoCandidateUris(primaryUri = env.mongoUri, inDocker = isRunningInsideDocker()) {
  const cleanPrimary = String(primaryUri || 'mongodb://127.0.0.1:27017/nckh_vhb').trim();
  if (!inDocker || cleanPrimary.startsWith('mongodb+srv://')) {
    return [cleanPrimary];
  }

  const m = cleanPrimary.match(/^(mongodb:\/\/(?:[^@/]+@)?)([^:/?]+)(:\d+)?(\/.*)?$/i);
  if (!m) {
    return [cleanPrimary];
  }

  const [, prefix, currentHost, portPart = ':27017', pathAndQuery = '/nckh_vhb'] = m;
  const localOrDockerHosts = new Set([
    '127.0.0.1',
    'localhost',
    'mongodb',
    'vhb-iris-mongodb',
    'nckh-vhb-mongodb',
    'mongo',
    'host.docker.internal',
    '172.17.0.1',
  ]);

  const candidates = [];
  const pushUnique = (host) => {
    const uri = `${prefix}${host}${portPart}${pathAndQuery}`;
    if (!candidates.includes(uri)) {
      candidates.push(uri);
    }
  };

  // Bên trong container App, 127.0.0.1/localhost không chạy mongod -> ưu tiên thử các service/bridge Docker trước
  if (currentHost !== '127.0.0.1' && currentHost !== 'localhost') {
    pushUnique(currentHost);
  }

  if (localOrDockerHosts.has(currentHost.toLowerCase())) {
    for (const fallbackHost of [
      'mongodb',
      'vhb-iris-mongodb',
      'mongo',
      'nckh-vhb-mongodb',
      'host.docker.internal',
      '172.17.0.1',
    ]) {
      pushUnique(fallbackHost);
    }
  }

  pushUnique(currentHost);
  return candidates;
}

async function tryConnectAcrossCandidates() {
  const candidates =
    env.nodeEnv === 'test'
      ? [env.mongoUri]
      : buildDockerMongoCandidateUris(activeMongoUri || env.mongoUri);

  let lastErr = null;
  for (const candidateUri of candidates) {
    try {
      await mongoose.connect(candidateUri, MONGO_CONNECT_OPTIONS);
      activeMongoUri = candidateUri;
      lastConnectError = '';
      console.log(
        `[MongoDB] Đã kết nối thành công: ${mongoose.connection.name} (${maskMongoTarget(candidateUri)})`
      );
      return true;
    } catch (err) {
      lastErr = err;
    }
  }

  lastConnectError = lastErr?.message || 'Không thể kết nối MongoDB';
  console.warn(
    `[MongoDB] Chưa kết nối được tới [${candidates.map(maskMongoTarget).join(', ')}] (${lastConnectError}). Server sẽ tự thử lại mỗi 4 giây.`
  );
  return false;
}

function startDbReconnectWatchdog() {
  if (env.nodeEnv === 'test' || watchdogTimer) return;
  watchdogTimer = setInterval(() => {
    if (mongoose.connection.readyState === 0 && !reconnectInFlight) {
      ensureDbReconnecting();
    }
  }, 4000);
  watchdogTimer.unref?.();
}

export const connectDB = async () => {
  if (!listenersRegistered) {
    listenersRegistered = true;
    mongoose.connection.on('connected', () => {
      lastConnectError = '';
    });
    mongoose.connection.on('disconnected', () => {
      console.warn('[MongoDB] Mất kết nối tạm thời, hệ thống sẽ tự động khôi phục kết nối...');
    });
    mongoose.connection.on('reconnected', () => {
      lastConnectError = '';
      console.log('[MongoDB] Đã khôi phục kết nối cơ sở dữ liệu thành công.');
    });
    mongoose.connection.on('error', (err) => {
      lastConnectError = err?.message || 'Lỗi kết nối MongoDB';
      console.error('[MongoDB] Lỗi kết nối:', err.message);
    });
  }

  startDbReconnectWatchdog();

  try {
    reconnectInFlight = true;
    lastReconnectAttemptAt = Date.now();
    return await tryConnectAcrossCandidates();
  } finally {
    reconnectInFlight = false;
  }
};

export const isDbConnected = () => mongoose.connection.readyState === 1;

/**
 * Kích hoạt thử kết nối lại MongoDB ở nền (có khóa chống bão kết nối mỗi 3.5 giây)
 * khi phát hiện trạng thái hoàn toàn `disconnected` (readyState === 0).
 */
export const ensureDbReconnecting = () => {
  if (env.nodeEnv === 'test') return;
  if (mongoose.connection.readyState !== 0) return;
  if (reconnectInFlight) return;
  const now = Date.now();
  if (now - lastReconnectAttemptAt < 3500) return;

  reconnectInFlight = true;
  lastReconnectAttemptAt = now;
  tryConnectAcrossCandidates().finally(() => {
    reconnectInFlight = false;
  });
};

export const getDbStatus = () => ({
  state: READY_STATES[mongoose.connection.readyState] || 'unknown',
  readyState: mongoose.connection.readyState,
  database: mongoose.connection.name || 'nckh_vhb',
  target: maskMongoTarget(activeMongoUri),
  ...(mongoose.connection.readyState !== 1 && lastConnectError
    ? { lastError: lastConnectError }
    : {}),
});
