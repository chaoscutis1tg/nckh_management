import { ApiError } from '../utils/apiResponse.js';

/**
 * Middleware validate dữ liệu đầu vào bằng Zod Schema.
 * Trả lỗi chi tiết theo từng trường để Frontend đánh dấu đúng ô lỗi (UC05, UC06).
 */
export const validate = (schemas = {}) => (req, _res, next) => {
  const fieldErrors = {};

  for (const key of ['params', 'query', 'body']) {
    if (!schemas[key]) continue;
    const result = schemas[key].safeParse(req[key]);
    if (!result.success) {
      for (const issue of result.error.issues) {
        const pathKey = issue.path.join('.') || key;
        if (!fieldErrors[pathKey]) {
          fieldErrors[pathKey] = issue.message;
        }
      }
    } else {
      req[key] = result.data;
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return next(
      new ApiError(422, 'Dữ liệu nhập chưa hợp lệ. Vui lòng kiểm tra các trường được đánh dấu.', fieldErrors)
    );
  }

  return next();
};
