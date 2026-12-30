import { MODULE_CODE_PREFIXES } from '../../config/constants.js';

/**
 * Sinh mã hồ sơ gợi ý (Chuyên viên có thể chỉnh sửa lại trước khi lưu theo Mục 6 & Mục 12).
 * Ví dụ: DT-2026-001 hoặc SV-CNTT-2026-001
 */
export const formatSuggestedCode = ({
  moduleCode = 'M04',
  prefix,
  unitCode = '',
  year = new Date().getFullYear(),
  sequence = 1,
} = {}) => {
  const resolvedPrefix = (prefix || MODULE_CODE_PREFIXES[moduleCode] || 'HS').toUpperCase();
  const cleanUnit = unitCode ? String(unitCode).trim().toUpperCase() : '';
  const paddedSeq = String(Math.max(1, Number(sequence) || 1)).padStart(3, '0');

  return [resolvedPrefix, cleanUnit, year, paddedSeq].filter(Boolean).join('-');
};

export const suggestNextCodeForModel = async (Model, { moduleCode, prefix, unitCode, year } = {}) => {
  const targetYear = year || new Date().getFullYear();
  const basePrefix = [
    (prefix || MODULE_CODE_PREFIXES[moduleCode] || 'HS').toUpperCase(),
    unitCode ? String(unitCode).trim().toUpperCase() : '',
    targetYear,
  ]
    .filter(Boolean)
    .join('-');

  if (!Model) {
    return formatSuggestedCode({ moduleCode, prefix, unitCode, year: targetYear, sequence: 1 });
  }

  const count = await Model.countDocuments({
    code: { $regex: `^${basePrefix}-`, $options: 'i' },
  });

  return formatSuggestedCode({
    moduleCode,
    prefix,
    unitCode,
    year: targetYear,
    sequence: count + 1,
  });
};
