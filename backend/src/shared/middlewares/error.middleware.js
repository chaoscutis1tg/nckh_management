import { env } from '../../config/env.js';

const FIELD_VI_LABELS = {
  code: 'Mã hồ sơ',
  requestCode: 'Mã phiếu giải ngân',
  username: 'Tên đăng nhập',
  doi: 'Chỉ số DOI',
  email: 'Địa chỉ Email',
  documentNumber: 'Số hiệu văn bản',
};

export const notFoundHandler = (req, res, _next) => {
  res.status(404).json({
    success: false,
    message: `Không tìm thấy đường dẫn API: ${req.method} ${req.originalUrl}`,
  });
};

export const errorHandler = (err, _req, res, _next) => {
  // 1. Trùng khóa duy nhất MongoDB (Mã hồ sơ, Tên đăng nhập hoặc DOI bị trùng - UC05/UC06)
  if (err?.code === 11000) {
    const dupField = Object.keys(err.keyValue || {})[0] || 'code';
    const label = FIELD_VI_LABELS[dupField] || dupField;
    const dupVal = err.keyValue?.[dupField] ? ` ("${err.keyValue[dupField]}")` : '';
    return res.status(409).json({
      success: false,
      message: `${label}${dupVal} đã tồn tại trong hệ thống. Vui lòng nhập giá trị khác.`,
      errors: { [dupField]: `${label} đã tồn tại, không được phép trùng.` },
    });
  }

  // 2. Định danh ObjectId hoặc kiểu dữ liệu trên URL/Query không hợp lệ (Mongoose CastError -> 400 thay vì 500)
  if (err?.name === 'CastError') {
    return res.status(400).json({
      success: false,
      message: `Giá trị định danh "${err.path || 'id'}" không hợp lệ.`,
      errors: { [err.path || 'id']: 'Định dạng mã định danh không hợp lệ.' },
    });
  }

  // 3. Lỗi ràng buộc Mongoose Schema ValidationError -> 422 kèm danh sách lỗi theo trường
  if (err?.name === 'ValidationError' && err.errors) {
    const fieldErrors = {};
    for (const [k, v] of Object.entries(err.errors)) {
      fieldErrors[k] = v?.message || 'Giá trị không hợp lệ';
    }
    return res.status(422).json({
      success: false,
      message: 'Dữ liệu lưu trữ chưa đáp ứng quy tắc toàn vẹn. Vui lòng kiểm tra lại.',
      errors: fieldErrors,
    });
  }

  // 4. Lỗi xung đột phiên bản tài liệu đồng thời của Mongoose (VersionError -> 409)
  if (err?.name === 'VersionError') {
    return res.status(409).json({
      success: false,
      message: 'Hồ sơ vừa được người dùng khác cập nhật cùng lúc. Vui lòng tải lại trang trước khi lưu.',
    });
  }

  // 5. Payload JSON gửi lên bị hỏng cú pháp hoặc vượt quá giới hạn body (express.json)
  if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && 'body' in err)) {
    return res.status(400).json({
      success: false,
      message: 'Dữ liệu JSON gửi lên máy chủ không đúng cú pháp.',
    });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({
      success: false,
      message: 'Dữ liệu gửi lên vượt quá kích thước cho phép của máy chủ.',
    });
  }

  // 6. Các mã lỗi tải tệp vật lý Multer
  if (err?.name === 'MulterError') {
    let multerMsg = 'Tệp đính kèm tải lên không hợp lệ.';
    if (err.code === 'LIMIT_FILE_SIZE') {
      multerMsg = `Tệp tải lên vượt quá dung lượng tối đa cho phép (${env.maxUploadMb} MB).`;
    } else if (err.code === 'LIMIT_FILE_COUNT') {
      multerMsg = 'Số lượng tệp tải lên cùng lúc vượt quá giới hạn cho phép.';
    } else if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      multerMsg = 'Trường dữ liệu tệp tải lên không đúng quy định của biểu mẫu.';
    }
    return res.status(400).json({
      success: false,
      message: multerMsg,
    });
  }

  // 7. Truy vấn MongoDB quá thời gian (.maxTimeMS) hoặc tạm gián đoạn kết nối CSDL
  if (
    err?.code === 50 ||
    err?.name === 'MongoServerSelectionError' ||
    err?.name === 'MongoNetworkError'
  ) {
    return res.status(503).json({
      success: false,
      message:
        err.code === 50
          ? 'Truy vấn dữ liệu quá thời gian xử lý cho phép. Vui lòng thu hẹp bộ lọc tìm kiếm và thử lại.'
          : 'Máy chủ đang tạm gián đoạn kết nối Cơ sở dữ liệu. Vui lòng thử lại sau giây lát.',
    });
  }

  // 8. Token xác thực hỏng hoặc hết hạn
  if (err?.name === 'JsonWebTokenError' || err?.name === 'TokenExpiredError') {
    return res.status(401).json({
      success: false,
      message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.',
    });
  }

  const statusCode = Number(err?.statusCode) || 500;
  const isInternal500 = statusCode >= 500;

  // Không lộ thông báo lỗi kỹ thuật nội bộ ra ngoài ở môi trường Production
  const safeMessage =
    isInternal500 && env.nodeEnv === 'production'
      ? 'Hệ thống gặp sự cố xử lý ngoài ý muốn. Vui lòng thử lại hoặc liên hệ Quản trị viên.'
      : err?.message || 'Lỗi máy chủ nội bộ';

  const response = {
    success: false,
    message: safeMessage,
  };

  if (err?.errors) response.errors = err.errors;
  if (env.nodeEnv === 'development' && isInternal500) {
    response.stack = err?.stack;
  }

  return res.status(statusCode).json(response);
};
