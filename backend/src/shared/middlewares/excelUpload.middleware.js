import multer from 'multer';
import { ApiError } from '../utils/apiResponse.js';

/**
 * Middleware đọc tệp Excel vào RAM để kiểm tra xem trước từng dòng (UC09).
 */
export const uploadExcelMemory = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // Tối đa 10 MB cho tệp bảng tính nhập liệu
  },
  fileFilter: (_req, file, cb) => {
    const lower = file.originalname.toLowerCase();
    if (!lower.endsWith('.xlsx')) {
      return cb(new ApiError(400, 'Chỉ chấp nhận tệp bảng tính định dạng .xlsx'));
    }
    return cb(null, true);
  },
});
