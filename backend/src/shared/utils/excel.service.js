import ExcelJS from 'exceljs';

const FONT_NAME = 'Times New Roman';

export function formatVietnamDateClause(date = new Date(), location = 'Hòa Bình') {
  const d = date instanceof Date ? date : new Date(date);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${location}, ngày ${dd} tháng ${mm} năm ${yyyy}`;
}

/**
 * Trang trí một Worksheet Excel theo chuẩn Báo cáo Hành chính Nhà nước (Nghị định 30/2020/NĐ-CP):
 * - Quốc hiệu & Tiêu ngữ: CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM / Độc lập - Tự do - Hạnh phúc
 * - Cơ quan chủ quản & Đơn vị lập báo cáo + Số ký hiệu văn bản + Địa danh ngày tháng
 * - Tiêu đề báo cáo, bảng số liệu có viền in ấn sắc nét, dòng TỔNG CỘNG tự động và Khối chữ ký 3 cấp nộp cấp trên.
 */
export function renderOfficialReportWorksheet(
  sheet,
  {
    columns = [],
    rows = [],
    reportTitle = 'BÁO CÁO TỔNG HỢP DỮ LIỆU KHOA HỌC VÀ CÔNG NGHỆ',
    subtitle = '',
    issuingParent = 'TRƯỜNG ĐẠI HỌC VICTORIA HÒA BÌNH',
    issuingDept = 'PHÒNG QUẢN LÝ KHOA HỌC VÀ XUẤT BẢN',
    documentNo = 'Số: ....../BC-VHB-QLKH',
    location = 'Hòa Bình',
    reporterName = '',
    sumKeys = [],
  } = {}
) {
  const colCount = Math.max(columns.length, 4);
  const leftSpan = Math.max(2, Math.floor(colCount / 2));

  // Thiết lập khổ in A4 ngang vừa khít 1 trang chiều rộng để in nộp cấp trên ngay
  sheet.pageSetup = {
    paperSize: 9, // A4
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: {
      left: 0.5,
      right: 0.5,
      top: 0.6,
      bottom: 0.6,
      header: 0.3,
      footer: 0.3,
    },
  };

  columns.forEach((col, idx) => {
    sheet.getColumn(idx + 1).width = col.width || 22;
  });

  // ===== HÀNG 1–3: CƠ QUAN BAN HÀNH & QUỐC HIỆU TIÊU NGỮ =====
  sheet.mergeCells(1, 1, 1, leftSpan);
  sheet.mergeCells(1, leftSpan + 1, 1, colCount);
  sheet.mergeCells(2, 1, 2, leftSpan);
  sheet.mergeCells(2, leftSpan + 1, 2, colCount);
  sheet.mergeCells(3, 1, 3, leftSpan);
  sheet.mergeCells(3, leftSpan + 1, 3, colCount);

  const r1Left = sheet.getCell(1, 1);
  r1Left.value = issuingParent;
  r1Left.font = { name: FONT_NAME, size: 11, bold: false };
  r1Left.alignment = { horizontal: 'center', vertical: 'middle' };

  const r1Right = sheet.getCell(1, leftSpan + 1);
  r1Right.value = 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM';
  r1Right.font = { name: FONT_NAME, size: 11.5, bold: true };
  r1Right.alignment = { horizontal: 'center', vertical: 'middle' };

  const r2Left = sheet.getCell(2, 1);
  r2Left.value = issuingDept;
  r2Left.font = { name: FONT_NAME, size: 11, bold: true, underline: true };
  r2Left.alignment = { horizontal: 'center', vertical: 'middle' };

  const r2Right = sheet.getCell(2, leftSpan + 1);
  r2Right.value = 'Độc lập - Tự do - Hạnh phúc';
  r2Right.font = { name: FONT_NAME, size: 12, bold: true, underline: true };
  r2Right.alignment = { horizontal: 'center', vertical: 'middle' };

  const r3Left = sheet.getCell(3, 1);
  r3Left.value = documentNo;
  r3Left.font = { name: FONT_NAME, size: 11, italic: false };
  r3Left.alignment = { horizontal: 'center', vertical: 'middle' };

  const r3Right = sheet.getCell(3, leftSpan + 1);
  r3Right.value = formatVietnamDateClause(new Date(), location);
  r3Right.font = { name: FONT_NAME, size: 11, italic: true };
  r3Right.alignment = { horizontal: 'center', vertical: 'middle' };

  sheet.getRow(1).height = 20;
  sheet.getRow(2).height = 21;
  sheet.getRow(3).height = 20;
  sheet.getRow(4).height = 10;

  // ===== HÀNG 5–6: TIÊU ĐỀ BÁO CÁO & THÔNG TIN TỔNG HỢP =====
  sheet.mergeCells(5, 1, 5, colCount);
  const titleCell = sheet.getCell(5, 1);
  titleCell.value = String(reportTitle || '').toUpperCase();
  titleCell.font = { name: FONT_NAME, size: 14, bold: true, color: { argb: 'FF141B45' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  sheet.getRow(5).height = 28;

  sheet.mergeCells(6, 1, 6, colCount);
  const subCell = sheet.getCell(6, 1);
  subCell.value =
    subtitle ||
    `Tổng số: ${rows.length} bản ghi · Trích xuất từ Hệ thống Quản lý NCKH – Trường Đại học Victoria Hòa Bình`;
  subCell.font = { name: FONT_NAME, size: 11, italic: true, color: { argb: 'FF334155' } };
  subCell.alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(6).height = 20;
  sheet.getRow(7).height = 10;

  // ===== HÀNG 8: TIÊU ĐỀ CỘT BẢNG DỮ LIỆU (LẶP LẠI KHI IN SANG TRANG MỚI) =====
  const headerRowIndex = 8;
  sheet.pageSetup.printTitlesRow = `${headerRowIndex}:${headerRowIndex}`;
  const headerRow = sheet.getRow(headerRowIndex);
  headerRow.height = 28;

  columns.forEach((col, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = col.header;
    cell.font = { name: FONT_NAME, bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF141B45' },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF1E293B' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FF1E293B' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });

  // Tự động nhận diện các cột số tiền / giờ / điểm để tính dòng TỔNG CỘNG
  const autoNumericKeys = new Set(
    sumKeys.length > 0
      ? sumKeys
      : columns
          .map((c) => c.key)
          .filter((k) =>
            [
              'budget',
              'totalPoints',
              'totalHours',
              'quotaHours',
              'diffHours',
              'productCount',
              'convertedPoints',
              'convertedHours',
              'allocationCount',
              'lecturerCount',
            ].includes(k)
          )
  );
  const runningSums = {};
  for (const k of autoNumericKeys) runningSums[k] = 0;

  let currentRowIdx = headerRowIndex + 1;

  if (rows.length === 0) {
    sheet.mergeCells(currentRowIdx, 1, currentRowIdx, colCount);
    const emptyCell = sheet.getCell(currentRowIdx, 1);
    emptyCell.value = 'Chưa có dữ liệu phát sinh trong kỳ báo cáo.';
    emptyCell.font = { name: FONT_NAME, size: 11, italic: true };
    emptyCell.alignment = { horizontal: 'center', vertical: 'middle' };
    for (let c = 1; c <= colCount; c += 1) {
      sheet.getCell(currentRowIdx, c).border = {
        top: { style: 'thin', color: { argb: 'FF94A3B8' } },
        left: { style: 'thin', color: { argb: 'FF94A3B8' } },
        bottom: { style: 'thin', color: { argb: 'FF94A3B8' } },
        right: { style: 'thin', color: { argb: 'FF94A3B8' } },
      };
    }
    sheet.getRow(currentRowIdx).height = 24;
    currentRowIdx += 1;
  } else {
    for (const item of rows) {
      const row = sheet.getRow(currentRowIdx);
      columns.forEach((col, idx) => {
        const val = item[col.key];
        const cell = row.getCell(idx + 1);
        cell.value = val ?? '';
        cell.font = { name: FONT_NAME, size: 11 };

        const isCenterKey = ['stt', 'publishYear', 'academicYear', 'eventYear', 'establishedYear', 'memberCount'].includes(
          col.key
        );
        const isNumberVal = typeof val === 'number' && !Number.isNaN(val);

        if (autoNumericKeys.has(col.key) && isNumberVal) {
          runningSums[col.key] += val;
        }

        if (col.key === 'budget' && isNumberVal) {
          cell.numFmt = '#,##0';
          cell.alignment = { vertical: 'middle', horizontal: 'right' };
        } else if (isNumberVal && !isCenterKey) {
          cell.numFmt = Number.isInteger(val) ? '#,##0' : '#,##0.00';
          cell.alignment = { vertical: 'middle', horizontal: 'right' };
        } else if (isCenterKey) {
          cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        } else {
          cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
        }

        cell.border = {
          top: { style: 'thin', color: { argb: 'FF94A3B8' } },
          left: { style: 'thin', color: { argb: 'FF94A3B8' } },
          bottom: { style: 'thin', color: { argb: 'FF94A3B8' } },
          right: { style: 'thin', color: { argb: 'FF94A3B8' } },
        };
      });
      currentRowIdx += 1;
    }

    // ===== DÒNG TỔNG CỘNG CUỐI BẢNG =====
    const totalRow = sheet.getRow(currentRowIdx);
    totalRow.height = 24;
    const hasSummableCols = autoNumericKeys.size > 0 && columns.some((c) => autoNumericKeys.has(c.key));

    if (hasSummableCols) {
      const firstSumColIdx = columns.findIndex((c) => autoNumericKeys.has(c.key));
      const labelSpanEnd = Math.max(1, firstSumColIdx);
      if (labelSpanEnd > 1) {
        sheet.mergeCells(currentRowIdx, 1, currentRowIdx, labelSpanEnd);
      }
      const lblCell = totalRow.getCell(1);
      lblCell.value = `TỔNG CỘNG (${rows.length} bản ghi)`;

      columns.forEach((col, idx) => {
        const cNum = idx + 1;
        const cell = totalRow.getCell(cNum);
        if (cNum > labelSpanEnd && autoNumericKeys.has(col.key)) {
          const sumVal = Math.round((runningSums[col.key] || 0) * 100) / 100;
          cell.value = sumVal;
          cell.numFmt = col.key === 'budget' || Number.isInteger(sumVal) ? '#,##0' : '#,##0.00';
          cell.alignment = { vertical: 'middle', horizontal: 'right' };
        } else if (cNum <= labelSpanEnd) {
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
        }
        cell.font = { name: FONT_NAME, size: 11, bold: true, color: { argb: 'FF141B45' } };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFEEF1FB' },
        };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FF475569' } },
          left: { style: 'thin', color: { argb: 'FF94A3B8' } },
          bottom: { style: 'double', color: { argb: 'FF1E293B' } },
          right: { style: 'thin', color: { argb: 'FF94A3B8' } },
        };
      });
    } else {
      sheet.mergeCells(currentRowIdx, 1, currentRowIdx, colCount);
      const summaryCell = totalRow.getCell(1);
      summaryCell.value = `TỔNG SỐ: ${rows.length} HỒ SƠ`;
      for (let c = 1; c <= colCount; c += 1) {
        const cell = totalRow.getCell(c);
        cell.font = { name: FONT_NAME, size: 11, bold: true, color: { argb: 'FF141B45' } };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFEEF1FB' },
        };
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FF475569' } },
          left: { style: 'thin', color: { argb: 'FF94A3B8' } },
          bottom: { style: 'double', color: { argb: 'FF1E293B' } },
          right: { style: 'thin', color: { argb: 'FF94A3B8' } },
        };
      }
    }
    currentRowIdx += 1;
  }

  // ===== KHỐI CHỮ KÝ 3 CỘT TRÌNH NỘP CẤP TRÊN (CHUẨN NĐ 30/2020) =====
  const signStartRow = currentRowIdx + 2;
  const part1End = Math.max(1, Math.floor(colCount / 3));
  const part2End = Math.max(part1End + 1, Math.floor((colCount * 2) / 3));

  const mergeThreeCols = (rIdx) => {
    if (part1End >= 1) sheet.mergeCells(rIdx, 1, rIdx, part1End);
    if (part2End >= part1End + 1) sheet.mergeCells(rIdx, part1End + 1, rIdx, part2End);
    if (colCount >= part2End + 1) sheet.mergeCells(rIdx, part2End + 1, rIdx, colCount);
  };

  mergeThreeCols(signStartRow);
  mergeThreeCols(signStartRow + 1);
  mergeThreeCols(signStartRow + 6);

  const titles = [
    { col: 1, title: 'NGƯỜI LẬP BIỂU', note: '(Ký, ghi rõ họ tên)', signer: reporterName || '' },
    {
      col: part1End + 1,
      title: 'TRƯỞNG PHÒNG QLKH&XB',
      note: '(Ký, kiểm tra số liệu)',
      signer: '',
    },
    {
      col: part2End + 1,
      title: 'THỦ TRƯỞNG ĐƠN VỊ / HIỆU TRƯỞNG',
      note: '(Ký tên, đóng dấu phê duyệt)',
      signer: '',
    },
  ];

  for (const item of titles) {
    if (item.col > colCount) continue;
    const tCell = sheet.getCell(signStartRow, item.col);
    tCell.value = item.title;
    tCell.font = { name: FONT_NAME, size: 11, bold: true };
    tCell.alignment = { horizontal: 'center', vertical: 'middle' };

    const nCell = sheet.getCell(signStartRow + 1, item.col);
    nCell.value = item.note;
    nCell.font = { name: FONT_NAME, size: 10.5, italic: true };
    nCell.alignment = { horizontal: 'center', vertical: 'middle' };

    const sCell = sheet.getCell(signStartRow + 6, item.col);
    sCell.value = item.signer;
    sCell.font = { name: FONT_NAME, size: 11, bold: true };
    sCell.alignment = { horizontal: 'center', vertical: 'middle' };
  }
}

/**
 * Tạo buffer tệp Excel (.xlsx):
 * - Nếu có `instruction`: Tạo tệp mẫu nhập liệu (UC09) với dòng tiêu đề ở hàng 1.
 * - Nếu không có `instruction`: Tạo Báo cáo Hành chính chuẩn Quốc hiệu & Tiêu ngữ Cộng hòa XHCN Việt Nam (UC10) sẵn sàng in nộp cấp trên.
 */
export async function buildExcelBuffer({
  sheetName = 'BaoCao',
  columns = [],
  rows = [],
  instruction = '',
  reportTitle = '',
  subtitle = '',
  issuingDept = 'PHÒNG QUẢN LÝ KHOA HỌC VÀ XUẤT BẢN',
  documentNo = 'Số: ....../BC-VHB-QLKH',
  reporterName = '',
  sumKeys = [],
}) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Phòng QLKH&XB – Trường Đại học Victoria Hòa Bình';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet(sheetName);

  if (instruction) {
    // Chế độ Tệp mẫu Nhập liệu (Template UC09): Giữ tiêu đề cột tại Hàng 1
    sheet.columns = columns.map((col) => ({
      header: col.header,
      key: col.key,
      width: col.width || 22,
    }));

    const headerRow = sheet.getRow(1);
    headerRow.height = 26;
    headerRow.eachCell((cell) => {
      cell.font = { name: FONT_NAME, bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF141B45' },
      };
      cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
    });

    for (const item of rows) {
      const row = sheet.addRow(item);
      row.eachCell({ includeEmpty: true }, (cell) => {
        cell.font = { name: FONT_NAME, size: 11 };
        cell.alignment = { vertical: 'middle', wrapText: true };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        };
      });
    }

    const noteSheet = workbook.addWorksheet('HuongDan');
    noteSheet.getColumn(1).width = 92;
    const titleCell = noteSheet.getCell('A1');
    titleCell.value = 'HƯỚNG DẪN NHẬP DỮ LIỆU EXCEL – PHÒNG QLKH&XB VHB';
    titleCell.font = { name: FONT_NAME, bold: true, size: 12, color: { argb: 'FF141B45' } };
    noteSheet.getCell('A3').value = instruction;
    noteSheet.getCell('A3').font = { name: FONT_NAME, size: 11 };
    noteSheet.getCell('A3').alignment = { wrapText: true };
  } else {
    renderOfficialReportWorksheet(sheet, {
      columns,
      rows,
      reportTitle: reportTitle || `BÁO CÁO DỮ LIỆU – ${sheetName.toUpperCase()}`,
      subtitle,
      issuingDept,
      documentNo,
      reporterName,
      sumKeys,
    });
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

const cellToString = (cellValue) => {
  if (cellValue === null || cellValue === undefined) return '';
  if (typeof cellValue === 'object') {
    if (cellValue.text) return String(cellValue.text).trim();
    if (cellValue.result !== undefined) return String(cellValue.result).trim();
    if (Array.isArray(cellValue.richText)) {
      return cellValue.richText.map((t) => t.text).join('').trim();
    }
  }
  return String(cellValue).trim();
};

/**
 * Đọc và kiểm tra từng dòng tệp Excel tải lên (UC09):
 * Hỗ trợ tự nhận diện cả Tệp mẫu (tiêu đề ở hàng 1) lẫn Tệp báo cáo đã xuất (tiêu đề ở hàng 8), tự bỏ qua dòng Tổng cộng & Chữ ký.
 */
export async function parseAndValidateExcelBuffer(buffer, { columns = [], validateRow }) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const sheet = workbook.worksheets[0];
  if (!sheet) {
    return {
      validRows: [],
      invalidRows: [{ rowNumber: 0, raw: {}, reasons: ['Tệp Excel không có trang tính nào.'] }],
    };
  }

  // Tự động xác định dòng tiêu đề bảng (mặc định hàng 1; nếu có Quốc hiệu ở hàng 1 thì dò xuống tối đa hàng 12)
  let detectedHeaderRow = 1;
  const expectedFirstHeader = (columns[0]?.header || '').split('*')[0].trim().toLowerCase();
  for (let r = 1; r <= Math.min(12, sheet.rowCount); r += 1) {
    const firstVal = cellToString(sheet.getRow(r).getCell(1).value).toLowerCase();
    if (expectedFirstHeader && firstVal.startsWith(expectedFirstHeader)) {
      detectedHeaderRow = r;
      break;
    }
  }

  const validRows = [];
  const invalidRows = [];
  let reachedFooter = false;

  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber <= detectedHeaderRow || reachedFooter) return;

    const firstCellUpper = cellToString(row.getCell(1).value).toUpperCase();
    if (
      firstCellUpper.startsWith('TỔNG CỘNG') ||
      firstCellUpper.startsWith('TỔNG SỐ:') ||
      firstCellUpper === 'NGƯỜI LẬP BIỂU'
    ) {
      reachedFooter = true;
      return;
    }

    const raw = {};
    let hasAnyValue = false;

    columns.forEach((col, index) => {
      const val = cellToString(row.getCell(index + 1).value);
      if (val !== '') hasAnyValue = true;
      raw[col.key] = val;
    });

    if (!hasAnyValue) return;

    const result = validateRow ? validateRow(raw, rowNumber) : { ok: true, data: raw };
    if (result.ok) {
      validRows.push({ rowNumber, data: result.data });
    } else {
      invalidRows.push({
        rowNumber,
        raw,
        reasons: Array.isArray(result.reasons)
          ? result.reasons
          : [String(result.reasons || 'Dữ liệu không hợp lệ')],
      });
    }
  });

  return {
    validRows,
    invalidRows,
    summary: {
      totalRows: validRows.length + invalidRows.length,
      validCount: validRows.length,
      invalidCount: invalidRows.length,
    },
  };
}
