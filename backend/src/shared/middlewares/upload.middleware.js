import path from 'node:path';
import fs from 'node:fs';
import multer from 'multer';
import { BACKEND_ROOT_DIR, env } from '../../config/env.js';
import { ApiError } from '../utils/apiResponse.js';

export const UPLOAD_ROOT_DIR = path.resolve(BACKEND_ROOT_DIR, 'uploads');
if (!fs.existsSync(UPLOAD_ROOT_DIR)) {
  fs.mkdirSync(UPLOAD_ROOT_DIR, { recursive: true });
}

/**
 * Tự động phân vùng thư mục lưu trữ theo Năm/Tháng (uploads/YYYY/MM) để quản lý lâu dài 5–10+ năm
 * mà không làm nghẽn một thư mục phẳng khi số lượng tệp lên tới hàng chục nghìn.
 */
export function resolveCurrentUploadSubdir(now = new Date()) {
  const year = String(now.getFullYear());
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const relativeSubdir = `${year}/${month}`;
  const fullDir = path.join(UPLOAD_ROOT_DIR, year, month);
  if (!fs.existsSync(fullDir)) {
    fs.mkdirSync(fullDir, { recursive: true });
  }
  return { relativeSubdir, fullDir };
}

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.docx',
  '.xlsx',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.mp4',
  '.webm',
  '.mp3',
]);

const storage = multer.diskStorage({
  destination: (req, _file, cb) => {
    const { relativeSubdir, fullDir } = resolveCurrentUploadSubdir();
    req._uploadRelativeSubdir = relativeSubdir;
    cb(null, fullDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const baseName = `${uniqueSuffix}${ext}`;
    file._relativeStoredPath = req._uploadRelativeSubdir
      ? `${req._uploadRelativeSubdir}/${baseName}`
      : baseName;
    cb(null, baseName);
  },
});

const fileFilter = (_req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return cb(
      new ApiError(
        400,
        'Định dạng tệp không hợp lệ. Chỉ chấp nhận PDF, DOCX, XLSX, JPG, PNG, WEBP, MP4, WEBM, MP3.'
      )
    );
  }
  return cb(null, true);
};

export const uploadEvidence = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: env.maxUploadMb * 1024 * 1024,
  },
});
