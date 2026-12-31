/**
 * Bộ quy tắc phân loại sự cố mất kết nối Máy chủ / CSDL & chính sách tự động thử lại an toàn.
 * Viết dạng hàm thuần (pure ES module) để dùng chung cho `httpClient`, `connection.store` và bộ kiểm thử tự động.
 */

export const OUTAGE_STATUS = {
  CONNECTED: 'connected',
  SERVER_DOWN: 'server_down',
  DB_UNAVAILABLE: 'db_unavailable',
  BROWSER_OFFLINE: 'browser_offline',
};

export const TRANSIENT_GET_RETRY_DELAYS_MS = [650, 1400];

const READ_SAFE_METHODS = new Set(['get', 'head', 'options']);
const WRITE_METHODS = new Set(['post', 'put', 'patch', 'delete']);

/**
 * Nhận diện loại sự cố hạ tầng từ lỗi Axios / Fetch:
 * - Trả `null` nếu đây là phản hồi nghiệp vụ bình thường từ máy chủ (400, 401, 403, 404, 409, 422, 500 logic...).
 * - Trả `'browser_offline' | 'db_unavailable' | 'server_down' | 'timeout'` nếu lỗi tầng mạng / sập tiến trình / đứt CSDL.
 */
export function classifyOutageError(error, isBrowserOnline = true) {
  if (!error) return null;

  const status = error.response?.status ?? error.status ?? null;
  const dataCode = error.response?.data?.code ?? error.code ?? '';
  const errCode = String(error.code || '');
  const rawMessage = String(error.message || '');

  if (status === 503 && dataCode === 'DB_UNAVAILABLE') {
    return OUTAGE_STATUS.DB_UNAVAILABLE;
  }

  if (status === 502 || status === 503 || status === 504) {
    return OUTAGE_STATUS.SERVER_DOWN;
  }

  const isTimeout =
    errCode === 'ECONNABORTED' ||
    errCode === 'ETIMEDOUT' ||
    /timeout|quá thời gian chờ/i.test(rawMessage);
  if (isTimeout) {
    return 'timeout';
  }

  if (!error.response && !status) {
    if (!isBrowserOnline) {
      return OUTAGE_STATUS.BROWSER_OFFLINE;
    }
    if (
      errCode === 'ERR_NETWORK' ||
      errCode === 'ECONNREFUSED' ||
      errCode === 'ECONNRESET' ||
      /Network Error|Failed to fetch|ERR_CONNECTION_REFUSED|ERR_CONNECTION_RESET|Load failed/i.test(
        rawMessage
      )
    ) {
      return OUTAGE_STATUS.SERVER_DOWN;
    }
  }

  return null;
}

/**
 * Chỉ tự động thử lại ngầm cho các truy vấn ĐỌC (`GET`, `HEAD`, `OPTIONS`) để tránh tạo trùng hồ sơ
 * hoặc ghi đúp giao dịch giải ngân khi máy chủ chập chờn 1-2 giây lúc tự khởi động lại.
 */
export function shouldAutoRetryRequest(
  config,
  error,
  isBrowserOnline = true,
  maxRetries = TRANSIENT_GET_RETRY_DELAYS_MS.length
) {
  if (!config) return false;
  const method = String(config.method || 'get').toLowerCase();
  if (!READ_SAFE_METHODS.has(method)) return false;

  const url = String(config.url || '');
  if (url.includes('/health')) return false;

  const currentRetry = Number(config.__vhbRetryCount || 0);
  if (currentRetry >= maxRetries) return false;

  if (!isBrowserOnline) return false;

  const outage = classifyOutageError(error, isBrowserOnline);
  return (
    outage === OUTAGE_STATUS.SERVER_DOWN ||
    outage === OUTAGE_STATUS.DB_UNAVAILABLE ||
    outage === 'timeout'
  );
}

/**
 * Tạo thông điệp tiếng Việt rõ ràng, trấn an người dùng rằng dữ liệu đang nhập trên biểu mẫu vẫn an toàn.
 */
export function buildResilientErrorMessage({ error, outageType, method = 'get' }) {
  const normalizedMethod = String(method || 'get').toLowerCase();
  const isWrite = WRITE_METHODS.has(normalizedMethod);
  const serverMessage = error?.response?.data?.message || '';

  if (outageType === OUTAGE_STATUS.BROWSER_OFFLINE) {
    return isWrite
      ? 'Thiết bị đang mất kết nối mạng (Wi-Fi/LAN). Mọi thông tin bạn vừa nhập vẫn được giữ nguyên trên màn hình — vui lòng kiểm tra mạng rồi bấm Lưu lại.'
      : 'Thiết bị đang mất kết nối mạng. Hệ thống sẽ tự động tải lại dữ liệu ngay khi có mạng trở lại.';
  }

  if (outageType === OUTAGE_STATUS.DB_UNAVAILABLE) {
    return (
      serverMessage ||
      (isWrite
        ? 'Cơ sở dữ liệu đang tạm gián đoạn kết nối và hệ thống đang tự khôi phục. Mọi thông tin bạn vừa nhập vẫn được giữ nguyên — vui lòng chờ vài giây rồi bấm Lưu lại.'
        : 'Cơ sở dữ liệu đang tạm khôi phục kết nối. Hệ thống sẽ tự động đồng bộ lại sau vài giây.')
    );
  }

  if (outageType === OUTAGE_STATUS.SERVER_DOWN) {
    return isWrite
      ? 'Máy chủ hiện đang mất kết nối tạm thời hoặc đang tự khởi động lại. Mọi dữ liệu bạn vừa nhập vẫn được giữ nguyên trên màn hình — vui lòng chờ thanh trạng thái báo kết nối lại rồi bấm Lưu.'
      : 'Máy chủ đang tạm mất kết nối hoặc đang tự khởi động lại. Hệ thống đang tự động kết nối lại ở nền.';
  }

  if (outageType === 'timeout') {
    return isWrite
      ? 'Máy chủ phản hồi quá thời gian chờ nên thao tác chưa được xác nhận. Dữ liệu trên biểu mẫu vẫn được giữ nguyên — vui lòng kiểm tra kết nối rồi thử lại.'
      : 'Yêu cầu tải dữ liệu quá thời gian chờ. Vui lòng kiểm tra kết nối hoặc bấm thử lại.';
  }

  return serverMessage;
}
