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
  serverSelectionTimeoutMS: 5000,
  socketTimeoutMS: 45000,
  heartbeatFrequencyMS: 10000,
  autoIndex: true,
};

let listenersRegistered = false;
let reconnectInFlight = false;
let lastReconnectAttemptAt = 0;

export const connectDB = async () => {
  if (!listenersRegistered) {
    listenersRegistered = true;
    mongoose.connection.on('disconnected', () => {
      console.warn('[MongoDB] Mất kết nối tạm thời, hệ thống sẽ tự động khôi phục kết nối...');
    });
    mongoose.connection.on('reconnected', () => {
      console.log('[MongoDB] Đã khôi phục kết nối cơ sở dữ liệu thành công.');
    });
    mongoose.connection.on('error', (err) => {
      console.error('[MongoDB] Lỗi kết nối:', err.message);
    });
  }

  try {
    reconnectInFlight = true;
    lastReconnectAttemptAt = Date.now();
    await mongoose.connect(env.mongoUri, MONGO_CONNECT_OPTIONS);
    console.log(`[MongoDB] Đã kết nối thành công: ${mongoose.connection.name}`);
    return true;
  } catch (error) {
    console.warn(
      `[MongoDB] Chưa kết nối được tới ${env.mongoUri} (${error.message}). Server vẫn duy trì hoạt động và tự thử kết nối lại ở nền.`
    );
    return false;
  } finally {
    reconnectInFlight = false;
  }
};

export const isDbConnected = () => mongoose.connection.readyState === 1;

/**
 * Kích hoạt thử kết nối lại MongoDB ở nền (có khóa chống bão kết nối mỗi 4 giây)
 * khi phát hiện trạng thái hoàn toàn `disconnected` (readyState === 0).
 */
export const ensureDbReconnecting = () => {
  if (env.nodeEnv === 'test') return;
  if (mongoose.connection.readyState !== 0) return;
  if (reconnectInFlight) return;
  const now = Date.now();
  if (now - lastReconnectAttemptAt < 4000) return;

  reconnectInFlight = true;
  lastReconnectAttemptAt = now;
  mongoose
    .connect(env.mongoUri, MONGO_CONNECT_OPTIONS)
    .then(() => {
      console.log(`[MongoDB] Đã tự động kết nối lại thành công: ${mongoose.connection.name}`);
    })
    .catch((err) => {
      console.warn(`[MongoDB] Thử kết nối lại ở nền chưa thành công: ${err.message}`);
    })
    .finally(() => {
      reconnectInFlight = false;
    });
};

export const getDbStatus = () => ({
  state: READY_STATES[mongoose.connection.readyState] || 'unknown',
  readyState: mongoose.connection.readyState,
  database: mongoose.connection.name || 'nckh_vhb',
});
