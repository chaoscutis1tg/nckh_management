import mongoose from 'mongoose';
import { env } from './env.js';

const READY_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

let listenersRegistered = false;

export const connectDB = async () => {
  if (!listenersRegistered) {
    listenersRegistered = true;
    mongoose.connection.on('disconnected', () => {
      console.warn('[MongoDB] Mất kết nối tạm thời, Mongoose sẽ tự động kết nối lại...');
    });
    mongoose.connection.on('reconnected', () => {
      console.log('[MongoDB] Đã khôi phục kết nối cơ sở dữ liệu.');
    });
    mongoose.connection.on('error', (err) => {
      console.error('[MongoDB] Lỗi kết nối:', err.message);
    });
  }

  try {
    await mongoose.connect(env.mongoUri, {
      maxPoolSize: 20,
      minPoolSize: 2,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
      heartbeatFrequencyMS: 10000,
      autoIndex: true,
    });
    console.log(`[MongoDB] Đã kết nối thành công: ${mongoose.connection.name}`);
  } catch (error) {
    console.warn(
      `[MongoDB] Chưa kết nối được tới ${env.mongoUri} (${error.message}). Server vẫn khởi động để phát triển API.`
    );
  }
};

export const getDbStatus = () => ({
  state: READY_STATES[mongoose.connection.readyState] || 'unknown',
  database: mongoose.connection.name || 'nckh_vhb',
});
