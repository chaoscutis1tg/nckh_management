import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { ROLES } from '../config/permissions.js';
import { suggestEvaluationGrade } from '../shared/utils/grading.js';
import { normalizeVietnamese } from '../shared/utils/vietnamese.js';
import { Attachment } from '../modules/attachments/attachment.model.js';
import { Unit } from '../modules/catalogs/unit.model.js';
import {
  executeConversionCalculation,
  normalizeEligibleProducts,
} from '../modules/conversions/conversion.engine.js';
import { ConversionResult } from '../modules/conversions/conversionResult.model.js';
import { ConversionRule } from '../modules/conversions/conversionRule.model.js';
import { Disbursement } from '../modules/disbursements/disbursement.model.js';
import { computeDisbursementTotals } from '../modules/disbursements/disbursement.service.js';
import { OfficialDocument } from '../modules/documents/document.model.js';
import { Event } from '../modules/ip-events/event.model.js';
import { IpAsset } from '../modules/ip-events/ipAsset.model.js';
import { Person } from '../modules/people/person.model.js';
import { Project } from '../modules/projects/project.model.js';
import {
  JournalPublication,
  ProceedingPublication,
  Publication,
} from '../modules/publications/publication.model.js';
import { ResearchGroup } from '../modules/research-groups/researchGroup.model.js';
import { StudentProject } from '../modules/student-projects/studentProject.model.js';
import { AuditLog } from '../modules/system/auditLog.model.js';
import { User } from '../modules/system/user.model.js';
import { TeachingMaterial } from '../modules/teaching-materials/teachingMaterial.model.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STUDENTS_JSON_PATH = path.join(__dirname, 'vhbStudents1364.json');

const ACADEMIC_YEARS_5Y = [
  { ay: '2022-2023', year: 2022, endYear: 2023 },
  { ay: '2023-2024', year: 2023, endYear: 2024 },
  { ay: '2024-2025', year: 2024, endYear: 2025 },
  { ay: '2025-2026', year: 2025, endYear: 2026 },
  { ay: '2026-2027', year: 2026, endYear: 2027 },
];

const MAJOR_TO_UNIT_CODE = {
  'Công nghệ thông tin': 'CNTT',
  'Công nghệ đa phương tiện': 'CNTT',
  'Kỹ thuật ô tô': 'CNTT',
  'Kế toán': 'KTQT',
  'Logistics và quản lý chuỗi cung ứng': 'KTQT',
  'Quản trị kinh doanh': 'KTQT',
  'Tài chính ngân hàng': 'KTQT',
  'Thương mại điện tử': 'KTQT',
  'Điều dưỡng': 'YD',
  'Điều dưỡng (Liên thông) 2025': 'YD',
  'Điều dưỡng (Liên thông) 2026': 'YD',
  'Dược học': 'YD',
  'Dược học liên thông 2025': 'YD',
  'Dược học liên thông 2026': 'YD',
  'Y học cổ truyền': 'YD',
  'Y khoa': 'YD',
  'Luật kinh tế': 'NNTT',
  'Ngôn ngữ Anh': 'NNTT',
  'Ngôn ngữ Trung Quốc': 'NNTT',
  'Quan hệ công chúng': 'NNTT',
  'Truyền thông đa phương tiện': 'NNTT',
  'Quản trị dịch vụ Du lịch và Lữ hành': 'MTUD',
  'Quản trị khách sạn': 'MTUD',
  'Thiết kế đồ họa': 'MTUD',
  'Thiết kế nội thất': 'MTUD',
  'Thiết kế thời trang': 'MTUD',
};

const UNIT_RESEARCH_FIELD = {
  CNTT: 'Khoa học kỹ thuật và công nghệ',
  KTQT: 'Kinh tế, Tài chính & Quản trị kinh doanh',
  YD: 'Khoa học y, dược',
  NNTT: 'Khoa học xã hội & Nhân văn',
  MTUD: 'Nghệ thuật, Thiết kế & Du lịch bền vững',
};

const FEMALE_TOKENS = new Set([
  'thi', 'ngoc', 'huyen', 'linh', 'trang', 'nhi', 'hue', 'thao', 'lan', 'vy',
  'vi', 'hoa', 'my', 'ngan', 'tran', 'ly', 'mai', 'anh', 'thuy', 'phuong',
  'quynh', 'ha', 'huong', 'hang', 'tuyet', 'nhung', 'van', 'oanh', 'cam',
  'yen', 'tuoi', 'xuan', 'ngat', 'nhan', 'hue', 'lien', 'may', 'tra', 'chi',
  'loan', 'dieu', 'thu', 'tram', 'kieu', 'khuyen', 'nga', 'dung', 'diep',
  'thuong', 'cham', 'cuc', 'chang', 'thoa',
]);

const MALE_MIDDLE_TOKENS = new Set([
  'van', 'duc', 'dinh', 'huu', 'quang', 'tien', 'cong', 'khanh', 'huy',
  'xuan', 'tuan', 'nhat', 'duy', 'manh', 'si', 'the', 'minh', 'viet',
  'hoang', 'hai', 'dang', 'tran', 'khac', 'tan', 'thanh', 'cao', 'trung',
  'ba', 'vo', 'trong', 'gia', 'quoc', 'truong', 'sy', 'phi', 'luong',
]);

function inferGenderFromVietnameseName(fullName = '') {
  const tokens = normalizeVietnamese(fullName).split(/\s+/).filter(Boolean);
  if (tokens.length >= 2) {
    const mid = tokens.slice(1, -1);
    if (mid.includes('thi') || mid.includes('dieu') || mid.includes('ngoc') && tokens[tokens.length - 1] !== 'anh') {
      if (mid.includes('thi')) return 'nu';
    }
    if (mid.some((m) => MALE_MIDDLE_TOKENS.has(m)) && !mid.includes('thi')) {
      return 'nam';
    }
  }
  const given = tokens[tokens.length - 1] || '';
  if (FEMALE_TOKENS.has(given) && given !== 'anh') return 'nu';
  return 'nam';
}

function inferCohortFromCode(code = '') {
  const prefix = String(code).slice(0, 3);
  const map = {
    '521': 'K21 (2021–2025)',
    '522': 'K22 (2022–2026)',
    '523': 'K23 (2023–2027)',
    '524': 'K24 (2024–2028)',
    '525': 'K25 (2025–2029)',
    '526': 'K26 (2026–2030)',
    '724': 'Liên thông K24 (2024)',
    '725': 'Liên thông K25 (2025)',
    '726': 'Liên thông K26 (2026)',
  };
  return map[prefix] || 'K24 (2024–2028)';
}

function buildStudentEmail(fullName, code) {
  const parts = normalizeVietnamese(fullName)
    .replace(/[^a-z0-9\s]/g, '')
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return `${code.toLowerCase()}@sv.vhb.edu.vn`;
  const given = parts[parts.length - 1];
  const initials = parts
    .slice(0, -1)
    .map((w) => w[0])
    .join('');
  return `${given}.${initials}.${code.toLowerCase()}@sv.vhb.edu.vn`;
}

function buildDeterministicPhone(stt) {
  const prefixes = ['091', '094', '097', '098', '035', '038', '086', '090'];
  const pfx = prefixes[stt % prefixes.length];
  const body = String(2000000 + ((stt * 7919) % 7999999)).padStart(7, '0');
  return `${pfx}${body}`;
}

/**
 * Seed toàn diện 1.364 sinh viên thực tế VHB từ PDF + Hệ sinh thái dữ liệu KHCN 5 năm (2022–2027)
 * bao phủ đầy đủ 11 phân hệ (M01–M11) và mọi tình huống nghiệp vụ / biên kiểm thử.
 */
