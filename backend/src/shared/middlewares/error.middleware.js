import { env } from '../../config/env.js';

export const notFoundHandler = (req, res, _next) => {
  res.status(404).json({
    success: false,
    message: `Không tìm thấy đường dẫn API: ${req.method} ${req.originalUrl}`,
  });
};

export const errorHandler = (err, _req, res, _next) => {
  // Xử lý trùng khóa duy nhất MongoDB (Mã hồ sơ hoặc DOI bị trùng - UC05/UC06)
  if (err.code === 11000) {
    const dupField = Object.keys(err.keyValue || {})[0] || 'code';
    return res.status(409).json({
      success: false,
      message: `Giá trị trường "${dupField}" đã tồn tại trong hệ thống. Vui lòng kiểm tra lại.`,
      errors: { [dupField]: 'Giá trị này đã tồn tại, không được phép trùng.' },
    });
  }

  const statusCode = err.statusCode || (err.name === 'MulterError' ? 400 : 500);
  const message =
    err.code === 'LIMIT_FILE_SIZE'
      ? `Tệp tải lên vượt quá dung lượng tối đa ${env.maxUploadMb} MB.`
      : err.message || 'Lỗi máy chủ nội bộ';

  const response = {
    success: false,
    message,
  };

  if (err.errors) response.errors = err.errors;
  if (env.nodeEnv === 'development' && statusCode === 500) {
    response.stack = err.stack;
  }

  return res.status(statusCode).json(response);
};
