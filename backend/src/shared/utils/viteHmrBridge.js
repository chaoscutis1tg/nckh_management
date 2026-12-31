import crypto from 'node:crypto';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

/**
 * Đóng gói khung WebSocket RFC-6455 (Server -> Client, không mask) chứa lệnh full-reload cho Vite HMR Client cũ.
 * Khi tab trình duyệt cũ từng mở ở chế độ Vite Dev (`/@vite/client`) vẫn đang lặp kết nối `ws://localhost:3005/`,
 * cầu nối này chấp nhận handshake 1 lần, gửi lệnh `full-reload` rồi đóng gọn — giúp trình duyệt tự nạp sang
 * gói Production SPA mới (hoàn toàn không dùng WebSocket) và chấm dứt triệt để lỗi `ws://localhost:3005/ failed`.
 */
export function buildWebSocketTextFrame(text) {
  const payload = Buffer.from(String(text), 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.from([0x81, len]);
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    throw new Error('Payload too large for control frame');
  }
  return Buffer.concat([header, payload]);
}

export function computeWebSocketAcceptKey(wsKey) {
  return crypto
    .createHash('sha1')
    .update(`${String(wsKey || '').trim()}${WS_GUID}`)
    .digest('base64');
}

export function attachStaleViteHmrUpgradeBridge(httpServer, isViteActiveFn = () => false) {
  httpServer.on('upgrade', (req, socket) => {
    // Nếu đang chạy chế độ Vite Dev thật thì nhường cho WebSocket Server của Vite xử lý
    if (typeof isViteActiveFn === 'function' && isViteActiveFn()) {
      return;
    }

    socket.on('error', () => {
      // Bỏ qua lỗi socket đóng sớm từ phía trình duyệt
    });

    const upgradeHeader = String(req.headers.upgrade || '').toLowerCase();
    const wsKey = req.headers['sec-websocket-key'];
    if (upgradeHeader !== 'websocket' || !wsKey) {
      try {
        socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
        socket.destroy();
      } catch {
        // ignore
      }
      return;
    }

    const rawProtocol = String(req.headers['sec-websocket-protocol'] || '');
    const protocols = rawProtocol
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    const isViteHmr = protocols.includes('vite-hmr');

    try {
      const acceptKey = computeWebSocketAcceptKey(wsKey);
      const responseHeaders = [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${acceptKey}`,
      ];
      if (isViteHmr) {
        responseHeaders.push('Sec-WebSocket-Protocol: vite-hmr');
      } else if (protocols.length > 0) {
        responseHeaders.push(`Sec-WebSocket-Protocol: ${protocols[0]}`);
      }
      responseHeaders.push('\r\n');

      socket.write(responseHeaders.join('\r\n'));

      if (isViteHmr) {
        const reloadFrame = buildWebSocketTextFrame(
          JSON.stringify({ type: 'full-reload', path: '*' })
        );
        socket.write(reloadFrame);
      }

      // Khung đóng chuẩn RFC-6455 (FIN + opcode 0x8, mã 1000 Normal Closure)
      const closeFrame = Buffer.from([0x88, 0x02, 0x03, 0xe8]);
      setTimeout(() => {
        try {
          if (!socket.destroyed) {
            socket.end(closeFrame);
          }
        } catch {
          // ignore
        }
      }, 60);
    } catch {
      try {
        socket.destroy();
      } catch {
        // ignore
      }
    }
  });
}