export async function ensureComprehensive5YearVhbDataset() {
  // Kiểm tra nhanh để chạy idempotent (không nhân bản dữ liệu khi server restart)
  const alreadySeeded = await OfficialDocument.exists({ code: 'VB-NN-2022-001' });
  const hasRealStudents = await Person.exists({ code: '521DPT1011' });
  if (alreadySeeded && hasRealStudents) {
    return;
  }

  // 1. Đảm bảo đầy đủ các Khoa chuyên môn khớp với toàn bộ 22 ngành đào tạo trong PDF
  const requiredExtraUnits = [
    {
      code: 'YD',
      name: 'Khoa Y – Dược',
      unitType: 'khoa',
      description: 'Đào tạo và nghiên cứu Y khoa, Y học cổ truyền, Dược học và Điều dưỡng',
    },
    {
      code: 'MTUD',
      name: 'Khoa Mỹ thuật Ứng dụng & Du lịch',
      unitType: 'khoa',
      description: 'Đào tạo và nghiên cứu Thiết kế đồ họa, Thiết kế nội thất, Thời trang, Du lịch & Khách sạn',
    },
  ];
  for (const u of requiredExtraUnits) {
    const existsU = await Unit.exists({ code: u.code });
    if (!existsU) {
      await Unit.create({
        ...u,
        nameNormalized: normalizeVietnamese(u.name),
        isActive: true,
      });
    }
  }

  const allUnits = await Unit.find({ deletedAt: null }).lean();
  const unitByCode = new Map(allUnits.map((u) => [u.code, u]));
  const unitById = new Map(allUnits.map((u) => [String(u._id), u]));

  // 2. Nạp toàn bộ 1.364 Sinh viên thực tế từ tệp JSON trích xuất PDF
  const rawStudents = JSON.parse(fs.readFileSync(STUDENTS_JSON_PATH, 'utf8'));
  const existingCodesSet = new Set(
    (await Person.find({}).select('code').lean()).map((p) => p.code.toUpperCase())
  );

  const studentDocsToInsert = [];
  for (const row of rawStudents) {
    const code = String(row.code).trim().toUpperCase();
    if (existingCodesSet.has(code)) continue;
    existingCodesSet.add(code);

    const uCode = MAJOR_TO_UNIT_CODE[row.major] || 'CNTT';
    const unitDoc = unitByCode.get(uCode);
    const isGraduatedOrInactive = row.code.startsWith('521') && row.stt % 9 === 0;
    const isSoftDeletedSample = row.stt === 1360; // 01 hồ sơ SV xóa mềm mẫu để test khôi phục UC07

    studentDocsToInsert.push({
      personType: 'student',
      code,
      fullName: row.fullName,
      fullNameNormalized: normalizeVietnamese(row.fullName),
      gender: inferGenderFromVietnameseName(row.fullName),
      dateOfBirth: row.dob ? new Date(`${row.dob}T00:00:00.000Z`) : null,
      email: buildStudentEmail(row.fullName, code),
      phone: buildDeterministicPhone(row.stt),
      unitId: unitDoc?._id || null,
      major: row.major,
      studentClass: row.studentClass,
      cohort: inferCohortFromCode(code),
      isInternal: true,
      isActive: !isGraduatedOrInactive,
      deletedAt: isSoftDeletedSample ? new Date('2026-11-20T09:00:00.000Z') : null,
    });
  }

  if (studentDocsToInsert.length > 0) {
    await Person.insertMany(studentDocsToInsert, { ordered: false });
    console.log(`[Seed 5Y] Đã nạp thành công ${studentDocsToInsert.length} hồ sơ Sinh viên thực tế VHB từ PDF.`);
  }

  // 3. Bổ sung Đội ngũ Giảng viên nội bộ (30 GV đủ mọi học hàm/học vị ở 5 Khoa) & Chuyên gia ngoài trường (10 CG Form F07)
  const extraStaffSpecs = [
    // CNTT
    { type: 'lecturer', code: 'GV-CNTT-2022-002', name: 'PGS.TS. Phạm Quốc Bảo', deg: 'Phó Giáo sư', unit: 'CNTT', major: 'Trí tuệ nhân tạo & Khoa học dữ liệu', h: 16, orcid: '0000-0002-4411-8821', scopus: '57201188201' },
    { type: 'lecturer', code: 'GV-CNTT-2022-003', name: 'TS. Hoàng Minh Tuấn', deg: 'Tiến sĩ', unit: 'CNTT', major: 'An toàn thông tin & Mạng máy tính', h: 9, orcid: '0000-0003-1920-4412', scopus: '57204918212' },
    { type: 'lecturer', code: 'GV-CNTT-2023-004', name: 'ThS. Đặng Thu Trang', deg: 'Thạc sĩ', unit: 'CNTT', major: 'Công nghệ đa phương tiện & Thị giác máy tính', h: 4, orcid: '0000-0002-8812-3301', scopus: '' },
    { type: 'lecturer', code: 'GV-CNTT-2023-005', name: 'TS. Vũ Đình Khoa', deg: 'Tiến sĩ', unit: 'CNTT', major: 'Kỹ thuật ô tô điện & Hệ thống nhúng', h: 7, orcid: '0000-0001-7721-9012', scopus: '57210923114' },
    { type: 'lecturer', code: 'GV-CNTT-2024-006', name: 'ThS. Lê Quang Khải', deg: 'Thạc sĩ', unit: 'CNTT', major: 'Kỹ thuật phần mềm', h: 2, orcid: '', scopus: '' },
    { type: 'lecturer', code: 'GV-CNTT-2025-007', name: 'KS. Nguyễn Hải Nam', deg: 'Cử nhân', unit: 'CNTT', major: 'Thực hành Ô tô & IoT', h: 0, orcid: '', scopus: '' },
    // KTQT
    { type: 'lecturer', code: 'GV-KTQT-2022-003', name: 'PGS.TS. Nguyễn Thị Minh Phương', deg: 'Phó Giáo sư', unit: 'KTQT', major: 'Quản trị kinh doanh & Đổi mới sáng tạo', h: 14, orcid: '0000-0002-5519-1102', scopus: '57198823109' },
    { type: 'lecturer', code: 'GV-KTQT-2022-004', name: 'TS. Trần Quốc Hưng', deg: 'Tiến sĩ', unit: 'KTQT', major: 'Logistics và Quản lý chuỗi cung ứng xanh', h: 8, orcid: '0000-0003-2201-7788', scopus: '57209182731' },
    { type: 'lecturer', code: 'GV-KTQT-2023-005', name: 'TS. Bùi Thị Thanh Hương', deg: 'Tiến sĩ', unit: 'KTQT', major: 'Kế toán kiểm toán & Tài chính số', h: 6, orcid: '0000-0001-9982-4510', scopus: '' },
    { type: 'lecturer', code: 'GV-KTQT-2024-006', name: 'ThS. Phan Văn Đạt', deg: 'Thạc sĩ', unit: 'KTQT', major: 'Thương mại điện tử & Marketing số', h: 3, orcid: '', scopus: '' },
    { type: 'lecturer', code: 'GV-KTQT-2025-007', name: 'ThS. Ngô Thị Bích Ngọc', deg: 'Thạc sĩ', unit: 'KTQT', major: 'Tài chính ngân hàng', h: 1, orcid: '', scopus: '' },
    // YD (Khoa Y - Dược: lớn nhất theo danh sách SV)
    { type: 'lecturer', code: 'GV-YD-2022-001', name: 'GS.TS.BS. Lê Văn Thạch', deg: 'Giáo sư', unit: 'YD', major: 'Y khoa Nội tổng quát & Y học dự phòng', h: 24, orcid: '0000-0001-5520-8899', scopus: '56012938100' },
    { type: 'lecturer', code: 'GV-YD-2022-002', name: 'PGS.TS.DS. Nguyễn Thị Hồng Vân', deg: 'Phó Giáo sư', unit: 'YD', major: 'Dược lý – Dược lâm sàng & Dược liệu', h: 18, orcid: '0000-0002-6671-2234', scopus: '57190029381' },
    { type: 'lecturer', code: 'GV-YD-2022-003', name: 'TS.BS. Trần Minh Hoàng', deg: 'Tiến sĩ', unit: 'YD', major: 'Y học cổ truyền & Phục hồi chức năng', h: 11, orcid: '0000-0003-8821-1029', scopus: '57203391820' },
    { type: 'lecturer', code: 'GV-YD-2023-004', name: 'TS.ĐD. Phạm Thị Mai Hoa', deg: 'Tiến sĩ', unit: 'YD', major: 'Điều dưỡng lâm sàng & Chăm sóc cộng đồng', h: 7, orcid: '0000-0002-1190-6654', scopus: '' },
    { type: 'lecturer', code: 'GV-YD-2023-005', name: 'TS.DS. Đỗ Quang Vinh', deg: 'Tiến sĩ', unit: 'YD', major: 'Bào chế & Công nghệ sinh dược', h: 9, orcid: '0000-0001-4432-8876', scopus: '57211829301' },
    { type: 'lecturer', code: 'GV-YD-2024-006', name: 'ThS.BS. Hoàng Thị Lan Anh', deg: 'Thạc sĩ', unit: 'YD', major: 'Y học cổ truyền Tây Bắc', h: 3, orcid: '', scopus: '' },
    { type: 'lecturer', code: 'GV-YD-2024-007', name: 'ThS.ĐD. Vũ Thị Thu Hà', deg: 'Thạc sĩ', unit: 'YD', major: 'Điều dưỡng hồi sức cấp cứu', h: 2, orcid: '', scopus: '' },
    { type: 'lecturer', code: 'GV-YD-2025-008', name: 'ThS.DS. Lương Minh Đức', deg: 'Thạc sĩ', unit: 'YD', major: 'Kiểm nghiệm thuốc & Độc chất', h: 1, orcid: '', scopus: '' },
    // NNTT (Ngôn ngữ, Luật, Truyền thông)
    { type: 'lecturer', code: 'GV-NNTT-2022-001', name: 'PGS.TS. Đinh Thị Thu Hằng', deg: 'Phó Giáo sư', unit: 'NNTT', major: 'Truyền thông đa phương tiện & Báo chí số', h: 12, orcid: '0000-0002-7741-9920', scopus: '57201928374' },
    { type: 'lecturer', code: 'GV-NNTT-2022-002', name: 'TS. Nguyễn Trọng Nghĩa', deg: 'Tiến sĩ', unit: 'NNTT', major: 'Luật kinh tế & Pháp luật thương mại số', h: 8, orcid: '0000-0003-5521-3390', scopus: '' },
    { type: 'lecturer', code: 'GV-NNTT-2023-003', name: 'TS. Lê Thị Phương Thảo', deg: 'Tiến sĩ', unit: 'NNTT', major: 'Ngôn ngữ Anh & Ngôn ngữ học ứng dụng', h: 6, orcid: '0000-0001-8832-1120', scopus: '57214492011' },
    { type: 'lecturer', code: 'GV-NNTT-2023-004', name: 'TS. Trương Văn Bình', deg: 'Tiến sĩ', unit: 'NNTT', major: 'Ngôn ngữ & Văn hóa Trung Quốc', h: 5, orcid: '', scopus: '' },
    { type: 'lecturer', code: 'GV-NNTT-2024-005', name: 'ThS. Hà Minh Ngọc', deg: 'Thạc sĩ', unit: 'NNTT', major: 'Quan hệ công chúng & Truyền thông thương hiệu', h: 2, orcid: '', scopus: '' },
    // MTUD (Thiết kế & Du lịch)
    { type: 'lecturer', code: 'GV-MTUD-2022-001', name: 'PGS.TS.KTS. Phan Minh Khôi', deg: 'Phó Giáo sư', unit: 'MTUD', major: 'Thiết kế nội thất bền vững & Kiến trúc xanh', h: 11, orcid: '0000-0002-9910-4432', scopus: '57205519283' },
    { type: 'lecturer', code: 'GV-MTUD-2022-002', name: 'TS. Vũ Thị Quỳnh Hoa', deg: 'Tiến sĩ', unit: 'MTUD', major: 'Quản trị Du lịch cộng đồng & Khách sạn sinh thái', h: 7, orcid: '0000-0003-3319-8821', scopus: '' },
    { type: 'lecturer', code: 'GV-MTUD-2023-003', name: 'ThS.NTK. Đỗ Hoàng Lâm', deg: 'Thạc sĩ', unit: 'MTUD', major: 'Thiết kế đồ họa số & Nghệ thuật thị giác', h: 3, orcid: '', scopus: '' },
    { type: 'lecturer', code: 'GV-MTUD-2024-004', name: 'ThS.NTK. Bùi Thảo My', deg: 'Thạc sĩ', unit: 'MTUD', major: 'Thiết kế thời trang thổ cẩm Tây Bắc', h: 2, orcid: '', scopus: '' },
    // Chuyên gia ngoài trường (Form F07 - có Hợp đồng & Xung đột lợi ích mật)
    { type: 'expert', code: 'CG-2022-002', name: 'GS.TS. Nguyễn Hữu Đức', deg: 'Giáo sư', org: 'Đại học Quốc gia Hà Nội', h: 32, orcid: '0000-0001-2233-4455', contract: 'HĐCG-02/2022/VHB-QLKH', coi: 'Không tham gia phản biện các đề tài có nhóm NC Vật liệu tiên tiến đồng chủ trì.' },
    { type: 'expert', code: 'CG-2023-003', name: 'PGS.TS.BS. Đỗ Tất Cường', deg: 'Phó Giáo sư', org: 'Bệnh viện Bạch Mai', h: 21, orcid: '0000-0002-3344-5566', contract: 'HĐCG-05/2023/VHB-QLKH', coi: 'Miễn trừ hội đồng chấm đề tài lâm sàng có BS nội trú liên kết BV Bạch Mai.' },
    { type: 'expert', code: 'CG-2023-004', name: 'PGS.TS. Trần Văn Hiếu', deg: 'Phó Giáo sư', org: 'Viện Hàn lâm KH&CN Việt Nam', h: 26, orcid: '0000-0003-4455-6677', contract: 'HĐCG-09/2023/VHB-QLKH', coi: 'Đang đồng hướng dẫn 01 NCS với Khoa CNTT.' },
    { type: 'expert', code: 'CG-2024-005', name: 'TS.DS. Lê Minh Quân', deg: 'Tiến sĩ', org: 'Viện Dược liệu Trung ương', h: 15, orcid: '0000-0002-6677-8899', contract: 'HĐCG-04/2024/VHB-QLKH', coi: 'Cố vấn chuyên môn dự án dược liệu Hòa Bình – không ngồi ghế Chủ tịch HĐ nghiệm thu.' },
    { type: 'expert', code: 'CG-2024-006', name: 'PGS.TS. Hoàng Văn Cường', deg: 'Phó Giáo sư', org: 'Đại học Kinh tế Quốc dân', h: 19, orcid: '0000-0001-7788-9900', contract: 'HĐCG-11/2024/VHB-QLKH', coi: 'Không có xung đột lợi ích.' },
    { type: 'expert', code: 'CG-2025-007', name: 'TS. Trương Gia Bình Minh', deg: 'Tiến sĩ', org: 'Viện Nghiên cứu AI – Tập đoàn FPT', h: 14, orcid: '0000-0003-8899-0011', contract: 'HĐCG-03/2025/VHB-QLKH', coi: 'Đại diện đơn vị tài trợ doanh nghiệp cho 02 đề tài AI Khoa CNTT.' },
    { type: 'expert', code: 'CG-2026-008', name: 'PGS.TS. Phạm Hồng Quang', deg: 'Phó Giáo sư', org: 'Học viện Báo chí và Tuyên truyền', h: 11, orcid: '0000-0002-9900-1122', contract: 'HĐCG-06/2026/VHB-QLKH', coi: 'Đồng tác giả sách chuyên khảo Truyền thông số với Khoa KHXH.' },
  ];

  const staffDocsToInsert = [];
  for (let i = 0; i < extraStaffSpecs.length; i += 1) {
    const sp = extraStaffSpecs[i];
    if (existingCodesSet.has(sp.code)) continue;
    existingCodesSet.add(sp.code);
    const uDoc = sp.unit ? unitByCode.get(sp.unit) : null;
    const slug = normalizeVietnamese(sp.name).split(/\s+/).slice(-2).join('.');
    staffDocsToInsert.push({
      personType: sp.type,
      code: sp.code,
      fullName: sp.name,
      fullNameNormalized: normalizeVietnamese(sp.name),
      gender: inferGenderFromVietnameseName(sp.name),
      email:
        sp.type === 'expert'
          ? `${slug}.${i + 1}@expert-partner.vn`
          : `${slug}.${sp.unit.toLowerCase()}@vhb.edu.vn`,
      phone: `090${String(3100000 + i * 13579).slice(0, 7)}`,
      unitId: uDoc?._id || null,
      academicDegree: sp.deg,
      major: sp.major || '',
      isInternal: sp.type !== 'expert',
      externalOrganization: sp.org || '',
      orcid: sp.orcid || '',
      scopusId: sp.scopus || '',
      hIndex: sp.h ?? null,
      contractInfo: sp.contract || '',
      conflictOfInterestNote: sp.coi || '',
      isActive: true,
    });
  }
  if (staffDocsToInsert.length > 0) {
    await Person.insertMany(staffDocsToInsert, { ordered: false });
  }

  // Tải lại danh sách Person theo Khoa & theo Mã để gắn kết chính xác 100% personId
  const allPeople = await Person.find({ deletedAt: null }).lean();
  const personByCode = new Map(allPeople.map((p) => [p.code, p]));
  const lecturersByUnit = { CNTT: [], KTQT: [], YD: [], NNTT: [], MTUD: [] };
  const studentsByUnit = { CNTT: [], KTQT: [], YD: [], NNTT: [], MTUD: [] };
  const externalExperts = [];

  for (const p of allPeople) {
    if (p.personType === 'expert' && !p.isInternal) {
      externalExperts.push(p);
      continue;
    }
    const uCode = unitById.get(String(p.unitId))?.code;
    if (!uCode || !lecturersByUnit[uCode]) continue;
    if (p.personType === 'lecturer') lecturersByUnit[uCode].push(p);
    else if (p.personType === 'student') studentsByUnit[uCode].push(p);
  }

  // Bổ sung tài khoản Demo cho các Trưởng khoa khác & Sinh viên thật trong PDF (523CNT1001 - Đinh Công Vinh)
  const demoPasswordHash = await bcrypt.hash('Vhb@12345', 10);
  const realStudentVinh = personByCode.get('523CNT1001');
  const demoAccounts = [
    {
      username: 'truongkhoa_yd',
      fullName: 'GS.TS.BS. Lê Văn Thạch (Trưởng Khoa Y – Dược)',
      role: ROLES.FACULTY_LEADER,
      unitId: unitByCode.get('YD')?._id || null,
      personId: personByCode.get('GV-YD-2022-001')?._id || null,
    },
    {
      username: 'truongkhoa_kt',
      fullName: 'PGS.TS. Nguyễn Thị Minh Phương (Trưởng Khoa Kinh tế & QTKD)',
      role: ROLES.FACULTY_LEADER,
      unitId: unitByCode.get('KTQT')?._id || null,
      personId: personByCode.get('GV-KTQT-2022-003')?._id || null,
    },
    {
      username: 'truongkhoa_nn',
      fullName: 'PGS.TS. Đinh Thị Thu Hằng (Trưởng Khoa Ngoại ngữ & Truyền thông)',
      role: ROLES.FACULTY_LEADER,
      unitId: unitByCode.get('NNTT')?._id || null,
      personId: personByCode.get('GV-NNTT-2022-001')?._id || null,
    },
    {
      username: 'truongkhoa_mt',
      fullName: 'PGS.TS.KTS. Phan Minh Khôi (Trưởng Khoa Mỹ thuật Ứng dụng & Du lịch)',
      role: ROLES.FACULTY_LEADER,
      unitId: unitByCode.get('MTUD')?._id || null,
      personId: personByCode.get('GV-MTUD-2022-001')?._id || null,
    },
    {
      username: 'giangvien_yd',
      fullName: 'PGS.TS.DS. Nguyễn Thị Hồng Vân',
      role: ROLES.LECTURER,
      unitId: unitByCode.get('YD')?._id || null,
      personId: personByCode.get('GV-YD-2022-002')?._id || null,
    },
    ...(realStudentVinh
      ? [
          {
            username: '523cnt1001',
            fullName: realStudentVinh.fullName,
            role: ROLES.STUDENT,
            unitId: realStudentVinh.unitId,
            personId: realStudentVinh._id,
          },
        ]
      : []),
  ];

  for (const acc of demoAccounts) {
    const exists = await User.exists({ username: acc.username });
    if (!exists) {
      await User.create({
        ...acc,
        passwordHash: demoPasswordHash,
        isActive: true,
      });
    }
  }

  // ==================== 4. VĂN BẢN QUẢN LÝ KHCN 4 CẤP ĐẦY ĐỦ 5 NĂM (2022–2026 · M10) ====================
  if (!alreadySeeded) {
    const existingDocCodes = new Set(
      (await OfficialDocument.find({}).select('code').lean()).map((d) => d.code)
    );
    const fiveYearDocs = [
      // NĂM 2022
      { code: 'VB-NN-2022-001', num: '13/2022/NĐ-CP', title: 'Nghị định quy định về hoạt động khoa học và công nghệ trong cơ sở giáo dục đại học', level: 'nha_nuoc', cat: 'nghi_dinh', agency: 'Chính phủ nước CHXHCN Việt Nam', signer: 'Thủ tướng Chính phủ', date: '2022-02-15', eff: '2022-04-01', exp: '2025-12-31', status: 'bi_thay_the', rep: 'Đã được sửa đổi, bổ sung bởi Nghị định 48/2025/NĐ-CP về tự chủ KHCN đại học.' },
      { code: 'VB-BO-2022-002', num: '08/2022/TT-BGDĐT', title: 'Thông tư ban hành Quy chế tổ chức và quản lý nghiên cứu khoa học của sinh viên các trường đại học', level: 'bo', cat: 'thong_tu', agency: 'Bộ Giáo dục và Đào tạo', signer: 'Bộ trưởng Bộ GD&ĐT', date: '2022-05-10', eff: '2022-07-01', status: 'con_hieu_luc' },
      { code: 'VB-TRG-2022-003', num: '42/QĐ-VHB', title: 'Quyết định ban hành Quy chế quản lý nhiệm vụ KHCN và định mức giờ chuẩn NCKH giai đoạn 2022–2024', level: 'truong', cat: 'quy_che', agency: 'Trường Đại học Victoria Hòa Bình', signer: 'Hiệu trưởng', date: '2022-08-20', eff: '2022-09-01', exp: '2024-08-31', status: 'bi_thay_the', rep: 'Thay thế bởi Quyết định 105/QĐ-VHB ngày 05/09/2026.' },
      { code: 'VB-PHG-2022-004', num: '12/HD-QLKH', title: 'Hướng dẫn lập hồ sơ thuyết minh và dự toán kinh phí đề tài KHCN cấp Trường năm học 2022–2023', level: 'phong', cat: 'huong_dan', agency: 'Phòng Quản lý Khoa học và Xuất bản', signer: 'Trưởng phòng QLKH&XB', date: '2022-09-12', eff: '2022-09-12', exp: '2023-06-30', status: 'het_hieu_luc' },
      { code: 'VB-TRG-2022-005', num: '118/QĐ-VHB', title: 'Quyết định phê duyệt danh mục 15 đề tài NCKH Giảng viên và 18 đề tài NCKH Sinh viên năm học 2022–2023', level: 'truong', cat: 'quyet_dinh', agency: 'Trường Đại học Victoria Hòa Bình', signer: 'Hiệu trưởng', date: '2022-10-18', eff: '2022-10-18', exp: '2023-08-30', status: 'het_hieu_luc' },
      { code: 'VB-PHG-2022-006', num: '29/TB-QLKH', title: 'Thông báo thu nhận bài báo Kỷ yếu Hội nghị Khoa học Trẻ ĐH Victoria Hòa Bình lần thứ I – 2022', level: 'phong', cat: 'thong_bao', agency: 'Phòng Quản lý Khoa học và Xuất bản', signer: 'Trưởng phòng QLKH&XB', date: '2022-11-05', eff: '2022-11-05', exp: '2022-12-30', status: 'het_hieu_luc' },
      // NĂM 2023
      { code: 'VB-NN-2023-001', num: '07/2023/QH15-SHTT', title: 'Văn bản hợp nhất Luật Sở hữu trí tuệ hướng dẫn đăng ký sáng chế, giải pháp hữu ích và quyền tác giả', level: 'nha_nuoc', cat: 'khac', agency: 'Quốc hội nước CHXHCN Việt Nam', signer: 'Chủ tịch Quốc hội', date: '2023-01-18', eff: '2023-03-01', status: 'con_hieu_luc' },
      { code: 'VB-BO-2023-002', num: '03/2023/TT-BTC', title: 'Thông tư quy định lập dự toán, quản lý sử dụng và quyết toán kinh phí ngân sách nhà nước thực hiện nhiệm vụ KHCN', level: 'bo', cat: 'thong_tu', agency: 'Bộ Tài chính', signer: 'Thứ trưởng Bộ Tài chính', date: '2023-03-14', eff: '2023-05-01', status: 'con_hieu_luc' },
      { code: 'VB-TRG-2023-003', num: '65/QĐ-VHB', title: 'Quyết định quy định chính sách khen thưởng công bố quốc tế Scopus / Web of Science và văn bằng SHTT', level: 'truong', cat: 'quy_che', agency: 'Trường Đại học Victoria Hòa Bình', signer: 'Hiệu trưởng', date: '2023-04-22', eff: '2023-05-01', status: 'con_hieu_luc' },
      { code: 'VB-PHG-2023-004', num: '19/CV-QLKH', title: 'Công văn đôn đốc nộp báo cáo giữa kỳ và đối chiếu chứng từ tạm ứng đợt 1 đề tài cấp Trường 2022–2023', level: 'phong', cat: 'cong_van', agency: 'Phòng Quản lý Khoa học và Xuất bản', signer: 'Trưởng phòng QLKH&XB', date: '2023-05-15', eff: '2023-05-15', exp: '2023-08-31', status: 'het_hieu_luc' },
      { code: 'VB-TRG-2023-005', num: '142/QĐ-VHB', title: 'Quyết định thành lập các Nhóm nghiên cứu mạnh và Nhóm nghiên cứu tiềm năng giai đoạn 2023–2028', level: 'truong', cat: 'quyet_dinh', agency: 'Trường Đại học Victoria Hòa Bình', signer: 'Hiệu trưởng', date: '2023-09-10', eff: '2023-09-10', status: 'con_hieu_luc' },
      { code: 'VB-PHG-2023-006', num: '35/HD-QLKH', title: 'Hướng dẫn quy trình thẩm định đạo đức nghiên cứu y sinh học đối với đề tài Khoa Y – Dược', level: 'phong', cat: 'huong_dan', agency: 'Phòng Quản lý Khoa học và Xuất bản', signer: 'Trưởng phòng QLKH&XB', date: '2023-10-12', eff: '2023-10-15', status: 'con_hieu_luc' },
      // NĂM 2024
      { code: 'VB-NN-2024-001', num: '30/2020-VBHN-VPCP', title: 'Hướng dẫn chuẩn thể thức văn bản hành chính và báo cáo thống kê KHCN theo Nghị định 30/2020/NĐ-CP', level: 'nha_nuoc', cat: 'nghi_dinh', agency: 'Chính phủ nước CHXHCN Việt Nam', signer: 'Thủ tướng Chính phủ', date: '2024-01-20', eff: '2024-01-20', status: 'con_hieu_luc' },
      { code: 'VB-BO-2024-002', num: '11/2024/TT-BKHCN', title: 'Thông tư quy định quản lý nhiệm vụ khoa học và công nghệ cấp Bộ, cấp Tỉnh và chuyển giao công nghệ địa phương', level: 'bo', cat: 'thong_tu', agency: 'Bộ Khoa học và Công nghệ', signer: 'Bộ trưởng Bộ KH&CN', date: '2024-03-28', eff: '2024-05-15', status: 'con_hieu_luc' },
      { code: 'VB-TRG-2024-003', num: '79/QĐ-VHB', title: 'Quyết định ban hành Quy định biên soạn, thẩm định và xuất bản Giáo trình, Học liệu số ĐH Victoria Hòa Bình', level: 'truong', cat: 'quy_che', agency: 'Trường Đại học Victoria Hòa Bình', signer: 'Hiệu trưởng', date: '2024-06-05', eff: '2024-06-15', status: 'con_hieu_luc' },
      { code: 'VB-PHG-2024-004', num: '24/TB-QLKH', title: 'Thông báo phát động Cuộc thi Sinh viên Nghiên cứu Khoa học & Khởi nghiệp Đổi mới Sáng tạo VHB Startup 2024', level: 'phong', cat: 'thong_bao', agency: 'Phòng Quản lý Khoa học và Xuất bản', signer: 'Trưởng phòng QLKH&XB', date: '2024-09-05', eff: '2024-09-05', exp: '2025-05-30', status: 'het_hieu_luc' },
      { code: 'VB-TRG-2024-005', num: '188/QĐ-VHB', title: 'Quyết định giao nhiệm vụ và dự toán kinh phí NCKH năm học 2024–2025 cho 05 Khoa chuyên môn', level: 'truong', cat: 'quyet_dinh', agency: 'Trường Đại học Victoria Hòa Bình', signer: 'Hiệu trưởng', date: '2024-10-10', eff: '2024-10-10', status: 'con_hieu_luc' },
      { code: 'VB-BO-2024-006', num: '2290/CV-BGDĐT-KHCNMT', title: 'Công văn hướng dẫn xét Giải thưởng Khoa học và Công nghệ dành cho giảng viên trẻ và sinh viên đại học', level: 'bo', cat: 'cong_van', agency: 'Bộ Giáo dục và Đào tạo', signer: 'Vụ trưởng Vụ KHCN&MT', date: '2024-11-12', eff: '2024-11-12', exp: '2025-04-30', status: 'het_hieu_luc' },
      // NĂM 2025
      { code: 'VB-NN-2025-001', num: '48/2025/NĐ-CP', title: 'Nghị định về cơ chế tự chủ tài chính, khoán chi đến sản phẩm cuối cùng và thương mại hóa kết quả KHCN&ĐMST', level: 'nha_nuoc', cat: 'nghi_dinh', agency: 'Chính phủ nước CHXHCN Việt Nam', signer: 'Thủ tướng Chính phủ', date: '2025-02-25', eff: '2025-04-15', status: 'con_hieu_luc' },
      { code: 'VB-BO-2025-002', num: '14/2025/TT-BYT', title: 'Thông tư hướng dẫn thử nghiệm lâm sàng, nghiên cứu dược liệu cổ truyền và an toàn người bệnh trong cơ sở đào tạo Y Dược', level: 'bo', cat: 'thong_tu', agency: 'Bộ Y tế', signer: 'Bộ trưởng Bộ Y tế', date: '2025-04-18', eff: '2025-06-01', status: 'con_hieu_luc' },
      { code: 'VB-TRG-2025-003', num: '96/QĐ-VHB', title: 'Quyết định áp dụng quy trình giải ngân điện tử xác nhận đối soát 2 phía giữa Phòng QLKH&XB và Chủ nhiệm đề tài', level: 'truong', cat: 'quyet_dinh', agency: 'Trường Đại học Victoria Hòa Bình', signer: 'Hiệu trưởng', date: '2025-07-01', eff: '2025-07-15', status: 'con_hieu_luc' },
      { code: 'VB-PHG-2025-004', num: '31/HD-QLKH', title: 'Hướng dẫn số hóa tệp minh chứng KHCN và chuẩn hóa liên kết lưu trữ đám mây (Google Drive / OneDrive)', level: 'phong', cat: 'huong_dan', agency: 'Phòng Quản lý Khoa học và Xuất bản', signer: 'Trưởng phòng QLKH&XB', date: '2025-08-22', eff: '2025-09-01', status: 'con_hieu_luc' },
      { code: 'VB-PHG-2025-005', num: '48/TB-QLKH', title: 'Thông báo kế hoạch chốt khối lượng giờ chuẩn NCKH giảng viên toàn trường năm học 2024–2025', level: 'phong', cat: 'thong_bao', agency: 'Phòng Quản lý Khoa học và Xuất bản', signer: 'Trưởng phòng QLKH&XB', date: '2025-06-10', eff: '2025-06-10', exp: '2025-07-31', status: 'het_hieu_luc' },
      // NĂM 2026 & VĂN BẢN CHƯA HIỆU LỰC (ÁP DỤNG TỪ 2027)
      { code: 'VB-NN-2026-001', num: '57/2026/NQ-CP', title: 'Nghị quyết Chính phủ về đột phá phát triển khoa học, công nghệ, đổi mới sáng tạo và chuyển đổi số quốc gia trong giáo dục đại học', level: 'nha_nuoc', cat: 'khac', agency: 'Chính phủ nước CHXHCN Việt Nam', signer: 'Thủ tướng Chính phủ', date: '2026-01-15', eff: '2026-01-15', status: 'con_hieu_luc' },
      { code: 'VB-BO-2026-002', num: '09/2026/TT-BGDĐT', title: 'Thông tư quy định chuẩn cơ sở dữ liệu KHCN đại học và kết nối liên thông hồ sơ lý lịch khoa học giảng viên (ORCID/Scopus)', level: 'bo', cat: 'thong_tu', agency: 'Bộ Giáo dục và Đào tạo', signer: 'Bộ trưởng Bộ GD&ĐT', date: '2026-03-20', eff: '2026-05-01', status: 'con_hieu_luc' },
      { code: 'VB-TRG-2026-003', num: '210/QĐ-VHB', title: 'Quyết định giao chỉ tiêu công bố quốc tế và đề tài NCKH Sinh viên năm học 2026–2027 cho 05 Khoa', level: 'truong', cat: 'quyet_dinh', agency: 'Trường Đại học Victoria Hòa Bình', signer: 'Hiệu trưởng', date: '2026-09-15', eff: '2026-09-15', status: 'con_hieu_luc' },
      { code: 'VB-PHG-2026-004', num: '55/TB-QLKH', title: 'Thông báo lịch họp Hội đồng đánh giá nghiệm thu đề tài KHCN đợt 1 năm học 2026–2027 và rà soát xung đột lợi ích', level: 'phong', cat: 'thong_bao', agency: 'Phòng Quản lý Khoa học và Xuất bản', signer: 'Trưởng phòng QLKH&XB', date: '2026-11-28', eff: '2026-11-28', status: 'con_hieu_luc' },
      { code: 'VB-PHG-2026-005', num: '62/CV-QLKH', title: 'Công văn rà soát hoàn thiện hồ sơ sinh viên tham gia NCKH (bổ sung ảnh thẻ, SĐT và số CCCD chuẩn trên hệ thống)', level: 'phong', cat: 'cong_van', agency: 'Phòng Quản lý Khoa học và Xuất bản', signer: 'Trưởng phòng QLKH&XB', date: '2026-12-10', eff: '2026-12-10', status: 'con_hieu_luc' },
      { code: 'VB-TRG-2026-006', num: '245/QĐ-VHB', title: 'Quyết định ban hành Khung tài trợ Quỹ Ươm tạo Khởi nghiệp Sinh viên VHB giai đoạn 2027–2030 (Áp dụng từ học kỳ II)', level: 'truong', cat: 'quy_che', agency: 'Trường Đại học Victoria Hòa Bình', signer: 'Hiệu trưởng', date: '2026-12-26', eff: '2027-03-01', status: 'chua_hieu_luc' },
      { code: 'VB-BO-2026-007', num: '32/2026/TT-BKHCN', title: 'Thông tư hướng dẫn định giá tài sản trí tuệ và phân chia bản quyền phần mềm AI trong trường đại học (Hiệu lực từ 01/04/2027)', level: 'bo', cat: 'thong_tu', agency: 'Bộ Khoa học và Công nghệ', signer: 'Bộ trưởng Bộ KH&CN', date: '2026-12-22', eff: '2027-04-01', status: 'chua_hieu_luc' },
    ];

    const docsToInsert = fiveYearDocs
      .filter((d) => !existingDocCodes.has(d.code))
      .map((d) => ({
        code: d.code,
        documentNumber: d.num,
        title: d.title,
        titleNormalized: normalizeVietnamese(d.title),
        issuingLevel: d.level,
        documentCategory: d.cat,
        issuingAgency: d.agency,
        signerName: d.signer,
        issuedDate: new Date(`${d.date}T00:00:00.000Z`),
        issueYear: Number(d.date.slice(0, 4)),
        effectiveDate: d.eff ? new Date(`${d.eff}T00:00:00.000Z`) : null,
        expirationDate: d.exp ? new Date(`${d.exp}T00:00:00.000Z`) : null,
        status: d.status,
        replacedByNote: d.rep || '',
      }));

    if (docsToInsert.length > 0) {
      await OfficialDocument.insertMany(docsToInsert, { ordered: false });
      console.log(`[Seed 5Y] Đã khởi tạo ${docsToInsert.length} văn bản quản lý KHCN 4 cấp suốt 5 năm (2022–2026).`);
    }
  }

  // Helper tạo snapshot nhân sự chuẩn
  const snapPerson = (p, role) => ({
    personId: p._id,
    code: p.code,
    fullName: p.fullName,
    academicDegree: p.academicDegree || '',
    unitName: unitById.get(String(p.unitId))?.name || p.externalOrganization || '',
    email: p.email || '',
    phone: p.phone || '',
    role,
  });

  const snapStudent = (p, role) => ({
    personId: p._id,
    code: p.code,
    fullName: p.fullName,
    studentClass: p.studentClass || '',
    cohort: p.cohort || '',
    email: p.email || '',
    phone: p.phone || '',
    role,
  });

  // ==================== 5. ĐỀ TÀI & NHIỆM VỤ GIẢNG VIÊN 5 NĂM (2022-2023 -> 2026-2027 · M04) ====================
  const PROJECT_THEMES_BY_UNIT = {
    CNTT: [
      'Nghiên cứu xây dựng mô hình ngôn ngữ lớn tiếng Việt hỗ trợ tư vấn học vụ thông minh tại ĐH Victoria Hòa Bình',
      'Phát triển hệ thống thị giác máy tính nhận diện biển số và chẩn đoán lỗi động cơ xe điện thông minh',
      'Ứng dụng chuỗi khối (Blockchain) trong xác thực văn bằng số và hồ sơ năng lực nghiên cứu khoa học',
      'Nghiên cứu kiến trúc Zero-Trust bảo mật hạ tầng trung tâm dữ liệu đại học số vùng Tây Bắc',
      'Xây dựng nền tảng thực tế ảo tăng cường (AR/VR) mô phỏng di sản văn hóa Mường Hòa Bình',
      'Tối ưu hóa thuật toán học sâu phân tích ảnh viễn thám cảnh báo sớm sạt lở đất miền núi Hòa Bình',
      'Thiết kế hệ thống điều khiển pin thông minh (BMS) cho ô tô hybrid hoạt động ở địa hình đèo dốc',
      'Phát triển khung kiểm thử bảo mật tự động cho các ứng dụng chuyển đổi số giáo dục đại học',
      'Nghiên cứu mạng cảm biến IoT băng thông hẹp giám sát chất lượng nguồn nước hồ Hòa Bình',
      'Xây dựng kho dữ liệu mở đa phương tiện phục vụ đào tạo thiết kế số và truyền thông tương tác',
    ],
    KTQT: [
      'Nghiên cứu chuỗi cung ứng logistics xanh cho nông sản chủ lực tỉnh Hòa Bình kết nối vùng Thủ đô',
      'Đánh giá tác động của chuyển đổi số kế toán và hóa đơn điện tử tới doanh nghiệp vừa và nhỏ vùng Tây Bắc',
      'Phát triển mô hình tài chính toàn diện và tín dụng vi mô xanh hỗ trợ hộ kinh doanh du lịch cộng đồng',
      'Ứng dụng phân tích dữ liệu lớn hành vi người tiêu dùng trên sàn thương mại điện tử xuyên biên giới',
      'Xây dựng bộ chỉ số quản trị ESG và phát triển bền vững cho các doanh nghiệp sản xuất tại Hòa Bình',
      'Nghiên cứu năng lực khởi nghiệp đổi mới sáng tạo của sinh viên khối ngành Kinh tế trong kỷ nguyên AI',
      'Tối ưu hóa chi phí vận tải đa phương thức và kho bãi thông minh tại hành lang kinh tế Tây Bắc',
      'Giải pháp nâng cao năng lực cạnh tranh thương hiệu đặc sản OCOP tỉnh Hòa Bình trên nền tảng số',
      'Phân tích rủi ro tín dụng ngân hàng thương mại bằng mô hình học máy kết hợp kinh tế lượng',
      'Hoàn thiện cơ chế kiểm soát nội bộ và kế toán quản trị chi phí tại các đơn vị sự nghiệp tự chủ',
    ],
    YD: [
      'Nghiên cứu sàng lọc hoạt chất kháng viêm và bảo vệ gan từ cây xạ đen và dược liệu bản địa Hòa Bình',
      'Đánh giá hiệu quả phác đồ kết hợp Y học cổ truyền và vật lý trị liệu trong phục hồi chức năng sau đột quỵ',
      'Nghiên cứu thực trạng sử dụng kháng sinh hợp lý và vai trò dược lâm sàng tại các bệnh viện tuyến tỉnh',
      'Xây dựng mô hình chăm sóc điều dưỡng toàn diện người cao tuổi mắc bệnh mạn tính không lây tại cộng đồng',
      'Tiêu chuẩn hóa quy trình chiết xuất và bào chế viên nang cứng từ bài thuốc cổ phương dân tộc Mường',
      'Khảo sát tương tác thuốc bất lợi trên bệnh nhân đa bệnh lý điều trị ngoại trú bằng phần mềm cảnh báo sớm',
      'Đánh giá năng lực thực hành lâm sàng dựa trên mô phỏng của sinh viên Y khoa và Điều dưỡng liên thông',
      'Nghiên cứu độc tính cấp, bán trường diễn và tác dụng hạ đường huyết của cao chiết dây thìa canh Tây Bắc',
      'Ứng dụng trí tuệ nhân tạo hỗ trợ đọc ảnh X-quang ngực sàng lọc bệnh lý hô hấp tại tuyến y tế cơ sở',
      'Nghiên cứu kiểm soát nhiễm khuẩn bệnh viện và tuân thủ quy trình vô khuẩn của điều dưỡng viên',
    ],
    NNTT: [
      'Hoàn thiện pháp luật bảo vệ dữ liệu cá nhân và quyền riêng tư trong giao dịch thương mại điện tử tại Việt Nam',
      'Nghiên cứu chiến lược truyền thông đa phương tiện quảng bá văn hóa bản địa Hòa Bình tới thế hệ Gen Z',
      'Ứng dụng công nghệ AI trong giảng dạy biên – phiên dịch tiếng Anh và tiếng Trung chuyên ngành du lịch',
      'Pháp luật về giải quyết tranh chấp hợp đồng thương mại trực tuyến bằng trọng tài và hòa giải điện tử',
      'Khảo sát năng lực giao tiếp liên văn hóa Việt – Trung trong hoạt động xuất nhập khẩu và du lịch biên mậu',
      'Quản trị khủng hoảng truyền thông trên mạng xã hội cho các cơ sở giáo dục đại học và tổ chức công',
      'Xây dựng học liệu từ vựng chuyên ngành Y – Dược song ngữ Anh – Việt hỗ trợ đọc hiểu tài liệu quốc tế',
      'Nghiên cứu khung pháp lý về quyền tác giả đối với tác phẩm báo chí và nghệ thuật do AI hỗ trợ tạo sinh',
    ],
    MTUD: [
      'Nghiên cứu ứng dụng họa tiết thổ cẩm dân tộc Mường và Thái trong thiết kế thời trang đương đại bền vững',
      'Thiết kế không gian nội thất nghỉ dưỡng sinh thái sử dụng vật liệu tre, gỗ tái chế bản địa vùng Tây Bắc',
      'Xây dựng hệ thống nhận diện thương hiệu số và bản đồ tương tác cho các điểm du lịch cộng đồng Mai Châu',
      'Phát triển mô hình quản trị chất lượng dịch vụ khách sạn xanh (Green Hotel) tiêu chuẩn ASEAN tại Hòa Bình',
      'Nghiên cứu ngôn ngữ đồ họa chuyển động (Motion Graphics) trong truyền thông bảo tồn di sản văn hóa phi vật thể',
      'Giải pháp phát triển sản phẩm du lịch chăm sóc sức khỏe (Wellness Tourism) kết hợp dược liệu cổ truyền',
      'Ứng dụng công nghệ in 3D và vật liệu sinh học trong thiết kế đồ nội thất mô-đun thông minh cho đô thị trẻ',
    ],
  };

  const existingProjCodes = new Set(
    (await Project.find({}).select('code').lean()).map((p) => p.code)
  );
  const projectLevels = ['Cấp Trường', 'Cấp Trường', 'Cấp Bộ/Tỉnh', 'Cấp Quốc gia', 'Hợp tác Doanh nghiệp'];
  const councilScores = [94, 85, 76, 62, 44]; // Đủ 5 mức: Xuất sắc, Giỏi, Khá, Trung bình, Không đạt

  const newProjects = [];
  const unitKeys = ['CNTT', 'KTQT', 'YD', 'NNTT', 'MTUD'];
  let pGlobalIdx = 0;

  for (const uCode of unitKeys) {
    const uDoc = unitByCode.get(uCode);
    const lecs = lecturersByUnit[uCode];
    const stus = studentsByUnit[uCode];
    const themes = PROJECT_THEMES_BY_UNIT[uCode] || [];
    if (!uDoc || lecs.length === 0) continue;

    for (let tIdx = 0; tIdx < themes.length; tIdx += 1) {
      pGlobalIdx += 1;
      const ayObj = ACADEMIC_YEARS_5Y[tIdx % ACADEMIC_YEARS_5Y.length];
      const isTask = tIdx % 4 === 3;
      const prefix = isTask ? 'NV' : 'DT';
      const code = `${prefix}-${uCode}-${ayObj.year}-${String(10 + tIdx).padStart(3, '0')}`;
      if (existingProjCodes.has(code)) continue;
      existingProjCodes.add(code);

      // Phân bố đủ tất cả trạng thái theo năm học thực tế
      let status = 'da_nghiem_thu';
      if (ayObj.year === 2026) {
        const sPool = ['dang_thuc_hien', 'da_nghiem_thu', 'thuyet_minh', 'de_xuat', 'dang_thuc_hien'];
        status = sPool[tIdx % sPool.length];
      } else if (ayObj.year === 2025) {
        const sPool = ['da_nghiem_thu', 'dang_thuc_hien', 'tam_dung', 'da_nghiem_thu'];
        status = sPool[tIdx % sPool.length];
      } else if (tIdx === themes.length - 1 && uCode === 'KTQT') {
        status = 'huy_bo';
      }

      const leader = lecs[tIdx % lecs.length];
      const coLec = lecs[(tIdx + 1) % lecs.length];
      const members = [snapPerson(leader, 'chu_nhiem')];
      if (coLec && String(coLec._id) !== String(leader._id)) {
        members.push(snapPerson(coLec, tIdx % 2 === 0 ? 'thu_ky' : 'thanh_vien_chinh'));
      }
      // 40% đề tài Giảng viên có Sinh viên thực tế trong danh sách 1.364 SV tham gia trợ lý nghiên cứu
      if (stus.length > 0 && tIdx % 2 === 0) {
        const assistantStu = stus[(tIdx * 7) % stus.length];
        members.push({
          personId: assistantStu._id,
          code: assistantStu.code,
          fullName: assistantStu.fullName,
          academicDegree: '',
          unitName: uDoc.name,
          email: assistantStu.email,
          phone: assistantStu.phone,
          role: 'thanh_vien',
        });
      }

      const level = projectLevels[(pGlobalIdx + tIdx) % projectLevels.length];
      const isZeroBudget = pGlobalIdx % 11 === 0;
      const baseBudget =
        isZeroBudget
          ? 0
          : level === 'Cấp Quốc gia'
            ? 320_000_000
            : level === 'Cấp Bộ/Tỉnh'
              ? 120_000_000
              : level === 'Hợp tác Doanh nghiệp'
                ? 85_000_000
                : 35_000_000 + (tIdx % 4) * 10_000_000;

      // Xây dựng các trường hợp hạn nghiệm thu: Đúng hạn, Sắp đến hạn (< 30 ngày), Quá hạn (< hôm nay mà vẫn dang_thuc_hien)
      let startDate = new Date(`${ayObj.year}-09-15T00:00:00.000Z`);
      let endDate = new Date(`${ayObj.endYear}-06-25T00:00:00.000Z`);
      if (status === 'dang_thuc_hien') {
        if (pGlobalIdx % 3 === 0) {
          // Quá hạn nghiệm thu (Overdue)
          endDate = new Date(Date.now() - (8 + (pGlobalIdx % 20)) * 24 * 3600 * 1000);
        } else if (pGlobalIdx % 3 === 1) {
          // Sắp đến hạn trong vòng 5–24 ngày tới (Due soon)
          endDate = new Date(Date.now() + (6 + (pGlobalIdx % 18)) * 24 * 3600 * 1000);
        } else {
          endDate = new Date('2027-05-30T00:00:00.000Z');
        }
      }

      let councilEvaluation = {};
      if (status === 'da_nghiem_thu') {
        const score = councilScores[(pGlobalIdx + tIdx) % councilScores.length];
        const grade = suggestEvaluationGrade(score, 'project');
        const reviewer1 = lecs[(tIdx + 2) % lecs.length] || leader;
        const extExpert = externalExperts[pGlobalIdx % Math.max(1, externalExperts.length)];
        // Cố tình tạo 2 trường hợp cảnh báo trùng thành viên hội đồng (UC11) để kiểm thử
        const intentionalConflict = pGlobalIdx === 4 || pGlobalIdx === 21;
        const chairPerson = intentionalConflict ? leader : reviewer1;

        councilEvaluation = {
          decisionNumber: `${110 + pGlobalIdx}/QĐ-HĐNT-${ayObj.endYear}`,
          evaluationDate: new Date(`${ayObj.endYear}-06-18T00:00:00.000Z`),
          members: [
            snapPerson(chairPerson, 'chu_tich'),
            ...(extExpert ? [snapPerson(extExpert, 'phan_bien_1')] : []),
          ],
          averageScore: score,
          gradeCode: grade?.code || 'tot',
          gradeLabel: grade?.label || 'Giỏi',
          comments:
            score < 50
              ? 'Hội đồng đánh giá hồ sơ chưa hoàn thành đủ sản phẩm cam kết, đề nghị không nghiệm thu.'
              : 'Hồ sơ nghiệm thu đầy đủ minh chứng, báo cáo tổng kết có giá trị khoa học và thực tiễn cao.',
          hasConflictWarning: intentionalConflict,
        };
      }

      const isSoftDeleted = pGlobalIdx === 39; // 01 đề tài xóa mềm mẫu để Admin test khôi phục UC07

      newProjects.push({
        code,
        recordCategory: isTask ? 'nhiem_vu' : 'de_tai',
        titleVi: themes[tIdx],
        titleNormalized: normalizeVietnamese(themes[tIdx]),
        titleEn: `VHB Scientific Research Project ${code}`,
        level,
        status,
        field: UNIT_RESEARCH_FIELD[uCode],
        researchTypes: tIdx % 3 === 0 ? ['co_ban', 'ung_dung'] : tIdx % 2 === 0 ? ['trien_khai'] : ['ung_dung'],
        academicYear: ayObj.ay,
        startDate,
        endDate,
        unitId: uDoc._id,
        members,
        leaderNameNormalized: normalizeVietnamese(leader.fullName),
        councilEvaluation,
        outputs: {
          scientific: { enabled: true, description: '01 bài báo khoa học chuyên ngành & Báo cáo tổng kết' },
          training: { enabled: tIdx % 2 === 0, description: 'Hỗ trợ hướng dẫn nhóm sinh viên NCKH cùng Khoa' },
          application: { enabled: true, description: 'Quy trình / Phần mềm ứng dụng thực tế tại Trường ĐH Victoria Hòa Bình' },
        },
        budget: baseBudget,
        paymentStatus: baseBudget === 0 ? 'khong_kinh_phi' : 'chua_chi',
        summary: `Đề tài triển khai trong năm học ${ayObj.ay} tại ${uDoc.name}, tập trung giải quyết bài toán thực tiễn của nhà trường và địa phương tỉnh Hòa Bình.`,
        keywords: `${uCode}, NCKH VHB, ${ayObj.ay}, đổi mới sáng tạo`,
        deletedAt: isSoftDeleted ? new Date('2026-12-01T08:00:00.000Z') : null,
      });
    }
  }

  if (newProjects.length > 0) {
    await Project.insertMany(newProjects, { ordered: false });
    console.log(`[Seed 5Y] Đã khởi tạo ${newProjects.length} Đề tài & Nhiệm vụ KHCN Giảng viên trong 5 năm.`);
  }

  // ==================== 6. ĐỀ TÀI NCKH & KHỞI NGHIỆP SINH VIÊN 5 NĂM (M05 · GẮN SINH VIÊN THẬT TỪ PDF) ====================
  const STUDENT_PROJECT_TEMPLATES = [
    // CNTT / DPT / KOT
    { major: 'Công nghệ thông tin', type: 'de_tai_nckh', title: 'Ứng dụng trợ lý ảo AI hỏi đáp quy chế đào tạo và nghiên cứu khoa học cho sinh viên VHB' },
    { major: 'Công nghệ thông tin', type: 'khoi_nghiep', title: 'Nền tảng kết nối gia sư công nghệ và thực tập dự án số cho sinh viên khu vực Tây Bắc' },
    { major: 'Công nghệ thông tin', type: 'de_tai_nckh', title: 'Hệ thống điểm danh khuôn mặt thời gian thực tích hợp cảnh báo vắng học sớm trên thiết bị biên' },
    { major: 'Công nghệ thông tin', type: 'de_tai_nckh', title: 'Phát triển ứng dụng di động nhận diện sâu bệnh lá cam Cao Phong Hòa Bình bằng mạng CNN' },
    { major: 'Công nghệ thông tin', type: 'khac', title: 'Xây dựng bộ công cụ mã nguồn mở kiểm thử hiệu năng API cho câu lạc bộ lập trình sinh viên VHB' },
    { major: 'Công nghệ đa phương tiện', type: 'de_tai_nckh', title: 'Thiết kế trải nghiệm tham quan ảo 360 độ Bảo tàng Không gian Văn hóa Mường bằng WebXR' },
    { major: 'Công nghệ đa phương tiện', type: 'khoi_nghiep', title: 'Studio sản xuất video hoạt hình 3D giáo dục kỹ năng sống cho trẻ em vùng cao' },
    { major: 'Kỹ thuật ô tô', type: 'de_tai_nckh', title: 'Nghiên cứu chế tạo mô hình hệ thống phanh tái sinh năng lượng trên ô tô điện thực hành' },
    { major: 'Kỹ thuật ô tô', type: 'de_tai_nckh', title: 'Thiết kế thiết bị đọc mã lỗi OBD-II không dây cảnh báo an toàn kỹ thuật xe khách đường đèo' },
    { major: 'Kỹ thuật ô tô', type: 'khoi_nghiep', title: 'Dịch vụ trạm bảo dưỡng lưu động và cứu hộ xe máy điện thông minh cho sinh viên' },
    // YD (Y khoa, YHCT, Dược học, Điều dưỡng)
    { major: 'Y khoa', type: 'de_tai_nckh', title: 'Khảo sát tỷ lệ rối loạn giấc ngủ, căng thẳng học tập và các yếu tố liên quan ở sinh viên khối ngành sức khỏe' },
    { major: 'Y khoa', type: 'de_tai_nckh', title: 'Đánh giá kiến thức, thái độ và thực hành sơ cấp cứu ban đầu tai nạn giao thông của sinh viên năm thứ nhất' },
    { major: 'Y khoa', type: 'de_tai_nckh', title: 'Nghiên cứu đặc điểm huyết áp và chỉ số khối cơ thể BMI ở người trưởng thành tại xã vùng cao tỉnh Hòa Bình' },
    { major: 'Y khoa', type: 'khac', title: 'Sổ tay số hướng dẫn truyền thông phòng chống sốt xuất huyết và bệnh truyền nhiễm mùa hè tại cộng đồng' },
    { major: 'Y học cổ truyền', type: 'de_tai_nckh', title: 'Khảo sát kinh nghiệm sử dụng bài thuốc tắm thảo dược cổ truyền phục hồi sức khỏe của đồng bào dân tộc Dao Hòa Bình' },
    { major: 'Y học cổ truyền', type: 'khoi_nghiep', title: 'Dự án khởi nghiệp túi chườm thảo dược ngải cứu – gừng núi Tây Bắc hỗ trợ giảm đau mỏi vai gáy' },
    { major: 'Y học cổ truyền', type: 'de_tai_nckh', title: 'Đánh giá hiệu quả xoa bóp bấm huyệt kết hợp dưỡng sinh trên hội chứng cổ vai cánh tay ở nhân viên văn phòng' },
    { major: 'Dược học', type: 'de_tai_nckh', title: 'Nghiên cứu bào chế trà hòa tan hỗ trợ thanh nhiệt giải độc từ cao khô xạ đen và cà gai leo Hòa Bình' },
    { major: 'Dược học', type: 'khoi_nghiep', title: 'Phát triển dòng son dưỡng và xà phòng thiên nhiên chiết xuất tinh dầu sả chanh và mật ong rừng Tây Bắc' },
    { major: 'Dược học', type: 'de_tai_nckh', title: 'Khảo sát thói quen tự mua thuốc kháng sinh không kê đơn tại các nhà thuốc bán lẻ khu vực thành phố Hòa Bình' },
    { major: 'Dược học liên thông 2025', type: 'de_tai_nckh', title: 'Đánh giá tuân thủ bảo quản thuốc chuẩn GPP và tư vấn sử dụng thuốc cho người bệnh đái tháo đường týp 2' },
    { major: 'Điều dưỡng', type: 'de_tai_nckh', title: 'Nghiên cứu mức độ tuân thủ quy trình vệ sinh tay thường quy và phòng ngừa chuẩn của sinh viên Điều dưỡng đi lâm sàng' },
    { major: 'Điều dưỡng', type: 'de_tai_nckh', title: 'Khảo sát nhu cầu tư vấn dinh dưỡng và chăm sóc phục hồi tại nhà cho người bệnh sau phẫu thuật ngoại khoa' },
    { major: 'Điều dưỡng (Liên thông) 2026', type: 'de_tai_nckh', title: 'Đánh giá sự hài lòng của người bệnh nội trú đối với kỹ năng giao tiếp của điều dưỡng viên tuyến cơ sở' },
    // KTQT (QTKD, Kế toán, Logistics, TCNH, TMĐT)
    { major: 'Quản trị kinh doanh', type: 'khoi_nghiep', title: 'Mô hình kinh doanh chuỗi nông sản sấy lạnh đặc sản Hòa Bình kết hợp truy xuất nguồn gốc QR thông minh' },
    { major: 'Quản trị kinh doanh', type: 'de_tai_nckh', title: 'Các nhân tố ảnh hưởng đến ý định khởi nghiệp xanh của sinh viên Trường Đại học Victoria Hòa Bình' },
    { major: 'Kế toán', type: 'de_tai_nckh', title: 'Ứng dụng công cụ tự động hóa quy trình (RPA) trong đối chiếu chứng từ kế toán tại doanh nghiệp nhỏ và siêu nhỏ' },
    { major: 'Kế toán', type: 'de_tai_nckh', title: 'Nghiên cứu nhận thức về đạo đức nghề nghiệp và chuẩn mực báo cáo tài chính quốc tế IFRS của sinh viên ngành Kế toán' },
    { major: 'Logistics và quản lý chuỗi cung ứng', type: 'de_tai_nckh', title: 'Tối ưu hóa tuyến giao hàng chặng cuối (Last-mile Delivery) giảm phát thải carbon tại đô thị miền núi' },
    { major: 'Logistics và quản lý chuỗi cung ứng', type: 'khoi_nghiep', title: 'Giải pháp bao bì tuần hoàn thân thiện môi trường bảo quản cam và bưởi đỏ Tân Lạc khi vận chuyển xa' },
    { major: 'Tài chính ngân hàng', type: 'de_tai_nckh', title: 'Khảo sát kỹ năng quản lý tài chính cá nhân và phòng tránh tín dụng đen trực tuyến của sinh viên đại học' },
    { major: 'Thương mại điện tử', type: 'khoi_nghiep', title: 'Xây dựng gian hàng Livestream nông sản bản địa Tây Bắc ứng dụng kịch bản bán hàng đa kênh TikTok – Shopee' },
    // KHXH (Ngôn ngữ Anh, Trung, Luật, QHC, TTĐPT)
    { major: 'Luật kinh tế', type: 'de_tai_nckh', title: 'Pháp luật về bảo vệ quyền lợi người tiêu dùng trẻ trước quảng cáo sai sự thật của KOL/KOC trên mạng xã hội' },
    { major: 'Luật kinh tế', type: 'de_tai_nckh', title: 'Thực trạng hiểu biết pháp luật lao động đối với việc làm bán thời gian của sinh viên các trường đại học' },
    { major: 'Ngôn ngữ Anh', type: 'de_tai_nckh', title: 'Ứng dụng phương pháp Shadowing kết hợp công cụ nhận diện giọng nói AI cải thiện kỹ năng phát âm tiếng Anh' },
    { major: 'Ngôn ngữ Trung Quốc', type: 'de_tai_nckh', title: 'Biên soạn sổ tay thuật ngữ giao tiếp tiếng Trung du lịch sinh thái và văn hóa ẩm thực Hòa Bình' },
    { major: 'Quan hệ công chúng', type: 'de_tai_nckh', title: 'Chiến dịch truyền thông xã hội nâng cao ý thức phân loại rác thải nhựa tại giảng đường đại học xanh VHB' },
    { major: 'Truyền thông đa phương tiện', type: 'khoi_nghiep', title: 'Kênh Podcast & Phim tài liệu ngắn đa nền tảng kể chuyện nghề thủ công truyền thống vùng lòng hồ Hòa Bình' },
    { major: 'Truyền thông đa phương tiện', type: 'de_tai_nckh', title: 'Nghiên cứu hiệu quả định dạng video ngắn (Short-form Video) trong truyền thông tuyển sinh và quảng bá học thuật' },
    // MTUD (Thiết kế đồ họa, Nội thất, Thời trang, Du lịch, Khách sạn)
    { major: 'Thiết kế đồ họa', type: 'khoi_nghiep', title: 'Bộ sản phẩm quà tặng lưu niệm văn hóa Hòa Bình ứng dụng nghệ thuật minh họa vector và bao bì giấy tái chế' },
    { major: 'Thiết kế nội thất', type: 'de_tai_nckh', title: 'Giải pháp thiết kế nội thất ký túc xá sinh viên thông minh tối ưu không gian học tập và tiết kiệm năng lượng' },
    { major: 'Thiết kế thời trang', type: 'khoi_nghiep', title: 'Bộ sưu tập thời trang ứng dụng kết hợp chất liệu gai tự nhiên và hoa văn cạp váy Mường cách điệu' },
    { major: 'Quản trị dịch vụ Du lịch và Lữ hành', type: 'khoi_nghiep', title: 'Thiết kế tour du lịch trải nghiệm cuối tuần "Một ngày làm nghệ nhân bản Mường" kết nối sinh viên quốc tế' },
    { major: 'Quản trị khách sạn', type: 'de_tai_nckh', title: 'Giải pháp giảm thiểu rác thải nhựa dùng một lần và chuẩn hóa quy trình buồng phòng xanh tại homestay Mai Châu' },
  ];

  // Gom nhóm sinh viên thực tế theo từng Ngành học để lấy đúng SV của ngành đó làm Chủ nhiệm & Thành viên!
  const studentsByMajor = new Map();
  for (const stu of allPeople) {
    if (stu.personType !== 'student') continue;
    const mj = stu.major || 'Công nghệ thông tin';
    if (!studentsByMajor.has(mj)) studentsByMajor.set(mj, []);
    studentsByMajor.get(mj).push(stu);
  }

  const existingStuProjCodes = new Set(
    (await StudentProject.find({}).select('code').lean()).map((sp) => sp.code)
  );
  const newStudentProjects = [];
  let spIdx = 0;

  // Nhân 2 chu kỳ qua 44 mẫu chuyên ngành -> 88 đề tài NCKH Sinh viên trải khắp 5 năm học (2022–2027) và 22 ngành!
  for (let round = 0; round < 2; round += 1) {
    for (let i = 0; i < STUDENT_PROJECT_TEMPLATES.length; i += 1) {
      spIdx += 1;
      const tpl = STUDENT_PROJECT_TEMPLATES[i];
      const ayObj = ACADEMIC_YEARS_5Y[(spIdx + round) % ACADEMIC_YEARS_5Y.length];
      const uCode = MAJOR_TO_UNIT_CODE[tpl.major] || 'CNTT';
      const uDoc = unitByCode.get(uCode);
      const majorPool = studentsByMajor.get(tpl.major) || studentsByUnit[uCode] || [];
      const lecPool = lecturersByUnit[uCode] || [];
      if (!uDoc || majorPool.length === 0 || lecPool.length === 0) continue;

      const code = `SV-${uCode}-${ayObj.year}-${String(10 + spIdx).padStart(3, '0')}`;
      if (existingStuProjCodes.has(code)) continue;
      existingStuProjCodes.add(code);

      const baseOffset = (round * 7 + i * 3) % majorPool.length;
      const leaderStu = majorPool[baseOffset];
      const mem1 = majorPool[(baseOffset + 1) % majorPool.length];
      const mem2 = majorPool[(baseOffset + 2) % majorPool.length];

      const members = [snapStudent(leaderStu, 'chu_nhiem')];
      if (mem1 && String(mem1._id) !== String(leaderStu._id)) {
        members.push(snapStudent(mem1, 'thanh_vien'));
      }
      if (
        mem2 &&
        String(mem2._id) !== String(leaderStu._id) &&
        String(mem2._id) !== String(mem1?._id)
      ) {
        members.push(snapStudent(mem2, 'thanh_vien'));
      }
      // Gắn thêm Đinh Công Vinh (523CNT1001) vào 2 đề tài CNTT tiêu biểu để user đăng nhập tài khoản `523cnt1001` test ngay!
      if (uCode === 'CNTT' && realStudentVinh && (spIdx === 1 || spIdx === 45)) {
        if (!members.some((m) => String(m.personId) === String(realStudentVinh._id))) {
          members[0] = snapStudent(realStudentVinh, 'chu_nhiem');
        }
      }

      const sup1 = lecPool[(i + round) % lecPool.length];
      const sup2 = lecPool[(i + round + 1) % lecPool.length];
      const supervisors = [snapPerson(sup1, 'gvhd_1')];
      if (spIdx % 3 === 0 && sup2 && String(sup2._id) !== String(sup1._id)) {
        supervisors.push(snapPerson(sup2, 'gvhd_2'));
      }

      let status = 'da_nghiem_thu';
      if (ayObj.year === 2026) {
        const pool = ['dang_thuc_hien', 'da_nghiem_thu', 'de_xuat', 'thuyet_minh', 'dang_thuc_hien'];
        status = pool[spIdx % pool.length];
      } else if (ayObj.year === 2025 && spIdx % 7 === 0) {
        status = 'tam_dung';
      } else if (ayObj.year === 2023 && spIdx % 29 === 0) {
        status = 'huy_bo';
      }

      let startDate = new Date(`${ayObj.year}-10-01T00:00:00.000Z`);
      let endDate = new Date(`${ayObj.endYear}-05-20T00:00:00.000Z`);
      if (status === 'dang_thuc_hien') {
        if (spIdx % 4 === 0) {
          endDate = new Date(Date.now() - (5 + (spIdx % 14)) * 24 * 3600 * 1000); // Quá hạn
        } else if (spIdx % 4 === 1) {
          endDate = new Date(Date.now() + (9 + (spIdx % 19)) * 24 * 3600 * 1000); // Sắp đến hạn
        } else {
          endDate = new Date('2027-05-15T00:00:00.000Z');
        }
      }

      let councilEvaluation = {};
      let awards = { schoolAward: '', ministryAward: '', eurekaAward: '', otherAward: '' };
      if (status === 'da_nghiem_thu') {
        const score = councilScores[spIdx % councilScores.length];
        const grade = suggestEvaluationGrade(score, 'project');
        councilEvaluation = {
          decisionNumber: `${200 + spIdx}/QĐ-HĐSV-${ayObj.endYear}`,
          evaluationDate: new Date(`${ayObj.endYear}-05-18T00:00:00.000Z`),
          members: [snapPerson(lecPool[(i + 2) % lecPool.length] || sup1, 'chu_tich')],
          averageScore: score,
          gradeCode: grade?.code || 'gioi',
          gradeLabel: grade?.label || 'Giỏi',
          comments:
            score >= 80
              ? 'Nhóm sinh viên nghiên cứu nghiêm túc, có sản phẩm thực nghiệm hoàn chỉnh.'
              : score >= 50
                ? 'Đạt yêu cầu cơ bản theo đề cương thuyết minh đã duyệt.'
                : 'Chưa hoàn thiện số liệu khảo sát thực địa theo yêu cầu hội đồng.',
          hasConflictWarning: false,
        };
        if (score >= 90) {
          awards = {
            schoolAward: 'nhat',
            ministryAward: spIdx % 2 === 0 ? 'nhi' : 'ba',
            eurekaAward: spIdx % 3 === 0 ? 'khuyen_khich' : 'khong_tham_du',
            otherAward: tpl.type === 'khoi_nghiep' ? 'Top 10 Chung kết VHB Startup' : '',
          };
        } else if (score >= 80) {
          awards = {
            schoolAward: 'nhi',
            ministryAward: 'khuyen_khich',
            eurekaAward: 'khong_tham_du',
            otherAward: '',
          };
        } else if (score >= 70) {
          awards = {
            schoolAward: 'ba',
            ministryAward: 'khong_tham_du',
            eurekaAward: 'khong_tham_du',
            otherAward: '',
          };
        } else if (score >= 50) {
          awards = {
            schoolAward: 'khuyen_khich',
            ministryAward: 'khong_tham_du',
            eurekaAward: 'khong_tham_du',
            otherAward: '',
          };
        } else {
          awards = {
            schoolAward: 'khong_dat',
            ministryAward: 'khong_dat',
            eurekaAward: 'khong_tham_du',
            otherAward: '',
          };
        }
      }

      const isZeroBudget = spIdx % 9 === 0;
      const budget = isZeroBudget
        ? 0
        : tpl.type === 'khoi_nghiep'
          ? 15_000_000 + (spIdx % 3) * 5_000_000
          : 8_000_000 + (spIdx % 4) * 2_000_000;

      const titleFull =
        round === 0 ? tpl.title : `${tpl.title} (Giai đoạn mở rộng ${ayObj.ay})`;

      newStudentProjects.push({
        code,
        titleVi: titleFull,
        titleNormalized: normalizeVietnamese(titleFull),
        titleEn: `VHB Student Research & Innovation ${code}`,
        field: UNIT_RESEARCH_FIELD[uCode],
        projectType: tpl.type,
        status,
        academicYear: ayObj.ay,
        startDate,
        endDate,
        unitId: uDoc._id,
        members,
        leaderNameNormalized: normalizeVietnamese(members[0].fullName),
        supervisors,
        councilEvaluation,
        awards,
        outputsText: 'Báo cáo tổng kết NCKH Sinh viên, poster triển lãm và sản phẩm mẫu',
        budget,
        paymentStatus: budget === 0 ? 'khong_kinh_phi' : 'chua_chi',
        summary: `Đề tài NCKH & Khởi nghiệp của nhóm sinh viên ngành ${tpl.major} (${members[0].studentClass}) dưới sự hướng dẫn của ${sup1.fullName}.`,
        keywords: `${tpl.major}, ${members[0].studentClass}, NCKH Sinh viên, ${ayObj.ay}`,
      });
    }
  }

  if (newStudentProjects.length > 0) {
    await StudentProject.insertMany(newStudentProjects, { ordered: false });
    console.log(`[Seed 5Y] Đã khởi tạo ${newStudentProjects.length} Đề tài NCKH & Khởi nghiệp Sinh viên gắn với SV thực tế trong PDF.`);
  }

  // ==================== 7. ĐƠN DUYỆT CHI PHÍ & GIẢI NGÂN 2 PHÍA ĐẦY ĐỦ TRẠNG THÁI (M04 & M05 · 5 NĂM) ====================
  const existingDisbReqCodes = new Set(
    (await Disbursement.find({}).select('requestCode').lean()).map((d) => d.requestCode)
  );
  const allDbProjects = await Project.find({ deletedAt: null, budget: { $gt: 0 } }).lean();
  const allDbStuProjects = await StudentProject.find({ deletedAt: null, budget: { $gt: 0 } }).lean();

  const disbDocs = [];
  const buildInstallmentsForRecord = (rec, refModule, idx) => {
    const uDoc = unitById.get(String(rec.unitId));
    const leader =
      (rec.members || []).find((m) => m.role === 'chu_nhiem') || rec.members?.[0] || {};
    const partIds = [
      ...(rec.members || []).map((m) => m.personId).filter(Boolean),
      ...(rec.supervisors || []).map((s) => s.personId).filter(Boolean),
    ];
    const payMethods = ['chuyen_khoan', 'chuyen_khoan', 'kho_bac', 'tien_mat'];
    const method = payMethods[idx % payMethods.length];
    const startYear = Number(String(rec.academicYear || '2026-2027').slice(0, 4)) || 2026;

    // Kịch bản đa dạng tất cả trạng thái giải ngân:
    // Scenario 0: Đã nghiệm thu -> Tất toán đủ 100% qua 2 đợt (30% + 70% đều da_chi_tra)
    // Scenario 1: Đợt 1 đã chi trả 2 phía (40%), Đợt 2 đang chờ GV/SV xác nhận Phía 2 (cho_xac_nhan)
    // Scenario 2: Đợt 1 đang chờ xác nhận NHƯNG GV/SV báo sai lệch (hasRecipientIssue: true)
    // Scenario 3: Đợt 1 đã duyệt chờ kế toán chuyển tiền (da_duyet)
    // Scenario 4: Đợt 1 mới trình đơn chờ duyệt (cho_duyet) + từng có 01 đơn cũ bị Từ chối (tu_choi)
    // Scenario 5: Chưa lập đợt chi nào (chua_chi)
    const scenario = rec.status === 'da_nghiem_thu' ? (idx % 3 === 0 ? 0 : idx % 3 === 1 ? 1 : 0) : (idx % 5) + 1;
    if (scenario === 5 || rec.status === 'huy_bo' || rec.status === 'de_xuat') return;

    const pushRow = (no, pct, status, extra = {}) => {
      const reqCode = `GN-${rec.code}-D${no}${extra.suffix || ''}`;
      if (existingDisbReqCodes.has(reqCode)) return;
      existingDisbReqCodes.add(reqCode);
      const amt = Math.round((rec.budget * pct) / 100);
      const baseDate = new Date(`${startYear}-11-${String(10 + (idx % 18)).padStart(2, '0')}T09:00:00.000Z`);

      disbDocs.push({
        requestCode: reqCode,
        refModule,
        projectId: rec._id,
        projectCode: rec.code,
        projectTitle: rec.titleVi,
        projectTitleNormalized: normalizeVietnamese(rec.titleVi),
        projectBudgetSnapshot: rec.budget,
        academicYear: rec.academicYear,
        unitId: rec.unitId,
        unitCode: uDoc?.code || '',
        unitName: uDoc?.name || '',
        participantPersonIds: partIds,
        installmentNo: no,
        installmentLabel:
          no === 1
            ? `Đợt 1 – Tạm ứng triển khai đề tài (${pct}%)`
            : `Đợt ${no} – Quyết toán nghiệm thu đề tài (${pct}%)`,
        percentOfBudget: pct,
        amount: amt,
        paymentMethod: method,
        voucherNo: ['cho_xac_nhan', 'da_chi_tra'].includes(status)
          ? `UNC-VHB-${startYear}-${String(100 + disbDocs.length).padStart(4, '0')}`
          : '',
        evidenceUrl:
          ['cho_xac_nhan', 'da_chi_tra'].includes(status)
            ? `https://drive.google.com/file/d/1VhbUnc${startYear}${no}${idx}/view?usp=sharing`
            : '',
        proposalNote: `Giải ngân kinh phí ${refModule === 'M05' ? 'hỗ trợ NCKH Sinh viên' : 'thực hiện nhiệm vụ KHCN'} theo tiến độ năm học ${rec.academicYear}.`,
        recipientPersonId: leader.personId || null,
        recipientName: leader.fullName || 'Chủ nhiệm đề tài',
        recipientNameNormalized: normalizeVietnamese(leader.fullName || 'Chu nhiem de tai'),
        recipientRoleLabel: refModule === 'M05' ? 'Chủ nhiệm đề tài SV' : 'Chủ nhiệm đề tài',
        status,
        proposedByName: 'Chuyên viên Phòng QLKH&XB',
        proposedByRole: ROLES.STAFF,
        approvedByName: status !== 'cho_duyet' && status !== 'tu_choi' ? 'Quản trị viên Hệ thống VHB' : '',
        approvedAt: status !== 'cho_duyet' && status !== 'tu_choi' ? baseDate : null,
        staffDisbursedByName: ['cho_xac_nhan', 'da_chi_tra'].includes(status) ? 'Chuyên viên Phòng QLKH&XB' : '',
        staffDisbursedAt: ['cho_xac_nhan', 'da_chi_tra'].includes(status) ? new Date(baseDate.getTime() + 86400000) : null,
        recipientConfirmedByName: status === 'da_chi_tra' ? leader.fullName : '',
        recipientConfirmedAt: status === 'da_chi_tra' ? new Date(baseDate.getTime() + 3 * 86400000) : null,
        recipientConfirmedAmount: status === 'da_chi_tra' ? amt : 0,
        recipientNote: status === 'da_chi_tra' ? 'Đã đối chiếu và xác nhận nhận đủ kinh phí theo lệnh chuyển khoản.' : '',
        hasRecipientIssue: Boolean(extra.hasIssue),
        recipientIssueNote: extra.issueNote || '',
        rejectionReason: extra.rejectionReason || '',
        createdAt: baseDate,
        updatedAt: baseDate,
      });
    };

    if (scenario === 0) {
      pushRow(1, 30, 'da_chi_tra');
      pushRow(2, 70, 'da_chi_tra');
    } else if (scenario === 1) {
      pushRow(1, 40, 'da_chi_tra');
      pushRow(2, 30, 'cho_xac_nhan');
    } else if (scenario === 2) {
      pushRow(1, 30, 'cho_xac_nhan', {
        hasIssue: true,
        issueNote: 'Số tiền thực nhận trên sao kê ngân hàng bị trừ 22.000 VNĐ phí chuyển khoản liên ngân hàng, đề nghị Phòng QLKH&XB kiểm tra lại chứng từ UNC.',
      });
    } else if (scenario === 3) {
      pushRow(1, 30, 'da_duyet');
    } else if (scenario === 4) {
      pushRow(1, 40, 'tu_choi', {
        suffix: '-R1',
        rejectionReason: 'Đề nghị nhóm nghiên cứu bổ sung biên bản họp thông qua đề cương chi tiết trước khi tạm ứng 40%.',
      });
      pushRow(1, 25, 'cho_duyet');
    }
  };

  allDbProjects.forEach((p, idx) => buildInstallmentsForRecord(p, 'M04', idx));
  allDbStuProjects.slice(0, 48).forEach((sp, idx) => buildInstallmentsForRecord(sp, 'M05', idx));

  if (disbDocs.length > 0) {
    await Disbursement.insertMany(disbDocs, { ordered: false });
    console.log(`[Seed 5Y] Đã khởi tạo ${disbDocs.length} phiếu duyệt chi & giải ngân 2 phía đầy đủ kịch bản.`);
  }

  // Đồng bộ nhanh số tổng giải ngân lên tất cả Đề tài M04 & M05 bằng bulkWrite
  const syncModelDisbursements = async (Model, refModule) => {
    const [records, allRows] = await Promise.all([
      Model.find({ deletedAt: null }).select('_id budget').lean(),
      Disbursement.find({ deletedAt: null, refModule }).lean(),
    ]);
    const rowsByProj = new Map();
    for (const r of allRows) {
      const k = String(r.projectId);
      if (!rowsByProj.has(k)) rowsByProj.set(k, []);
      rowsByProj.get(k).push(r);
    }
    const ops = records.map((rec) => {
      const summary = computeDisbursementTotals(rowsByProj.get(String(rec._id)) || [], rec.budget);
      return {
        updateOne: {
          filter: { _id: rec._id },
          update: {
            $set: {
              disbursedAmount: summary.disbursedAmount,
              confirmedDisbursedAmount: summary.confirmedDisbursedAmount,
              pendingDisbursementAmount: summary.pendingDisbursementAmount,
              disbursementCount: summary.disbursementCount,
              pendingConfirmCount: summary.pendingConfirmCount,
              paymentStatus: summary.paymentStatus,
            },
          },
        },
      };
    });
    if (ops.length > 0) await Model.bulkWrite(ops);
  };
  await Promise.all([
    syncModelDisbursements(Project, 'M04'),
    syncModelDisbursements(StudentProject, 'M05'),
  ]);

  // ==================== 8. CÔNG BỐ KHOA HỌC – TẠP CHÍ & KỶ YẾU 5 NĂM (2022–2026 · M06) ====================
  const existingPubCodes = new Set(
    (await Publication.find({}).select('code').lean()).map((p) => p.code)
  );

  const JOURNAL_SPECS = [
    { u: 'CNTT', y: 2022, cls: ['scopus_q1', 'wos_scie'], jn: 'IEEE Transactions on Industrial Informatics', issn: '1551-3203', title: 'Federated Edge Intelligence for Real-Time Vehicle Diagnostics in Mountainous Terrains' },
    { u: 'CNTT', y: 2023, cls: ['scopus_q2'], jn: 'Engineering Applications of Artificial Intelligence', issn: '0952-1976', title: 'Vietnamese Academic Knowledge Graph Construction Using Transformer-Based Entity Linking' },
    { u: 'CNTT', y: 2024, cls: ['scopus_q3', 'wos_esci'], jn: 'International Journal of Advanced Computer Science', issn: '2156-5570', title: 'Lightweight Vision Transformer for Citrus Leaf Disease Detection in Hoa Binh Province' },
    { u: 'CNTT', y: 2025, cls: ['hdcdgs', 'tt27_2025'], jn: 'Tạp chí Khoa học và Công nghệ Việt Nam (VJST)', issn: '1859-4794', score: 1.0, title: 'Giải pháp kiến trúc vi dịch vụ tối ưu hiệu năng truy vấn dữ liệu học thuật quy mô lớn' },
    { u: 'CNTT', y: 2026, cls: ['scopus_q1', 'wos_scie'], jn: 'Computers & Education: Artificial Intelligence', issn: '2666-920X', title: 'Adaptive Generative AI Tutoring Framework for Undergraduate Programming Courses' },
    { u: 'KTQT', y: 2022, cls: ['scopus_q2', 'wos_ssci'], jn: 'Journal of Cleaner Production', issn: '0959-6526', title: 'Green Cold-Chain Logistics Optimization for Agricultural Cooperatives in Northern Vietnam' },
    { u: 'KTQT', y: 2023, cls: ['hdcdgs'], jn: 'Tạp chí Kinh tế và Phát triển', issn: '1859-0012', score: 1.0, title: 'Tác động của tài chính số và thanh toán không tiền mặt đến hiệu quả kinh doanh hộ cá thể tại Hòa Bình' },
    { u: 'KTQT', y: 2024, cls: ['scopus_q3'], jn: 'Asia Pacific Journal of Marketing and Logistics', issn: '1355-5855', title: 'Live-Streaming Commerce Trust Dynamics for Regional Specialty Products' },
    { u: 'KTQT', y: 2025, cls: ['scopus_q1', 'wos_ssci'], jn: 'International Journal of Production Economics', issn: '0925-5273', title: 'ESG Disclosure and Supply Chain Resilience in Emerging Market Manufacturing SMEs' },
    { u: 'KTQT', y: 2026, cls: ['hdcdgs', 'tt27_2025'], jn: 'Tạp chí Nghiên cứu Tài chính – Marketing', issn: '1859-3690', score: 0.75, title: 'Ứng dụng kiểm toán số và trí tuệ nhân tạo trong phát hiện gian lận báo cáo tài chính' },
    { u: 'YD', y: 2022, cls: ['scopus_q1', 'wos_scie'], jn: 'Journal of Ethnopharmacology', issn: '0378-8741', title: 'Hepatoprotective Triterpenoids Isolated from Celastrus hindsii Benth. Indigenous to Hoa Binh' },
    { u: 'YD', y: 2023, cls: ['scopus_q2', 'wos_scie'], jn: 'Phytomedicine', issn: '0944-7113', title: 'Standardized Herbal Decoction Combined with Acupressure for Post-Stroke Motor Recovery' },
    { u: 'YD', y: 2023, cls: ['hdcdgs'], jn: 'Tạp chí Y học Việt Nam', issn: '1859-1868', score: 1.0, title: 'Đánh giá thực trạng tương tác thuốc có ý nghĩa lâm sàng trên bệnh nhân cao tuổi điều trị nội trú' },
    { u: 'YD', y: 2024, cls: ['scopus_q2'], jn: 'BMC Nursing', issn: '1472-6955', title: 'Simulation-Based Clinical Competency Assessment Among Bridging Nursing Undergraduates' },
    { u: 'YD', y: 2025, cls: ['scopus_q1', 'wos_scie'], jn: 'Pharmaceutical Biology', issn: '1388-0209', title: 'Antidiabetic Activity and Subchronic Toxicity of Gymnema sylvestre Extract from Northwest Vietnam' },
    { u: 'YD', y: 2025, cls: ['hdcdgs', 'tt27_2025'], jn: 'Tạp chí Dược học', issn: '0866-7861', score: 1.0, title: 'Xây dựng tiêu chuẩn kiểm nghiệm định lượng flavonoid toàn phần trong viên nang thảo dược VHB-Hepar' },
    { u: 'YD', y: 2026, cls: ['scopus_q3', 'wos_esci'], jn: 'Integrative Medicine Research', issn: '2213-4220', title: 'Traditional Dao Herbal Bath Formulations in Community Postpartum Care: Ethnobotanical Survey' },
    { u: 'NNTT', y: 2022, cls: ['hdcdgs'], jn: 'Tạp chí Luật học', issn: '0868-3522', score: 1.0, title: 'Hoàn thiện chế định bảo vệ dữ liệu cá nhân người tiêu dùng trên nền tảng thương mại điện tử' },
    { u: 'NNTT', y: 2023, cls: ['scopus_q2', 'wos_ssci'], jn: 'System: An International Journal of Educational Technology', issn: '0346-251X', title: 'AI-Assisted Pronunciation Feedback in EFL Classrooms for Ethnic Minority University Students' },
    { u: 'NNTT', y: 2024, cls: ['scopus_q4', 'wos_ahci'], jn: 'Media, Culture & Society', issn: '0163-4437', title: 'Digital Storytelling and Ethnic Cultural Heritage Preservation Among Vietnamese Youth' },
    { u: 'NNTT', y: 2025, cls: ['hdcdgs', 'tt27_2025'], jn: 'Tạp chí Ngôn ngữ & Đời sống', issn: '0868-3409', score: 0.75, title: 'Đối chiếu ẩn dụ ý niệm trong thuật ngữ thương mại điện tử tiếng Trung và tiếng Việt' },
    { u: 'NNTT', y: 2026, cls: ['quoc_te_thuong'], jn: 'Asian Journal of Legal Studies', issn: '2410-8912', title: 'Online Dispute Resolution Mechanisms for Cross-Border Digital Contracts in ASEAN' },
    { u: 'MTUD', y: 2022, cls: ['hdcdgs'], jn: 'Tạp chí Kiến trúc Việt Nam', issn: '0866-8617', score: 0.75, title: 'Giải pháp vật liệu bản địa tiết kiệm năng lượng trong thiết kế nội thất homestay sinh thái Tây Bắc' },
    { u: 'MTUD', y: 2024, cls: ['scopus_q2', 'wos_ssci'], jn: 'Journal of Sustainable Tourism', issn: '0966-9582', title: 'Community-Based Wellness Tourism Integrating Indigenous Herbal Heritage in Mai Chau Valley' },
    { u: 'MTUD', y: 2026, cls: ['scopus_q3', 'wos_ahci'], jn: 'International Journal of Fashion Design, Technology and Education', issn: '1754-3266', title: 'Contemporary Sustainable Fashion Reinterpreting Muong Brocade Motifs with Natural Ramie Fibers' },
  ];

  const journalDocs = [];
  JOURNAL_SPECS.forEach((sp, idx) => {
    const code = `TC-${sp.u}-${sp.y}-${String(20 + idx).padStart(3, '0')}`;
    if (existingPubCodes.has(code)) return;
    existingPubCodes.add(code);
    const uDoc = unitByCode.get(sp.u);
    const lecs = lecturersByUnit[sp.u];
    const stus = studentsByUnit[sp.u];
    if (!uDoc || lecs.length === 0) return;

    const lead = lecs[idx % lecs.length];
    const coLec = lecs[(idx + 1) % lecs.length];
    const authors = [
      {
        personId: lead._id,
        code: lead.code,
        fullName: lead.fullName,
        academicDegree: lead.academicDegree,
        unitName: uDoc.name,
        email: lead.email,
        roles: ['tac_gia_chinh', 'tac_gia_lien_he'],
      },
    ];
    if (coLec && String(coLec._id) !== String(lead._id)) {
      authors.push({
        personId: coLec._id,
        code: coLec.code,
        fullName: coLec.fullName,
        academicDegree: coLec.academicDegree,
        unitName: uDoc.name,
        email: coLec.email,
        roles: ['dong_tac_gia'],
      });
    }
    // 35% bài báo có Chuyên gia ngoài trường đồng tác giả (kiểm chứng chia 1/N tác giả nhưng chỉ chốt cho nhân sự nội bộ VHB)
    if (idx % 3 === 0 && externalExperts.length > 0) {
      const ext = externalExperts[idx % externalExperts.length];
      authors.push({
        personId: ext._id,
        code: ext.code,
        fullName: ext.fullName,
        academicDegree: ext.academicDegree,
        unitName: ext.externalOrganization,
        email: ext.email,
        roles: ['dong_tac_gia'],
      });
    }
    // 30% bài báo có Sinh viên tiêu biểu đồng tác giả
    if (idx % 3 === 1 && stus.length > 0) {
      const stu = stus[(idx * 5) % stus.length];
      authors.push({
        personId: stu._id,
        code: stu.code,
        fullName: stu.fullName,
        academicDegree: '',
        unitName: uDoc.name,
        email: stu.email,
        roles: ['dong_tac_gia'],
      });
    }

    journalDocs.push({
      code,
      title: sp.title,
      titleNormalized: normalizeVietnamese(sp.title),
      authors,
      authorsNormalized: authors.map((a) => normalizeVietnamese(a.fullName)).join(' '),
      venueNormalized: normalizeVietnamese(sp.jn),
      publishYear: sp.y,
      unitId: uDoc._id,
      doi: `10.1016/j.vhb.${sp.y}.${1000 + idx}`,
      url: `https://doi.org/10.1016/j.vhb.${sp.y}.${1000 + idx}`,
      fundingSource: 'Quỹ Phát triển Khoa học và Công nghệ – Trường ĐH Victoria Hòa Bình',
      journalName: sp.jn,
      issn: sp.issn,
      volume: String(12 + (sp.y - 2020) * 2),
      issue: String((idx % 4) + 1),
      pages: `${101 + idx * 12}-${112 + idx * 12}`,
      acceptedDate: new Date(`${sp.y}-04-15T00:00:00.000Z`),
      publishedDate: new Date(`${sp.y}-08-20T00:00:00.000Z`),
      hdcdgsScore: sp.score ?? null,
      journalClassifications: sp.cls,
    });
  });

  if (journalDocs.length > 0) {
    await JournalPublication.insertMany(journalDocs, { ordered: false });
  }

  // Kỷ yếu Hội thảo 5 năm (gồm cả Bài do Giảng viên chủ trì VÀ Bài NCKH do Sinh viên đứng tên đầu ở cả 5 Khoa!)
  const PROCEEDING_LEVEL_POOL = [
    'quoc_te_co_isbn',
    'quoc_gia_co_isbn',
    'cap_truong',
    'cap_khoa',
    'quoc_gia_khong_isbn',
  ];
  const proceedingDocs = [];
  let procIdx = 0;

  for (const uCode of unitKeys) {
    const uDoc = unitByCode.get(uCode);
    const lecs = lecturersByUnit[uCode];
    const stus = studentsByUnit[uCode];
    if (!uDoc || lecs.length === 0 || stus.length === 0) continue;

    for (const ayObj of ACADEMIC_YEARS_5Y) {
      // 01 Bài Kỷ yếu do Giảng viên đứng tên chính + 01 Bài Kỷ yếu NCKH do Sinh viên thật đứng tên chính mỗi Khoa mỗi năm!
      for (const isStudentLead of [false, true]) {
        procIdx += 1;
        const code = `KY-${uCode}-${ayObj.year}-${String(30 + procIdx).padStart(3, '0')}`;
        if (existingPubCodes.has(code)) continue;
        existingPubCodes.add(code);

        const stu1 = stus[(procIdx * 11) % stus.length];
        const stu2 = stus[(procIdx * 11 + 3) % stus.length];
        const lec = lecs[procIdx % lecs.length];
        const lvl = isStudentLead
          ? PROCEEDING_LEVEL_POOL[(procIdx + 1) % 4]
          : PROCEEDING_LEVEL_POOL[procIdx % 3];
        const hasIsbn = lvl.includes('co_isbn') || lvl === 'cap_truong';

        const authors = isStudentLead
          ? [
              {
                personId: stu1._id,
                code: stu1.code,
                fullName: stu1.fullName,
                academicDegree: '',
                unitName: uDoc.name,
                email: stu1.email,
                roles: ['tac_gia_chinh'],
              },
              ...(String(stu2._id) !== String(stu1._id)
                ? [
                    {
                      personId: stu2._id,
                      code: stu2.code,
                      fullName: stu2.fullName,
                      academicDegree: '',
                      unitName: uDoc.name,
                      email: stu2.email,
                      roles: ['dong_tac_gia'],
                    },
                  ]
                : []),
              {
                personId: lec._id,
                code: lec.code,
                fullName: lec.fullName,
                academicDegree: lec.academicDegree,
                unitName: uDoc.name,
                email: lec.email,
                roles: ['tac_gia_lien_he'],
              },
            ]
          : [
              {
                personId: lec._id,
                code: lec.code,
                fullName: lec.fullName,
                academicDegree: lec.academicDegree,
                unitName: uDoc.name,
                email: lec.email,
                roles: ['tac_gia_chinh', 'tac_gia_lien_he'],
              },
              {
                personId: stu1._id,
                code: stu1.code,
                fullName: stu1.fullName,
                academicDegree: '',
                unitName: uDoc.name,
                email: stu1.email,
                roles: ['dong_tac_gia'],
              },
            ];

        const confName =
          lvl === 'quoc_te_co_isbn'
            ? `Proceedings of the International Conference on Sustainable Science, Technology & Innovation (ICSSTI ${ayObj.year})`
            : lvl.startsWith('quoc_gia')
              ? `Kỷ yếu Hội thảo Khoa học Quốc gia Nghiên cứu Liên ngành & Chuyển đổi số Đại học ${ayObj.year}`
              : `Kỷ yếu Hội nghị Nghiên cứu Khoa học Giảng viên & Sinh viên ${uDoc.name} năm ${ayObj.year}`;

        const title = isStudentLead
          ? `Nghiên cứu ứng dụng thực tiễn chuyên ngành ${stu1.major} phục vụ chuyển đổi số và phát triển cộng đồng tại Hòa Bình (${ayObj.year})`
          : `Phân tích xu hướng đổi mới phương pháp nghiên cứu và đào tạo thực hành tại ${uDoc.name} giai đoạn ${ayObj.ay}`;

        proceedingDocs.push({
          code,
          title,
          titleNormalized: normalizeVietnamese(title),
          authors,
          authorsNormalized: authors.map((a) => normalizeVietnamese(a.fullName)).join(' '),
          venueNormalized: normalizeVietnamese(confName),
          publishYear: ayObj.year,
          unitId: uDoc._id,
          url: `https://drive.google.com/file/d/1VhbProc${code}/view?usp=sharing`,
          fundingSource: 'Trường Đại học Victoria Hòa Bình',
          conferenceName: confName,
          isbn: hasIsbn ? `978-604-80-${8100 + procIdx}-${procIdx % 9}` : '',
          proceedingLevel: lvl,
          hasIsbn,
          pages: `${25 + (procIdx % 20) * 8}-${32 + (procIdx % 20) * 8}`,
          publisher: hasIsbn ? 'NXB Đại học Quốc gia Hà Nội' : uDoc.name,
        });
      }
    }
  }

  if (proceedingDocs.length > 0) {
    await ProceedingPublication.insertMany(proceedingDocs, { ordered: false });
    console.log(`[Seed 5Y] Đã khởi tạo ${journalDocs.length + proceedingDocs.length} bài báo Tạp chí & Kỷ yếu 5 năm.`);
  }

  // ==================== 9. TÀI LIỆU GIẢNG DẠY & SÁCH 5 NĂM (2022–2026 · M07 · ĐỦ 4 MỨC XẾP LOẠI GIÁO TRÌNH) ====================
  const existingMatCodes = new Set(
    (await TeachingMaterial.find({}).select('code').lean()).map((m) => m.code)
  );
  const MATERIAL_SPECS = [
    { u: 'CNTT', y: 2022, type: 'giao_trinh', st: 'da_xuat_ban', score: 93, title: 'Giáo trình Nhập môn Trí tuệ Nhân tạo và Học máy Ứng dụng', course: 'IT3021', credits: 3, major: 'Công nghệ thông tin' },
    { u: 'CNTT', y: 2023, type: 'bai_giang', st: 'da_nghiem_thu', score: 85, title: 'Bài giảng Thiết kế Đồ họa Đa phương tiện và Kỹ xảo Số', course: 'MM2014', credits: 3, major: 'Công nghệ đa phương tiện' },
    { u: 'CNTT', y: 2024, type: 'chuyen_khao', st: 'da_xuat_ban', score: 91, title: 'Sách chuyên khảo Chẩn đoán Thông minh Hệ thống Truyền động Ô tô Điện', isbn: '978-604-67-2401-2', pub: 'NXB Khoa học và Kỹ thuật' },
    { u: 'CNTT', y: 2025, type: 'hoc_lieu_so', st: 'da_nghiem_thu', score: 84, title: 'Bộ học liệu số tương tác Thực hành Lập trình Web Toàn diện (Full-Stack)', course: 'IT3088', credits: 4, major: 'Công nghệ thông tin' },
    { u: 'CNTT', y: 2026, type: 'giao_trinh', st: 'cho_nghiem_thu', score: null, title: 'Giáo trình An toàn Mạng và Bảo mật Hệ thống Thông tin Hiện đại', course: 'IT4012', credits: 3, major: 'Công nghệ thông tin', dueDays: 15 },
    { u: 'KTQT', y: 2022, type: 'giao_trinh', st: 'da_xuat_ban', score: 90, title: 'Giáo trình Quản trị Chuỗi cung ứng và Logistics Hiện đại', course: 'LG2011', credits: 3, major: 'Logistics và quản lý chuỗi cung ứng' },
    { u: 'KTQT', y: 2023, type: 'tham_khao', st: 'da_xuat_ban', score: 86, title: 'Sách tham khảo Kế toán Quản trị Chi phí trong Doanh nghiệp Chuyển đổi số', isbn: '978-604-79-3310-5', pub: 'NXB Tài chính' },
    { u: 'KTQT', y: 2024, type: 'giao_trinh', st: 'da_nghiem_thu', score: 75, title: 'Giáo trình Thương mại Điện tử và Marketing Đa kênh (Bản thẩm định vòng 1)', course: 'EC2045', credits: 3, major: 'Thương mại điện tử' }, // 75đ -> hop_lai
    { u: 'KTQT', y: 2025, type: 'de_cuong_hoc_phan', st: 'da_nghiem_thu', score: 88, title: 'Bộ đề cương chi tiết chương trình đào tạo Tài chính Ngân hàng số theo chuẩn CDIO', course: 'FB1000', credits: 2, major: 'Tài chính ngân hàng' },
    { u: 'KTQT', y: 2026, type: 'dang_bien_soan_gt', realType: 'giao_trinh', st: 'dang_bien_soan', score: null, title: 'Giáo trình Khởi nghiệp Đổi mới Sáng tạo và Quản trị Kinh doanh Bền vững', course: 'BA3055', credits: 3, major: 'Quản trị kinh doanh', dueDays: -12 },
    { u: 'YD', y: 2022, type: 'giao_trinh', st: 'da_xuat_ban', score: 95, title: 'Giáo trình Dược lâm sàng và Sử dụng Thuốc Hợp lý trong Điều trị Nội khoa', course: 'PH3012', credits: 4, major: 'Dược học' },
    { u: 'YD', y: 2023, type: 'chuyen_khao', st: 'da_xuat_ban', score: 92, title: 'Cây thuốc và Bài thuốc Y học Cổ truyền Vùng Tây Bắc – Nhận diện và Bào chế', isbn: '978-604-66-5512-8', pub: 'NXB Y học' },
    { u: 'YD', y: 2024, type: 'giao_trinh', st: 'da_nghiem_thu', score: 87, title: 'Giáo trình Điều dưỡng Cơ sở và Kỹ thuật Chăm sóc Người bệnh Toàn diện', course: 'NU2008', credits: 4, major: 'Điều dưỡng' },
    { u: 'YD', y: 2024, type: 'bai_giang', st: 'tam_dung', score: 65, title: 'Bài giảng Thực hành Bào chế Đông dược Nâng cao (Tạm dừng bổ sung minh chứng lâm sàng)', course: 'TM3022', credits: 2, major: 'Y học cổ truyền' }, // 65đ -> khong_nghiem_thu
    { u: 'YD', y: 2025, type: 'hoc_lieu_so', st: 'da_nghiem_thu', score: 91, title: 'Ngân hàng Video Mô phỏng Kỹ năng Tiền lâm sàng OSCE cho Sinh viên Y khoa', course: 'MD3090', credits: 3, major: 'Y khoa' },
    { u: 'YD', y: 2026, type: 'giao_trinh', st: 'dang_bien_soan', score: null, title: 'Giáo trình Chẩn đoán Hình ảnh và Y học Hạt nhân Cơ bản', course: 'MD4015', credits: 3, major: 'Y khoa', dueDays: 20 },
    { u: 'NNTT', y: 2022, type: 'giao_trinh', st: 'da_xuat_ban', score: 89, title: 'Giáo trình Pháp luật Thương mại Điện tử và Bảo vệ Quyền lợi Người tiêu dùng', course: 'LW2031', credits: 3, major: 'Luật kinh tế' },
    { u: 'NNTT', y: 2023, type: 'tham_khao', st: 'da_xuat_ban', score: 84, title: 'Sách tham khảo Tiếng Anh Chuyên ngành Du lịch và Giao tiếp Liên văn hóa', isbn: '978-604-80-6621-4', pub: 'NXB Giáo dục Việt Nam' },
    { u: 'NNTT', y: 2025, type: 'giao_trinh', st: 'da_nghiem_thu', score: 92, title: 'Giáo trình Sản xuất Sản phẩm Truyền thông Đa phương tiện trên Nền tảng Số', course: 'MC3018', credits: 3, major: 'Truyền thông đa phương tiện' },
    { u: 'NNTT', y: 2026, type: 'bai_giang', st: 'cho_nghiem_thu', score: null, title: 'Bài giảng Tiếng Trung Thương mại và Biên phiên dịch Kinh tế Biên mậu', course: 'CN3042', credits: 3, major: 'Ngôn ngữ Trung Quốc' },
    { u: 'MTUD', y: 2023, type: 'giao_trinh', st: 'da_xuat_ban', score: 90, title: 'Giáo trình Nguyên lý Thiết kế Nội thất Sinh thái và Vật liệu Bản địa', course: 'ID2015', credits: 3, major: 'Thiết kế nội thất' },
    { u: 'MTUD', y: 2024, type: 'tham_khao', st: 'da_xuat_ban', score: 85, title: 'Nghệ thuật Tạo hình Hoa văn Thổ cẩm Mường – Thái trong Thiết kế Đồ họa & Thời trang', isbn: '978-604-88-7712-1', pub: 'NXB Mỹ thuật' },
    { u: 'MTUD', y: 2025, type: 'giao_trinh', st: 'da_nghiem_thu', score: 83, title: 'Giáo trình Quản trị Nghiệp vụ Khách sạn và Khu nghỉ dưỡng Bền vững', course: 'HM3010', credits: 3, major: 'Quản trị khách sạn' },
  ];

  const matDocs = [];
  MATERIAL_SPECS.forEach((m, idx) => {
    const mType = m.realType || m.type;
    const code = `TL-${m.u}-${m.y}-${String(15 + idx).padStart(3, '0')}`;
    if (existingMatCodes.has(code)) return;
    existingMatCodes.add(code);
    const uDoc = unitByCode.get(m.u);
    const lecs = lecturersByUnit[m.u];
    if (!uDoc || lecs.length === 0) return;

    const editor = lecs[idx % lecs.length];
    const coEditor = lecs[(idx + 1) % lecs.length];
    const members = [snapPerson(editor, 'chu_bien')];
    if (coEditor && String(coEditor._id) !== String(editor._id)) {
      members.push(snapPerson(coEditor, 'dong_chu_bien'));
    }

    let councilEvaluation = {};
    if (typeof m.score === 'number') {
      const grade = suggestEvaluationGrade(m.score, 'teaching_material');
      councilEvaluation = {
        decisionNumber: `${80 + idx}/QĐ-HĐGT-${m.y}`,
        evaluationDate: new Date(`${m.y}-10-20T00:00:00.000Z`),
        members: [snapPerson(lecs[(idx + 2) % lecs.length] || editor, 'chu_tich')],
        averageScore: m.score,
        gradeCode: grade?.code || 'dat_chinh_sua',
        gradeLabel: grade?.label || 'Đạt nhưng cần chỉnh sửa',
        comments: 'Hội đồng thẩm định theo thang điểm riêng dành cho Giáo trình & Học liệu (Mục 7).',
      };
    }

    let endDate = new Date(`${m.y}-11-30T00:00:00.000Z`);
    if (typeof m.dueDays === 'number') {
      endDate = new Date(Date.now() + m.dueDays * 24 * 3600 * 1000);
    }

    matDocs.push({
      code,
      materialType: mType,
      title: m.title,
      titleNormalized: normalizeVietnamese(m.title),
      unitId: uDoc._id,
      members,
      editorNameNormalized: members.map((x) => normalizeVietnamese(x.fullName)).join(' '),
      publishYear: m.y,
      startDate: new Date(`${m.y}-02-10T00:00:00.000Z`),
      endDate,
      pageCount: 180 + (idx % 6) * 45,
      budget: 18_000_000 + (idx % 4) * 5_000_000,
      status: m.st,
      language: idx % 5 === 0 ? 'song_ngu' : 'tieng_viet',
      editionType: idx % 4 === 0 ? 'tai_ban' : 'lan_dau',
      courseCode: m.course || '',
      courseName: m.title,
      credits: m.credits || null,
      majorName: m.major || '',
      managingFaculty: uDoc.name,
      councilEvaluation,
      isbn: m.isbn || '',
      publisher: m.pub || 'NXB Đại học Quốc gia Hà Nội',
      formatType: mType === 'hoc_lieu_so' ? 'ban_so' : 'ca_hai',
      field: UNIT_RESEARCH_FIELD[m.u],
      summary: `Học liệu phục vụ đào tạo chuẩn đầu ra tại ${uDoc.name} – Trường ĐH Victoria Hòa Bình.`,
    });
  });

  if (matDocs.length > 0) {
    await TeachingMaterial.insertMany(matDocs, { ordered: false });
    console.log(`[Seed 5Y] Đã khởi tạo ${matDocs.length} Giáo trình, Học liệu số & Sách chuyên khảo 5 năm.`);
  }

  // ==================== 10. SỞ HỮU TRÍ TUỆ (F05) & TRIỂN LÃM / SỰ KIỆN KHCN (F06) 5 NĂM (M08) ====================
  const existingIpCodes = new Set(
    (await IpAsset.find({}).select('code').lean()).map((a) => a.code)
  );
  const IP_SPECS = [
    { u: 'CNTT', y: 2022, type: 'quyen_tac_gia', st: 'da_cap_bang', name: 'Phần mềm cổng dữ liệu học thuật và tra cứu luận văn số VHB Scholar' },
    { u: 'CNTT', y: 2023, type: 'giai_phap_huu_ich', st: 'da_cap_bang', name: 'Thiết bị giám sát nhiệt độ khối pin xe điện và cảnh báo cháy sớm qua IoT' },
    { u: 'CNTT', y: 2024, type: 'sang_che', st: 'da_cap_bang', name: 'Phương pháp nén mô hình thị giác máy tính chạy trên vi điều khiển công suất thấp' },
    { u: 'CNTT', y: 2025, type: 'quyen_tac_gia', st: 'da_cap_bang', name: 'Phần mềm mô phỏng 3D tương tác di sản văn hóa dân tộc Mường Hòa Bình', withStudent: true },
    { u: 'CNTT', y: 2026, type: 'sang_che', st: 'tham_dinh_noi_dung', name: 'Hệ thống định tuyến cảm biến không dây tự phục hồi cảnh báo lũ quét miền núi' },
    { u: 'YD', y: 2022, type: 'giai_phap_huu_ich', st: 'da_cap_bang', name: 'Quy trình chiết xuất cao định chuẩn giàu flavonoid từ lá xạ đen Hòa Bình' },
    { u: 'YD', y: 2023, type: 'nhan_hieu', st: 'da_cap_bang', name: 'Nhãn hiệu chứng nhận thảo dược chăm sóc sức khỏe VHB Herbals Tây Bắc' },
    { u: 'YD', y: 2024, type: 'sang_che', st: 'da_cap_bang', name: 'Chế phẩm viên nang hỗ trợ bảo vệ tế bào gan từ tổ hợp dược liệu bản địa và quy trình bào chế' },
    { u: 'YD', y: 2025, type: 'giai_phap_huu_ich', st: 'chap_nhan_hop_le', name: 'Công thức muối ngâm chân thảo dược cổ truyền hỗ trợ cải thiện giấc ngủ người cao tuổi', withStudent: true },
    { u: 'YD', y: 2026, type: 'sang_che', st: 'da_nop_don', name: 'Quy trình vi bao tinh dầu sả chanh Tây Bắc ứng dụng trong dược mỹ phẩm kháng khuẩn' },
    { u: 'KTQT', y: 2023, type: 'quyen_tac_gia', st: 'da_cap_bang', name: 'Bộ phần mềm bảng điều khiển chỉ số logistics xanh và tính toán phát thải chuỗi cung ứng', withStudent: true },
    { u: 'KTQT', y: 2025, type: 'nhan_hieu', st: 'tu_choi_huy', name: 'Nhãn hiệu sàn kết nối nông sản EcoWest (Đơn rút để điều chỉnh nhóm phân loại Nice)' },
    { u: 'NNTT', y: 2024, type: 'quyen_tac_gia', st: 'da_cap_bang', name: 'Ngân hàng học liệu đa phương tiện song ngữ Việt – Anh – Trung về du lịch văn hóa Hòa Bình', withStudent: true },
    { u: 'MTUD', y: 2023, type: 'kieu_dang_cong_nghiep', st: 'da_cap_bang', name: 'Kiểu dáng công nghiệp bộ bàn ghế nội thất lắp ghép từ tre ép biến tính Tây Bắc' },
    { u: 'MTUD', y: 2025, type: 'kieu_dang_cong_nghiep', st: 'da_cap_bang', name: 'Kiểu dáng công nghiệp hộp quà tặng sinh thái họa tiết cạp váy Mường', withStudent: true },
  ];

  const ipDocs = [];
  IP_SPECS.forEach((ip, idx) => {
    const code = `SH-${ip.u}-${ip.y}-${String(10 + idx).padStart(3, '0')}`;
    if (existingIpCodes.has(code)) return;
    existingIpCodes.add(code);
    const uDoc = unitByCode.get(ip.u);
    const lecs = lecturersByUnit[ip.u];
    const stus = studentsByUnit[ip.u];
    if (!uDoc || lecs.length === 0) return;

    const lead = lecs[idx % lecs.length];
    const authors = [snapPerson(lead, 'tac_gia_chinh')];
    if (ip.withStudent && stus.length > 0) {
      const stu = stus[(idx * 9) % stus.length];
      authors.push({
        personId: stu._id,
        code: stu.code,
        fullName: stu.fullName,
        unitName: uDoc.name,
        email: stu.email,
        role: 'dong_tac_gia',
      });
    }

    ipDocs.push({
      code,
      name: ip.name,
      nameNormalized: normalizeVietnamese(ip.name),
      ipType: ip.type,
      applicationNumber: `${ip.y}-ĐK-${2010 + idx}`,
      certificateNumber: ip.st === 'da_cap_bang' ? `VB-${ip.y}-${8810 + idx}` : '',
      filingDate: new Date(`${ip.y}-03-15T00:00:00.000Z`),
      grantDate: ip.st === 'da_cap_bang' ? new Date(`${ip.y}-11-10T00:00:00.000Z`) : null,
      publishYear: ip.y,
      ownerName: 'Trường Đại học Victoria Hòa Bình',
      unitId: uDoc._id,
      authors,
      authorsNormalized: authors.map((a) => normalizeVietnamese(a.fullName)).join(' '),
      status: ip.st,
      summary: `Tài sản trí tuệ phát triển từ kết quả nghiên cứu ứng dụng của ${uDoc.name}.`,
    });
  });

  if (ipDocs.length > 0) {
    await IpAsset.insertMany(ipDocs, { ordered: false });
  }

  const existingEvCodes = new Set(
    (await Event.find({}).select('code').lean()).map((e) => e.code)
  );
  const evDocs = [];
  const evTypes = ['hoi_thao', 'trien_lam', 'hoi_nghi', 'toa_dam'];
  let evIdx = 0;

  for (const ayObj of ACADEMIC_YEARS_5Y) {
    for (const uCode of ['CNTT', 'YD', 'KTQT', 'MTUD']) {
      evIdx += 1;
      const code = `SK-${uCode}-${ayObj.year}-${String(10 + evIdx).padStart(3, '0')}`;
      if (existingEvCodes.has(code)) continue;
      existingEvCodes.add(code);
      const uDoc = unitByCode.get(uCode);
      const lecs = lecturersByUnit[uCode];
      const stus = studentsByUnit[uCode];
      if (!uDoc || lecs.length === 0) continue;

      const eType = evTypes[evIdx % evTypes.length];
      const eStatus =
        ayObj.year < 2026
          ? evIdx % 13 === 0
            ? 'huy_bo'
            : 'da_ket_thuc'
          : evIdx % 3 === 0
            ? 'ke_hoach'
            : evIdx % 3 === 1
              ? 'dang_dien_ra'
              : 'da_ket_thuc';

      const name =
        eType === 'trien_lam'
          ? `Triển lãm Sản phẩm Đổi mới Sáng tạo & Khởi nghiệp Sinh viên ${uDoc.name} năm ${ayObj.year}`
          : eType === 'hoi_thao'
            ? `Hội thảo Khoa học Chuyên đề Nghiên cứu Ứng dụng ${uDoc.name} lần thứ ${ayObj.year - 2021}`
            : eType === 'hoi_nghi'
              ? `Hội nghị Tổng kết Hoạt động KHCN Giảng viên & Sinh viên ${uDoc.name} (${ayObj.ay})`
              : `Tọa đàm Kết nối Doanh nghiệp và Chuyển giao Kết quả Nghiên cứu ${uDoc.name} ${ayObj.year}`;

      const participants = [snapPerson(lecs[evIdx % lecs.length], 'truong_ban_to_chuc')];
      if (stus.length > 0) {
        const stu = stus[(evIdx * 6) % stus.length];
        participants.push({
          personId: stu._id,
          code: stu.code,
          fullName: stu.fullName,
          unitName: uDoc.name,
          role: 'tac_gia_trung_bay',
        });
      }

      evDocs.push({
        code,
        name,
        nameNormalized: normalizeVietnamese(name),
        eventType: eType,
        level: evIdx % 4 === 0 ? 'Cấp Quốc gia' : evIdx % 5 === 0 ? 'Cấp Quốc tế' : 'Cấp Trường',
        organizer: `${uDoc.name} – Trường Đại học Victoria Hòa Bình`,
        unitId: uDoc._id,
        eventYear: ayObj.year,
        startDate: new Date(`${ayObj.year}-11-15T00:00:00.000Z`),
        endDate: new Date(`${ayObj.year}-11-16T00:00:00.000Z`),
        location: 'Hội trường Lớn – Trường Đại học Victoria Hòa Bình',
        participants,
        exhibitedProducts: 'Các mô hình sản phẩm đề tài KHCN giảng viên và dự án khởi nghiệp sinh viên tiêu biểu.',
        status: eStatus,
        summary: `Sự kiện học thuật thường niên của ${uDoc.name} trong năm học ${ayObj.ay}.`,
      });
    }
  }

  if (evDocs.length > 0) {
    await Event.insertMany(evDocs, { ordered: false });
  }

  // ==================== 11. NHÓM NGHIÊN CỨU 5 KHOA (2022–2026 · M09) ====================
  const existingRgCodes = new Set(
    (await ResearchGroup.find({}).select('code').lean()).map((g) => g.code)
  );
  const RG_SPECS = [
    { u: 'CNTT', y: 2022, type: 'nhom_manh', st: 'dang_hoat_dong', name: 'Nhóm Nghiên cứu Trí tuệ Nhân tạo, Thị giác Máy tính & Hệ thống Nhúng Ô tô Điện' },
    { u: 'CNTT', y: 2024, type: 'nhom_tiem_nang', st: 'dang_hoat_dong', name: 'Nhóm Nghiên cứu An toàn Không gian mạng & Hạ tầng Đại học Số' },
    { u: 'YD', y: 2022, type: 'nhom_manh', st: 'dang_hoat_dong', name: 'Nhóm Nghiên cứu Dược liệu Bản địa Tây Bắc & Bào chế Thuốc Cổ truyền Hiện đại' },
    { u: 'YD', y: 2023, type: 'nhom_manh', st: 'dang_hoat_dong', name: 'Nhóm Nghiên cứu Lâm sàng Liên ngành Nội khoa – Phục hồi Chức năng – Điều dưỡng Cộng đồng' },
    { u: 'YD', y: 2025, type: 'nhom_tiem_nang', st: 'tam_dung', name: 'Nhóm Nghiên cứu Tin Sinh học & Chẩn đoán Hình ảnh Y khoa (Đang kiện toàn nhân sự)' },
    { u: 'KTQT', y: 2022, type: 'nhom_manh', st: 'dang_hoat_dong', name: 'Nhóm Nghiên cứu Chuỗi Cung ứng Xanh, Kinh tế Tuần hoàn & Thương mại Số Tây Bắc' },
    { u: 'KTQT', y: 2023, type: 'nhom_tiem_nang', st: 'ngung_hoat_dong', name: 'Nhóm Nghiên cứu Tài chính Vi mô Nông thôn (Đã hoàn thành sứ mệnh giai đoạn 2023–2025)' },
    { u: 'NNTT', y: 2023, type: 'nhom_manh', st: 'dang_hoat_dong', name: 'Nhóm Nghiên cứu Pháp luật Kinh tế Số, Ngôn ngữ Ứng dụng & Truyền thông Văn hóa Bản địa' },
    { u: 'MTUD', y: 2023, type: 'nhom_tiem_nang', st: 'dang_hoat_dong', name: 'Nhóm Nghiên cứu Thiết kế Bền vững, Bảo tồn Thổ cẩm Tây Bắc & Du lịch Sinh thái Cộng đồng' },
  ];

  const rgDocs = [];
  RG_SPECS.forEach((rg, idx) => {
    const code = `NC-${rg.u}-${rg.y}-${String(10 + idx).padStart(3, '0')}`;
    if (existingRgCodes.has(code)) return;
    existingRgCodes.add(code);
    const uDoc = unitByCode.get(rg.u);
    const lecs = lecturersByUnit[rg.u];
    const stus = studentsByUnit[rg.u];
    if (!uDoc || lecs.length === 0) return;

    const leader = lecs[0];
    const sec = lecs[1 % lecs.length];
    const members = [snapPerson(leader, 'truong_nhom')];
    if (sec && String(sec._id) !== String(leader._id)) {
      members.push(snapPerson(sec, 'thu_ky_nhom'));
    }
    if (stus.length > 0) {
      const topStu = stus[idx % stus.length];
      members.push({
        personId: topStu._id,
        code: topStu.code,
        fullName: topStu.fullName,
        unitName: uDoc.name,
        email: topStu.email,
        role: 'thanh_vien',
      });
    }

    rgDocs.push({
      code,
      name: rg.name,
      nameNormalized: normalizeVietnamese(rg.name),
      groupType: rg.type,
      unitId: uDoc._id,
      establishedYear: rg.y,
      decisionNumber: `${140 + idx}/QĐ-VHB-NC`,
      decisionDate: new Date(`${rg.y}-05-12T00:00:00.000Z`),
      members,
      leaderNameNormalized: normalizeVietnamese(leader.fullName),
      researchDirections: `Nghiên cứu liên ngành mũi nhọn của ${uDoc.name}, gắn kết đào tạo thực hành và ươm tạo sinh viên NCKH.`,
      fiveYearPlan: `Giai đoạn ${rg.y}–${rg.y + 5}: Công bố tối thiểu 05 bài báo Scopus/WoS, chủ trì 03 đề tài các cấp và hướng dẫn 15 nhóm sinh viên NCKH.`,
      keyOutputsNote: 'Đã công bố nhiều bài báo quốc tế, biên soạn giáo trình và đăng ký văn bằng SHTT.',
      status: rg.st,
    });
  });

  if (rgDocs.length > 0) {
    await ResearchGroup.insertMany(rgDocs, { ordered: false });
  }

  // ==================== 12. LIÊN KẾT MINH CHỨNG ĐÁM MÂY MẪU (UC08 · 0 KB DB) ====================
  const attCount = await Attachment.countDocuments();
  if (attCount < 15) {
    const [sampleProjs, sampleStuProjs, sampleDocs] = await Promise.all([
      Project.find({ deletedAt: null }).select('_id code').limit(12).lean(),
      StudentProject.find({ deletedAt: null }).select('_id code').limit(12).lean(),
      OfficialDocument.find({ deletedAt: null }).select('_id code').limit(10).lean(),
    ]);
    const cloudLinks = [
      ...sampleProjs.map((p, i) => ({
        refModule: 'M04',
        refId: String(p._id),
        storageType: 'link',
        evidenceType: i % 2 === 0 ? 'thuyet_minh' : 'quyet_dinh',
        originalName: `Google Drive – Hồ sơ Thuyết minh & Quyết định giao đề tài ${p.code}.pdf`,
        externalUrl: `https://drive.google.com/file/d/1VhbProject${p.code.replace(/[^A-Z0-9]/g, '')}/view?usp=sharing`,
        provider: 'google_drive',
        mimeType: 'text/uri-list',
        sizeBytes: 0,
        note: 'Minh chứng lưu trữ trên kho Google Drive Phòng QLKH&XB',
      })),
      ...sampleStuProjs.map((sp, i) => ({
        refModule: 'M05',
        refId: String(sp._id),
        storageType: 'link',
        evidenceType: i % 2 === 0 ? 'de_cuong' : 'bai_bao',
        originalName:
          i % 3 === 0
            ? `GitHub Repository – Mã nguồn & Dữ liệu thực nghiệm ${sp.code}`
            : `OneDrive VHB – Báo cáo Tổng kết NCKH Sinh viên ${sp.code}.pdf`,
        externalUrl:
          i % 3 === 0
            ? `https://github.com/vhb-research/${sp.code.toLowerCase()}`
            : `https://onedrive.live.com/view.aspx?resid=${sp.code}`,
        provider: i % 3 === 0 ? 'git' : 'onedrive',
        mimeType: 'text/uri-list',
        sizeBytes: 0,
        note: 'Liên kết minh chứng sản phẩm nhóm sinh viên NCKH',
      })),
      ...sampleDocs.map((d) => ({
        refModule: 'M10',
        refId: String(d._id),
        storageType: 'link',
        evidenceType: 'quyet_dinh',
        originalName: `Văn bản gốc ký số ${d.code}.pdf`,
        externalUrl: `https://drive.google.com/file/d/1VhbOfficialDoc${d.code.replace(/[^A-Z0-9]/g, '')}/view?usp=sharing`,
        provider: 'google_drive',
        mimeType: 'text/uri-list',
        sizeBytes: 0,
        note: 'Bản PDF đóng dấu đỏ lưu trữ điện tử',
      })),
    ];
    if (cloudLinks.length > 0) {
      await Attachment.insertMany(cloudLinks, { ordered: false });
    }
  }

  // ==================== 13. TÍNH & CHỐT BẢNG GIỜ QUY ĐỔI NCKH CHO CẢ 5 NĂM HỌC (2022–2027 · M11) ====================
  const [
    convUnits,
    convPeople,
    allRules,
    allAcceptedProjs,
    allAcceptedStuProjs,
    allPubs,
    allAcceptedMats,
    allGrantedIps,
  ] = await Promise.all([
    Unit.find({ deletedAt: null }).select('_id code name').lean(),
    Person.find({ deletedAt: null })
      .select('_id code personType fullName fullNameNormalized academicDegree unitId isInternal')
      .lean(),
    ConversionRule.find({ deletedAt: null, isLatest: true, isActive: true }).lean(),
    Project.find({ deletedAt: null, status: 'da_nghiem_thu' }).lean(),
    StudentProject.find({ deletedAt: null, status: 'da_nghiem_thu' }).lean(),
    Publication.find({ deletedAt: null }).lean(),
    TeachingMaterial.find({
      deletedAt: null,
      status: { $in: ['da_nghiem_thu', 'da_xuat_ban'] },
    }).lean(),
    IpAsset.find({ deletedAt: null, status: 'da_cap_bang' }).lean(),
  ]);

  const cUnitMap = new Map(convUnits.map((u) => [String(u._id), u]));
  const cPersonById = new Map(convPeople.map((p) => [String(p._id), p]));
  const cPersonByName = new Map(
    convPeople.map((p) => [p.fullNameNormalized || normalizeVietnamese(p.fullName), p])
  );

  // Xóa bản chốt cũ ít dữ liệu ban đầu để tái chốt trọn vẹn 5 năm học với đầy đủ Giảng viên & Sinh viên 5 Khoa
  await ConversionResult.deleteMany({});
  const allConvRows = [];
  const usedRuleIdSet = new Set();

  for (const ayObj of ACADEMIC_YEARS_5Y) {
    // Khớp năm xuất bản đúng theo từng năm học để sản phẩm 5 năm không bị tính trùng sang năm liền kề
    const projsY = allAcceptedProjs.filter((p) => p.academicYear === ayObj.ay);
    const stuProjsY = allAcceptedStuProjs.filter((sp) => sp.academicYear === ayObj.ay);
    const pubsY = allPubs.filter((pub) => pub.publishYear === ayObj.year);
    const matsY = allAcceptedMats.filter((m) => m.publishYear === ayObj.year);
    const ipsY = allGrantedIps.filter((ip) => ip.publishYear === ayObj.year);

    const products = normalizeEligibleProducts({
      projects: projsY,
      studentProjects: stuProjsY,
      publications: pubsY,
      teachingMaterials: matsY,
      ipAssets: ipsY,
      unitMap: cUnitMap,
      personById: cPersonById,
      personByName: cPersonByName,
    });

    const calc = executeConversionCalculation({
      products,
      rules: allRules,
      academicYear: ayObj.ay,
    });

    const batchCode = `CHOT-${ayObj.ay}-L1`;
    const finalizedAt = new Date(`${ayObj.endYear === 2027 ? 2026 : ayObj.endYear}-07-15T10:00:00.000Z`);
    for (const a of calc.allocations) {
      usedRuleIdSet.add(String(a.ruleId));
      allConvRows.push({
        ...a,
        personNameNormalized: normalizeVietnamese(a.personName),
        sourceTitleNormalized: normalizeVietnamese(a.sourceTitle),
        batchCode,
        isLatestBatch: true,
        finalizedAt,
      });
    }
  }

  if (allConvRows.length > 0) {
    await ConversionResult.insertMany(allConvRows, { ordered: false });
    await ConversionRule.updateMany(
      { _id: { $in: Array.from(usedRuleIdSet) } },
      { $set: { isLockedBySnapshot: true } }
    );
    console.log(`[Seed 5Y] Đã chốt sổ quy đổi giờ chuẩn NCKH 5 năm học (${allConvRows.length} bản ghi phân bổ giờ/điểm).`);
  }

  // ==================== 13B. LÀM SẠCH HỒ SƠ SV & BỔ SUNG QUY TRÌNH ĐỀ XUẤT 3 CẤP + PHIẾU CHẤM HĐ (A1, A2, A3) ====================
  await Person.collection.updateMany(
    { personType: 'student' },
    { $unset: { profileNote: '', profileRequirement: '' } }
  );

  // Đảm bảo toàn bộ sinh viên đều có số điện thoại học thuật sạch sẽ
  const missingPhoneStudents = await Person.find({
    deletedAt: null,
    personType: 'student',
    $or: [{ phone: '' }, { phone: null }],
  })
    .select('_id code')
    .lean();
  if (missingPhoneStudents.length > 0) {
    const phoneOps = missingPhoneStudents.map((st, idx) => ({
      updateOne: {
        filter: { _id: st._id },
        update: {
          $set: {
            phone: `09${String(12000000 + ((idx * 7919) % 87000000)).padStart(8, '0')}`,
          },
        },
      },
    }));
    await Person.bulkWrite(phoneOps, { ordered: false });
  }

  // Gắn điểm thành viên Hội đồng chi tiết (Chủ tịch / Phản biện / Ủy viên / Thư ký) cho các đề tài & giáo trình đã nghiệm thu
  const buildMemberScores = (avgScore, members = []) => {
    const base = Number(avgScore) || 85;
    const offsets = [1.5, -1.0, 0.5, -1.0, 0];
    const roleComments = {
      chu_tich: 'Đề tài bám sát mục tiêu nghiên cứu, phương pháp tin cậy, đồng ý nghiệm thu.',
      phan_bien_1: 'Số liệu thực nghiệm đầy đủ, cần biên tập kỹ hơn phần tài liệu tham khảo.',
      phan_bien_2: 'Báo cáo tổng kết rõ ràng, có giá trị ứng dụng thực tiễn tại ĐH Victoria Hòa Bình.',
      uy_vien: 'Đảm bảo tiến độ và sản phẩm đầu ra theo thuyết minh được duyệt.',
      thu_ky: 'Hồ sơ minh chứng và biên bản giải trình hoàn thiện đúng quy chế KHCN.',
    };
    return members.map((m, idx) => {
      if (typeof m.score === 'number') return m;
      const raw = Math.min(100, Math.max(55, Math.round((base + (offsets[idx % offsets.length] || 0)) * 10) / 10));
      return {
        ...m,
        score: raw,
        comment: m.comment || roleComments[m.role] || 'Đạt yêu cầu chuyên môn của Hội đồng.',
      };
    });
  };

  for (const ModelRef of [Project, StudentProject, TeachingMaterial]) {
    const docsWithCouncil = await ModelRef.find({
      deletedAt: null,
      'councilEvaluation.members.0': { $exists: true },
    })
      .select('_id councilEvaluation')
      .lean();

    const councilOps = [];
    for (const d of docsWithCouncil) {
      const members = d.councilEvaluation?.members || [];
      if (members.some((m) => typeof m.score !== 'number')) {
        const enrichedMembers = buildMemberScores(d.councilEvaluation?.averageScore, members);
        const avg =
          Math.round(
            (enrichedMembers.reduce((s, m) => s + (Number(m.score) || 0), 0) / enrichedMembers.length) *
              100
          ) / 100;
        councilOps.push({
          updateOne: {
            filter: { _id: d._id },
            update: {
              $set: {
                'councilEvaluation.members': enrichedMembers,
                'councilEvaluation.averageScore': avg,
              },
            },
          },
        });
      }
    }
    if (councilOps.length > 0) {
      await ModelRef.bulkWrite(councilOps, { ordered: false });
    }
  }

  // Đồng bộ làm giàu toàn bộ trường chuyên sâu Đề tài NCKH Giảng viên (M04) cho cả dữ liệu 5 năm đã seed
  const PARTNER_BY_UNIT_CODE = {
    CNTT: [
      {
        name: 'Viễn thông Hòa Bình (VNPT Hòa Bình)',
        organizationType: 'Doanh nghiệp Công nghệ – Viễn thông',
        contactPerson: 'KS. Nguyễn Thành Nam – Phó Giám đốc Trung tâm CNTT',
        phone: '02183852999',
        address: 'Đường Trần Hưng Đạo, TP. Hòa Bình, Tỉnh Hòa Bình',
        transferContent: 'Thử nghiệm tích hợp mô-đun phần mềm AI/IoT và chuyển giao tài liệu kiến trúc kỹ thuật.',
      },
      {
        name: 'Trung tâm Công nghệ thông tin & Truyền thông – Sở TT&TT Hòa Bình',
        organizationType: 'Đơn vị sự nghiệp Sở ban ngành',
        contactPerson: 'ThS. Bùi Quang Huy',
        phone: '02183854112',
        address: 'Phường Phương Lâm, TP. Hòa Bình, Tỉnh Hòa Bình',
        transferContent: 'Chuyển giao bộ quy trình bảo mật dữ liệu số và báo cáo thử nghiệm thực địa.',
      },
    ],
    KTQT: [
      {
        name: 'Hiệp hội Doanh nghiệp Tỉnh Hòa Bình',
        organizationType: 'Tổ chức Hiệp hội Doanh nghiệp',
        contactPerson: 'Ông Lê Minh Tuấn – Ban Hỗ trợ SME',
        phone: '02183856333',
        address: 'Phường Đồng Tiến, TP. Hòa Bình, Tỉnh Hòa Bình',
        transferContent: 'Chuyển giao bộ chỉ số đánh giá chuyển đổi số, quản trị ESG và cẩm nang logistics xanh.',
      },
      {
        name: 'Trung tâm Khuyến công & Tư vấn Phát triển Công nghiệp Hòa Bình',
        organizationType: 'Cơ quan xúc tiến thương mại địa phương',
        contactPerson: 'ThS. Hoàng Thị Lan',
        phone: '02183853771',
        address: 'Đường Cù Chính Lan, TP. Hòa Bình, Tỉnh Hòa Bình',
        transferContent: 'Ứng dụng mô hình phát triển thương hiệu nông sản OCOP trên sàn thương mại điện tử.',
      },
    ],
    YD: [
      {
        name: 'Bệnh viện Đa khoa Tỉnh Hòa Bình',
        organizationType: 'Bệnh viện Đa khoa Tuyến Tỉnh',
        contactPerson: 'BSCKII. Đinh Văn Hùng – Phòng Kế hoạch Tổng hợp',
        phone: '02183896545',
        address: 'Phường Đồng Tiến, TP. Hòa Bình, Tỉnh Hòa Bình',
        transferContent: 'Phối hợp khảo sát lâm sàng, chuẩn hóa phác đồ chăm sóc điều dưỡng và dược lâm sàng.',
      },
      {
        name: 'Trung tâm Kiểm soát Bệnh tật (CDC) Tỉnh Hòa Bình',
        organizationType: 'Cơ sở Y tế Dự phòng Tuyến Tỉnh',
        contactPerson: 'ThS.BS. Quách Thị Mai',
        phone: '02183852418',
        address: 'TP. Hòa Bình, Tỉnh Hòa Bình',
        transferContent: 'Chuyển giao tài liệu truyền thông y tế cộng đồng và quy trình sàng lọc dược liệu bản địa.',
      },
    ],
    NNTT: [
      {
        name: 'Sở Tư pháp Tỉnh Hòa Bình',
        organizationType: 'Cơ quan Quản lý Nhà nước địa phương',
        contactPerson: 'ThS. Phạm Văn Kiên – Phòng Phổ biến GDPL',
        phone: '02183852309',
        address: 'Phường Phương Lâm, TP. Hòa Bình, Tỉnh Hòa Bình',
        transferContent: 'Cung cấp báo cáo kiến nghị hoàn thiện pháp luật thương mại điện tử và bảo vệ dữ liệu cá nhân.',
      },
      {
        name: 'Đài Phát thanh và Truyền hình Tỉnh Hòa Bình',
        organizationType: 'Cơ quan Báo chí – Truyền thông',
        contactPerson: 'Nhà báo Bùi Thu Hà',
        phone: '02183852186',
        address: 'TP. Hòa Bình, Tỉnh Hòa Bình',
        transferContent: 'Phối hợp sản xuất chuyên mục truyền thông số quảng bá văn hóa bản địa vùng Tây Bắc.',
      },
    ],
    MTUD: [
      {
        name: 'Sở Văn hóa, Thể thao và Du lịch Tỉnh Hòa Bình',
        organizationType: 'Cơ quan Quản lý Văn hóa – Du lịch',
        contactPerson: 'ThS. Đinh Thị Thảo – Phòng Quản lý Du lịch',
        phone: '02183852604',
        address: 'Đại lộ Thịnh Lang, TP. Hòa Bình, Tỉnh Hòa Bình',
        transferContent: 'Chuyển giao bộ nhận diện thương hiệu số và mẫu thiết kế sản phẩm du lịch cộng đồng Mai Châu.',
      },
      {
        name: 'Hợp tác xã Dệt thổ cẩm & Du lịch Cộng đồng Bản Lác – Mai Châu',
        organizationType: 'Hợp tác xã Văn hóa – Du lịch địa phương',
        contactPerson: 'Nghệ nhân Hà Thị Vân',
        phone: '0915246810',
        address: 'Xã Chiềng Châu, Huyện Mai Châu, Tỉnh Hòa Bình',
        transferContent: 'Ứng dụng họa tiết thổ cẩm Mường – Thái vào thiết kế thời trang và không gian nghỉ dưỡng xanh.',
      },
    ],
  };

  const METHODOLOGY_BY_UNIT = {
    CNTT: 'Kết hợp nghiên cứu thực nghiệm phần mềm, huấn luyện và kiểm chứng mô hình học máy trên tập dữ liệu thực tế, kiểm thử hiệu năng – bảo mật và đánh giá thử nghiệm có đối chứng tại đơn vị triển khai.',
    KTQT: 'Kết hợp nghiên cứu định tính (phỏng vấn sâu chuyên gia, thảo luận nhóm doanh nghiệp) và phân tích định lượng mô hình cấu trúc tuyến tính SEM/kinh tế lượng trên dữ liệu khảo sát thực địa tại tỉnh Hòa Bình.',
    YD: 'Thiết kế nghiên cứu mô tả cắt ngang kết hợp can thiệp/thử nghiệm tiền lâm sàng tuân thủ quy chuẩn Đạo đức nghiên cứu Y sinh học, xử lý thống kê y học trên phần mềm SPSS/R.',
    NNTT: 'Phương pháp phân tích luật học so sánh, tổng hợp án lệ/văn bản quy phạm pháp luật kết hợp khảo sát xã hội học và phân tích diễn ngôn truyền thông đa phương tiện.',
    MTUD: 'Phương pháp điền dã mỹ thuật học – văn hóa bản địa, phác thảo tạo hình số 2D/3D, chế tác mẫu thử vật liệu bền vững và lấy ý kiến thẩm định của hội đồng nghệ thuật – doanh nghiệp du lịch.',
  };

  const allLecturerProjects = await Project.find({}).sort({ code: 1 }).lean();
  const lecturerEnrichOps = [];

  for (let idx = 0; idx < allLecturerProjects.length; idx += 1) {
    const prj = allLecturerProjects[idx];
    // Chỉ bổ sung cho các đề tài chưa có contractNumber & thesisDetails.objectives để đảm bảo idempotent
    if (prj.contractNumber && prj.thesisDetails?.objectives) continue;

    const uDoc = unitById.get(String(prj.unitId)) || unitByCode.get('CNTT');
    const uCode = uDoc?.code || 'CNTT';
    const yearNum = Number(String(prj.academicYear || '2026-2027').slice(0, 4)) || 2026;
    const seqNo = String(idx + 1).padStart(2, '0');
    const isApprovedLifecycle = !['de_xuat'].includes(prj.status);

    const durationMonths =
      prj.level === 'Cấp Quốc gia'
        ? 24
        : prj.level === 'Cấp Bộ/Tỉnh'
          ? 18
          : prj.level === 'Hợp tác Doanh nghiệp' && idx % 2 === 0
            ? 18
            : 12;

    const startDt = prj.startDate
      ? new Date(prj.startDate)
      : new Date(`${yearNum}-09-15T00:00:00.000Z`);
    const signedDt = new Date(startDt.getTime());
    const decisionDt = new Date(startDt.getTime() - 5 * 24 * 3600 * 1000);

    const contractNumber = isApprovedLifecycle
      ? `${seqNo}/${yearNum}/HĐ-KHCN-VHB`
      : '';
    const assignmentDecisionNo = isApprovedLifecycle
      ? `${120 + idx}/QĐ-VHB`
      : '';

    let midtermReportStatus = 'chua_den_ky';
    if (prj.status === 'da_nghiem_thu') {
      midtermReportStatus = 'dat_yeu_cau';
    } else if (prj.status === 'dang_thuc_hien') {
      const mPool = ['dat_yeu_cau', 'da_nop', 'chua_den_ky', 'can_bo_sung'];
      midtermReportStatus = mPool[idx % mPool.length];
    } else if (prj.status === 'tam_dung') {
      midtermReportStatus = 'can_bo_sung';
    }

    // Cơ cấu nguồn kinh phí: Tổng budget giữ nguyên 100% để khớp tuyệt đối với phiếu Giải ngân đã lập
    const totalBudget = Number(prj.budget) || 0;
    const hasCounterpart =
      totalBudget >= 40_000_000 &&
      (prj.level === 'Hợp tác Doanh nghiệp' || prj.level === 'Cấp Bộ/Tỉnh' || idx % 4 === 0);
    const counterpartBudget = hasCounterpart
      ? Math.round((totalBudget * 0.3) / 1_000_000) * 1_000_000
      : 0;
    const schoolBudget = Math.max(0, totalBudget - counterpartBudget);
    const counterpartSource = hasCounterpart
      ? prj.level === 'Cấp Bộ/Tỉnh'
        ? 'Ngân sách Sự nghiệp KH&CN Tỉnh Hòa Bình đồng tài trợ'
        : 'Kinh phí đối ứng từ Doanh nghiệp / Đơn vị phối hợp thụ hưởng'
      : '';

    // Đơn vị đối tác phối hợp / thụ hưởng chuyển giao (~60% đề tài Giảng viên)
    const partnerCandidates = PARTNER_BY_UNIT_CODE[uCode] || PARTNER_BY_UNIT_CODE.CNTT;
    const attachPartner =
      prj.level === 'Hợp tác Doanh nghiệp' ||
      prj.level === 'Cấp Bộ/Tỉnh' ||
      idx % 2 === 0;
    const partnerOrganization = attachPartner
      ? partnerCandidates[idx % partnerCandidates.length]
      : {
          name: '',
          organizationType: '',
          contactPerson: '',
          phone: '',
          address: '',
          transferContent: '',
        };

    // Gia hạn tiến độ mẫu (~20% đề tài đã duyệt để kiểm thử thực tế gia hạn tối đa 2 lần)
    const extensions = [];
    if (isApprovedLifecycle && prj.endDate && idx % 5 === 1) {
      const currentEnd = new Date(prj.endDate);
      const prevEnd = new Date(currentEnd.getTime());
      prevEnd.setUTCMonth(prevEnd.getUTCMonth() - 3);
      const extDecisionDate = new Date(prevEnd.getTime() - 12 * 24 * 3600 * 1000);
      extensions.push({
        extensionNo: 1,
        decisionNo: `${210 + idx}/QĐ-GH-QLKH`,
        decisionDate: extDecisionDate,
        extendedMonths: 3,
        previousEndDate: prevEnd,
        extendedEndDate: currentEnd,
        reason:
          'Bổ sung cỡ mẫu khảo sát thực địa tại đơn vị đối tác và chờ phản biện vòng 2 bài báo tạp chí chuyên ngành.',
      });
    }

    const thesisDetails = {
      urgencyAndOverview: `Xuất phát từ yêu cầu đổi mới chất lượng đào tạo gắn với thực tiễn phát triển kinh tế – xã hội tỉnh Hòa Bình và vùng Tây Bắc, nhiệm vụ "${prj.titleVi}" tổng quan hệ thống các công trình trong và ngoài nước giai đoạn 2020–${yearNum}, chỉ rõ khoảng trống nghiên cứu cần giải quyết tại ${uDoc?.name || 'Trường ĐH Victoria Hòa Bình'}.`,
      objectives: `Xây dựng cơ sở lý luận, mô hình/quy trình thực nghiệm hoàn chỉnh và bộ sản phẩm ứng dụng phục vụ trực tiếp công tác giảng dạy đại học, chuyển giao công nghệ của ${uDoc?.name || 'Khoa chuyên môn'}.`,
      scopeAndSubjects: `Phạm vi triển khai trong năm học ${prj.academicYear || '2026-2027'} (${durationMonths} tháng) tại Trường Đại học Victoria Hòa Bình${partnerOrganization.name ? ` và đơn vị phối hợp ${partnerOrganization.name}` : ''}.`,
      methodology: METHODOLOGY_BY_UNIT[uCode] || METHODOLOGY_BY_UNIT.CNTT,
      expectedImpact:
        'Nâng cao năng lực nghiên cứu của đội ngũ giảng viên, đóng góp bài báo khoa học chuẩn Hội đồng Giáo sư Nhà nước / Scopus, đồng thời làm tài liệu tham khảo trực tiếp cho sinh viên và chuyển giao thực tiễn.',
    };

    const enrichedOutputs = {
      scientific: {
        enabled: true,
        description:
          prj.level === 'Cấp Quốc gia' || prj.level === 'Cấp Bộ/Tỉnh'
            ? '01 bài báo quốc tế Scopus/WoS + 02 bài báo tạp chí tính điểm HĐGSNN + Báo cáo tổng kết'
            : '01–02 bài báo đăng tạp chí khoa học chuyên ngành có ISSN (tính điểm HĐGSNN) + Báo cáo tổng kết',
      },
      training: {
        enabled: true,
        description:
          idx % 3 === 0
            ? 'Hướng dẫn 01 nhóm Sinh viên NCKH cùng hướng đề tài + Đăng ký 01 quyền tác giả/SHTT'
            : 'Hỗ trợ hướng dẫn 01 nhóm Sinh viên NCKH / Khóa luận tốt nghiệp và bổ sung học liệu chuyên ngành',
      },
      application: {
        enabled: Boolean(attachPartner || idx % 3 !== 2),
        description: partnerOrganization.name
          ? `Biên bản bàn giao sản phẩm/quy trình ứng dụng thực tế tại ${partnerOrganization.name}`
          : 'Quy trình / Mô hình phần mềm triển khai phục vụ đào tạo và quản lý tại Trường ĐH Victoria Hòa Bình',
      },
    };

    lecturerEnrichOps.push({
      updateOne: {
        filter: { _id: prj._id },
        update: {
          $set: {
            durationMonths,
            contractNumber,
            contractSignedDate: isApprovedLifecycle ? signedDt : null,
            assignmentDecisionNo,
            assignmentDecisionDate: isApprovedLifecycle ? decisionDt : null,
            midtermReportStatus,
            schoolBudget,
            counterpartBudget,
            counterpartSource,
            partnerOrganization,
            thesisDetails,
            extensions,
            outputs: enrichedOutputs,
          },
        },
      },
    });
  }

  if (lecturerEnrichOps.length > 0) {
    await Project.bulkWrite(lecturerEnrichOps, { ordered: false });
    console.log(
      `[Seed 5Y] Đã chuẩn hóa hồ sơ chuyên sâu Đề tài Giảng viên (Hợp đồng, Thuyết minh, Đối ứng, Đối tác & Gia hạn) cho ${lecturerEnrichOps.length} đề tài M04.`
    );
  }

  // Gắn trạng thái Quy trình Đề xuất trực tuyến 3 cấp (A2) cho các đề tài ở trạng thái 'de_xuat' / 'thuyet_minh'
  const proposedProjects = await Project.find({
    deletedAt: null,
    status: { $in: ['de_xuat', 'thuyet_minh'] },
  })
    .sort({ code: 1 })
    .lean();
  const stageCycle = ['faculty_review', 'office_review', 'revision_requested'];
  for (let i = 0; i < proposedProjects.length; i += 1) {
    const prj = proposedProjects[i];
    if (prj.proposalWorkflow?.stage && prj.proposalWorkflow.stage !== 'none') continue;
    const stage = stageCycle[i % stageCycle.length];
    const lead = prj.members?.[0];
    await Project.updateOne(
      { _id: prj._id },
      {
        $set: {
          proposalWorkflow: {
            stage,
            submittedByName: lead?.fullName || 'Giảng viên chủ nhiệm',
            submittedAt: new Date('2026-11-10T08:30:00.000Z'),
            proposedBudget: prj.budget || 35000000,
            outlineSummary:
              prj.abstract ||
              'Thuyết minh đề xuất trực tuyến từ Giảng viên: Xác định mục tiêu, phương pháp nghiên cứu và sản phẩm công bố dự kiến.',
            expectedOutputs: '01 bài báo tạp chí chuyên ngành + 01 báo cáo tổng kết ứng dụng tại Trường.',
            facultyReviewerName:
              stage !== 'faculty_review' ? 'Hội đồng Khoa chuyên môn' : '',
            facultyReviewedAt:
              stage !== 'faculty_review' ? new Date('2026-11-18T14:00:00.000Z') : null,
            facultyDecision:
              stage === 'office_review'
                ? 'dong_y'
                : stage === 'revision_requested'
                  ? 'yeu_cau_chinh_sua'
                  : '',
            facultyComment:
              stage === 'office_review'
                ? 'Đề tài phù hợp định hướng nghiên cứu trọng điểm của Khoa, đề nghị Phòng QLKH&XB phê duyệt kinh phí.'
                : stage === 'revision_requested'
                  ? 'Đề nghị bổ sung chi tiết dự toán hóa chất/vật tư và làm rõ cỡ mẫu khảo sát.'
                  : '',
          },
        },
      }
    );
  }

  const proposedStuProjects = await StudentProject.find({
    deletedAt: null,
    status: { $in: ['de_xuat', 'thuyet_minh'] },
  })
    .sort({ code: 1 })
    .lean();
  for (let i = 0; i < proposedStuProjects.length; i += 1) {
    const sp = proposedStuProjects[i];
    if (sp.proposalWorkflow?.stage && sp.proposalWorkflow.stage !== 'none') continue;
    const stage = stageCycle[i % stageCycle.length];
    const lead = sp.members?.[0];
    await StudentProject.updateOne(
      { _id: sp._id },
      {
        $set: {
          proposalWorkflow: {
            stage,
            submittedByName: lead?.fullName || 'Nhóm Sinh viên NCKH',
            submittedAt: new Date('2026-11-12T09:00:00.000Z'),
            proposedBudget: sp.budget || 8000000,
            outlineSummary:
              sp.abstract ||
              'Đề cương NCKH Sinh viên đăng ký trực tuyến có xác nhận chuyên môn của Giảng viên hướng dẫn.',
            expectedOutputs: '01 sản phẩm mẫu / phần mềm thử nghiệm + 01 bài báo Kỷ yếu Hội nghị SV NCKH.',
            facultyReviewerName:
              stage !== 'faculty_review' ? 'Ban Chủ nhiệm Khoa' : '',
            facultyReviewedAt:
              stage !== 'faculty_review' ? new Date('2026-11-20T15:00:00.000Z') : null,
            facultyDecision:
              stage === 'office_review'
                ? 'dong_y'
                : stage === 'revision_requested'
                  ? 'yeu_cau_chinh_sua'
                  : '',
            facultyComment:
              stage === 'office_review'
                ? 'Ý tưởng sinh viên có tính sáng tạo và khả thi cao, Khoa thống nhất trình Trường phê duyệt.'
                : stage === 'revision_requested'
                  ? 'Nhóm SV cần bổ sung kế hoạch phân công nhiệm vụ cụ thể cho từng thành viên.'
                  : '',
          },
        },
      }
    );
  }

  // ==================== 13B. TƯ LIỆU ĐA PHƯƠNG TIỆN MẪU 1 CHẠM (VIDEO DEMO, PDF DRIVE, GITHUB) CHO ĐỀ TÀI M04 & M05 ====================
  const existingMediaRefs = new Set(
    (
      await Attachment.find({
        deletedAt: null,
        refModule: { $in: ['M04', 'M05'] },
      })
        .select('refModule refId')
        .lean()
    ).map((a) => `${a.refModule}:${String(a.refId)}`)
  );

  const topM04ForMedia = await Project.find({ deletedAt: null })
    .sort({ updatedAt: -1 })
    .limit(18)
    .select('_id code titleVi')
    .lean();
  const topM05ForMedia = await StudentProject.find({ deletedAt: null })
    .sort({ updatedAt: -1 })
    .limit(20)
    .select('_id code titleVi projectType')
    .lean();

  const mediaSeedDocs = [];

  for (let i = 0; i < topM04ForMedia.length; i += 1) {
    const prj = topM04ForMedia[i];
    const key = `M04:${String(prj._id)}`;
    if (existingMediaRefs.has(key)) continue;
    existingMediaRefs.add(key);

    mediaSeedDocs.push({
      refModule: 'M04',
      refId: prj._id,
      storageType: 'link',
      evidenceType: 'thuyet_minh',
      originalName: `Thuyet_minh_${prj.code}.pdf`,
      externalUrl: `https://drive.google.com/file/d/1VHB_M04_${prj.code.replace(/[^A-Z0-9]/gi, '_')}/view`,
      provider: 'google_drive',
      mimeType: 'application/pdf',
      sizeBytes: 0,
      note: 'Bản thuyết minh đề tài NCKH Giảng viên lưu trữ đám mây (0 KB DB)',
    });

    if (i % 2 === 0) {
      mediaSeedDocs.push({
        refModule: 'M04',
        refId: prj._id,
        storageType: 'link',
        evidenceType: 'khac',
        originalName: `Video Demo & Báo cáo ${prj.code}`,
        externalUrl: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
        provider: 'youtube',
        mimeType: 'text/uri-list',
        sizeBytes: 0,
        note: 'Video trình diễn kết quả thực nghiệm & mô hình nghiên cứu 16:9',
      });
    }

    if (i % 3 === 0) {
      mediaSeedDocs.push({
        refModule: 'M04',
        refId: prj._id,
        storageType: 'link',
        evidenceType: 'bai_bao',
        originalName: `Bộ dữ liệu & Mã nguồn ${prj.code}`,
        externalUrl: `https://github.com/vhb-research/${prj.code.toLowerCase()}`,
        provider: 'git',
        mimeType: 'text/uri-list',
        sizeBytes: 0,
        note: 'Kho mã nguồn và dữ liệu kiểm chứng khoa học mở',
      });
    }
  }

  for (let i = 0; i < topM05ForMedia.length; i += 1) {
    const sp = topM05ForMedia[i];
    const key = `M05:${String(sp._id)}`;
    if (existingMediaRefs.has(key)) continue;
    existingMediaRefs.add(key);

    mediaSeedDocs.push({
      refModule: 'M05',
      refId: sp._id,
      storageType: 'link',
      evidenceType: 'de_cuong',
      originalName: `De_cuong_SV_${sp.code}.pdf`,
      externalUrl: `https://drive.google.com/file/d/1VHB_M05_${sp.code.replace(/[^A-Z0-9]/gi, '_')}/view`,
      provider: 'google_drive',
      mimeType: 'application/pdf',
      sizeBytes: 0,
      note: 'Đề cương & báo cáo tổng kết nhóm Sinh viên NCKH',
    });

    if (sp.projectType === 'khoi_nghiep' || i % 2 === 0) {
      mediaSeedDocs.push({
        refModule: 'M05',
        refId: sp._id,
        storageType: 'link',
        evidenceType: 'khac',
        originalName:
          sp.projectType === 'khoi_nghiep'
            ? `Video Pitching Startup ${sp.code}`
            : `Video Demo Sản phẩm SV ${sp.code}`,
        externalUrl: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
        provider: 'youtube',
        mimeType: 'text/uri-list',
        sizeBytes: 0,
        note: 'Video demo sản phẩm / thuyết trình khởi nghiệp sinh viên',
      });
    }
  }

  if (mediaSeedDocs.length > 0) {
    await Attachment.insertMany(mediaSeedDocs, { ordered: false });
    console.log(
      `[Seed 5Y] Đã gắn ${mediaSeedDocs.length} tư liệu Đa phương tiện 1 chạm (Video Demo, PDF Drive, GitHub) cho đề tài M04 & M05.`
    );
  }

  // ==================== 14. NHẬT KÝ HOẠT ĐỘNG HỆ THỐNG ĐA NĂM (UC15 · M01) ====================
  const auditCount = await AuditLog.countDocuments();
  if (auditCount < 10) {
    const adminUser = await User.findOne({ username: 'admin' }).select('_id fullName').lean();
    const staffUser = await User.findOne({ username: 'chuyenvien' }).select('_id fullName').lean();
    const sampleLogs = [
      { actorId: adminUser?._id, actorUsername: 'admin', actorFullName: adminUser?.fullName || 'Quản trị viên', action: 'IMPORT_EXCEL', module: 'M03', targetCode: 'IMPORT-SV-1364', summary: 'Đồng bộ thành công 1.364 hồ sơ Sinh viên thực tế toàn trường từ danh sách đào tạo (22 ngành)', createdAt: new Date('2026-12-28T08:30:00.000Z') },
      { actorId: adminUser?._id, actorUsername: 'admin', actorFullName: adminUser?.fullName || 'Quản trị viên', action: 'FINALIZE_CONVERSION', module: 'M11', targetCode: 'CHOT-2025-2026-L1', summary: 'Chốt khóa bảng quy đổi giờ chuẩn NCKH toàn trường năm học 2025–2026', createdAt: new Date('2026-07-15T10:00:00.000Z') },
      { actorId: adminUser?._id, actorUsername: 'admin', actorFullName: adminUser?.fullName || 'Quản trị viên', action: 'FINALIZE_CONVERSION', module: 'M11', targetCode: 'CHOT-2026-2027-L1', summary: 'Chốt đợt 1 bảng quy đổi giờ chuẩn NCKH năm học 2026–2027', createdAt: new Date('2026-12-29T16:00:00.000Z') },
      { actorId: staffUser?._id, actorUsername: 'chuyenvien', actorFullName: staffUser?.fullName || 'Chuyên viên', action: 'DISBURSE_PAYMENT', module: 'M04', targetCode: 'GN-DT-YD-2026-011-D1', summary: 'Phát hành lệnh giải ngân Đợt 1 cho đề tài Khoa Y – Dược, chờ Chủ nhiệm xác nhận Phía 2', createdAt: new Date('2026-12-29T14:20:00.000Z') },
      { actorId: null, actorUsername: 'system', actorFullName: 'Hệ thống Cronjob 00:00', action: 'AUTO_BACKUP', module: 'M01', targetCode: 'BACKUP-00H00', summary: 'Sao lưu tự động cơ sở dữ liệu lúc 00:00 GMT+7 (xoay vòng giữ 5 bản gần nhất)', createdAt: new Date('2026-12-30T00:00:02.000Z') },
    ];
    await AuditLog.insertMany(sampleLogs);
  }
}
