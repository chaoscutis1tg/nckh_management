/**
 * Bộ sinh mã QR chuẩn ISO/IEC 18004 (Byte Mode · ECC Level L · Version 1–10) thuần SVG Vector,
 * không phụ thuộc thư viện ngoài, quét trực tiếp được bằng camera điện thoại trên bản in PDF A4 & Word.
 */

// Tham số chuẩn ISO/IEC 18004 cho ECC Level L (Version 1 -> 10): [totalCodewords, ecCodewordsPerBlock, numBlocks, alignCoords]
const QR_V_SPECS_L = [
  null,
  { total: 26, ec: 7, blocks: 1, align: [] },
  { total: 44, ec: 10, blocks: 1, align: [6, 18] },
  { total: 70, ec: 15, blocks: 1, align: [6, 22] },
  { total: 100, ec: 20, blocks: 1, align: [6, 26] },
  { total: 134, ec: 26, blocks: 1, align: [6, 30] },
  { total: 172, ec: 18, blocks: 2, align: [6, 34] },
  { total: 196, ec: 20, blocks: 2, align: [6, 22, 38] },
  { total: 242, ec: 24, blocks: 2, align: [6, 24, 42] },
  { total: 292, ec: 30, blocks: 2, align: [6, 26, 46] },
  { total: 346, ec: 18, blocks: 4, align: [6, 28, 50] },
];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i += 1) {
    const next = new Array(poly.length + 1).fill(0);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function rsComputeRemainder(data, ecLen) {
  const gen = rsGeneratorPoly(ecLen);
  const rem = new Uint8Array(ecLen);
  for (let i = 0; i < data.length; i += 1) {
    const factor = data[i] ^ rem[0];
    for (let j = 0; j < ecLen - 1; j += 1) {
      rem[j] = rem[j + 1] ^ gfMul(gen[j + 1], factor);
    }
    rem[ecLen - 1] = gfMul(gen[ecLen], factor);
  }
  return rem;
}

function computeFormatBits(eccBits, maskPattern) {
  const data = (eccBits << 3) | maskPattern;
  let rem = data << 10;
  for (let i = 14; i >= 10; i -= 1) {
    if ((rem >> i) & 1) rem ^= 0x537 << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function computeVersionBits(version) {
  let rem = version << 12;
  for (let i = 17; i >= 12; i -= 1) {
    if ((rem >> i) & 1) rem ^= 0x1f25 << (i - 12);
  }
  return (version << 12) | rem;
}

export function generateQrMatrix(text = '') {
  const bytes = Array.from(new TextEncoder().encode(String(text || 'VHB-NCKH')));
  let version = 1;
  while (version <= 10) {
    const spec = QR_V_SPECS_L[version];
    const dataCap = spec.total - spec.ec * spec.blocks;
    const headerBytes = version <= 9 ? 2 : 3;
    if (bytes.length + headerBytes <= dataCap) break;
    version += 1;
  }
  if (version > 10) {
    // Rút gọn an toàn nếu chuỗi quá dài
    return generateQrMatrix(String(text).slice(0, 260));
  }

  const spec = QR_V_SPECS_L[version];
  const dataCodewordsCount = spec.total - spec.ec * spec.blocks;
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i -= 1) bits.push((val >> i) & 1);
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, version <= 9 ? 8 : 16);
  for (const b of bytes) pushBits(b, 8);

  const maxDataBits = dataCodewordsCount * 8;
  const terminator = Math.min(4, maxDataBits - bits.length);
  pushBits(0, terminator);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j += 1) byte = (byte << 1) | bits[i + j];
    dataBytes.push(byte);
  }
  const pads = [0xec, 0x11];
  let padIdx = 0;
  while (dataBytes.length < dataCodewordsCount) {
    dataBytes.push(pads[padIdx % 2]);
    padIdx += 1;
  }

  // Chia block & tính Reed-Solomon ECC
  const baseBlockSize = Math.floor(dataCodewordsCount / spec.blocks);
  const extraBlocks = dataCodewordsCount % spec.blocks;
  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (let b = 0; b < spec.blocks; b += 1) {
    const len = baseBlockSize + (b >= spec.blocks - extraBlocks ? 1 : 0);
    const slice = dataBytes.slice(offset, offset + len);
    offset += len;
    dataBlocks.push(slice);
    ecBlocks.push(Array.from(rsComputeRemainder(slice, spec.ec)));
  }

  const finalCodewords = [];
  const maxBlockLen = baseBlockSize + (extraBlocks > 0 ? 1 : 0);
  for (let i = 0; i < maxBlockLen; i += 1) {
    for (let b = 0; b < spec.blocks; b += 1) {
      if (i < dataBlocks[b].length) finalCodewords.push(dataBlocks[b][i]);
    }
  }
  for (let i = 0; i < spec.ec; i += 1) {
    for (let b = 0; b < spec.blocks; b += 1) {
      finalCodewords.push(ecBlocks[b][i]);
    }
  }

  const size = version * 4 + 17;
  const modules = Array.from({ length: size }, () => new Array(size).fill(false));
  const isFunc = Array.from({ length: size }, () => new Array(size).fill(false));

  const setFunc = (r, c, dark) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    modules[r][c] = Boolean(dark);
    isFunc[r][c] = true;
  };

  const drawFinder = (top, left) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFunc(top + dr, left + dc, inOuter && (onBorder || inCenter));
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  for (let i = 8; i < size - 8; i += 1) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  for (const ar of spec.align) {
    for (const ac of spec.align) {
      const overlapsFinder =
        (ar <= 8 && ac <= 8) ||
        (ar <= 8 && ac >= size - 9) ||
        (ar >= size - 9 && ac <= 8);
      if (overlapsFinder) continue;
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFunc(ar + dr, ac + dc, dark);
        }
      }
    }
  }

  // Reserve format info & dark module
  for (let i = 0; i <= 8; i += 1) {
    if (i !== 6) {
      setFunc(8, i, false);
      setFunc(i, 8, false);
    }
  }
  for (let i = 0; i < 8; i += 1) {
    setFunc(8, size - 1 - i, false);
    setFunc(size - 1 - i, 8, false);
  }
  setFunc(size - 8, 8, true);

  if (version >= 7) {
    const vBits = computeVersionBits(version);
    for (let i = 0; i < 18; i += 1) {
      const bit = ((vBits >> i) & 1) === 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFunc(b, a, bit);
      setFunc(a, b, bit);
    }
  }

  // Đặt bit dữ liệu zic-zac
  let bitIdx = 0;
  const totalBits = finalCodewords.length * 8;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert += 1) {
      const r = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j += 1) {
        const c = right - j;
        if (!isFunc[r][c]) {
          let dark = false;
          if (bitIdx < totalBits) {
            dark = ((finalCodewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1) === 1;
            bitIdx += 1;
          }
          // Mask 0: (r + c) % 2 === 0
          if ((r + c) % 2 === 0) dark = !dark;
          modules[r][c] = dark;
        }
      }
    }
    upward = !upward;
  }

  // Ghi Format Info cho ECC Level L (0b01) & Mask 0 (0b000)
  const fmt = computeFormatBits(0b01, 0);
  for (let i = 0; i <= 5; i += 1) setFunc(8, i, ((fmt >> i) & 1) === 1);
  setFunc(8, 7, ((fmt >> 6) & 1) === 1);
  setFunc(8, 8, ((fmt >> 7) & 1) === 1);
  setFunc(7, 8, ((fmt >> 8) & 1) === 1);
  for (let i = 9; i < 15; i += 1) setFunc(14 - i, 8, ((fmt >> i) & 1) === 1);

  for (let i = 0; i < 8; i += 1) setFunc(8, size - 1 - i, ((fmt >> i) & 1) === 1);
  for (let i = 8; i < 15; i += 1) setFunc(size - 15 + i, 8, ((fmt >> i) & 1) === 1);
  setFunc(size - 8, 8, true);

  return modules;
}

export function buildQrSvgMarkup(text = '', pixelSize = 112) {
  const matrix = generateQrMatrix(text);
  const n = matrix.length;
  const quiet = 2;
  const viewSize = n + quiet * 2;
  const paths = [];
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (matrix[r][c]) {
        paths.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${pixelSize}" height="${pixelSize}" viewBox="0 0 ${viewSize} ${viewSize}" shape-rendering="crispEdges"><rect width="${viewSize}" height="${viewSize}" fill="#ffffff"/><path d="${paths.join('')}" fill="#141B45"/></svg>`;
}
