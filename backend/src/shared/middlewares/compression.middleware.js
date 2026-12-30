import zlib from 'node:zlib';

/**
 * Middleware nén HTTP Gzip tự động bằng node:zlib gốc cho các phản hồi JSON/Text > 1 KB:
 * Giảm 70–80% băng thông truyền tải danh sách & thống kê mà không cần phụ thuộc gói ngoài.
 */
export function compressionMiddleware(req, res, next) {
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (req.method === 'HEAD' || !/\bgzip\b/i.test(acceptEncoding)) {
    return next();
  }

  const originalJson = res.json.bind(res);
  res.json = (body) => {
    const jsonString = JSON.stringify(body);
    const rawBuffer = Buffer.from(jsonString, 'utf8');

    if (rawBuffer.byteLength < 1024 || res.headersSent) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      return res.end(rawBuffer);
    }

    try {
      const compressed = zlib.gzipSync(rawBuffer, { level: zlib.constants.Z_BEST_SPEED });
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Length', String(compressed.byteLength));
      return res.end(compressed);
    } catch {
      return originalJson(body);
    }
  };

  return next();
}
