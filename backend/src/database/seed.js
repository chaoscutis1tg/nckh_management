import bcrypt from 'bcryptjs';
import { ROLES } from '../config/permissions.js';
import { ensureDefaultAdminAccounts } from '../modules/system/adminBootstrap.service.js';
import { User } from '../modules/system/user.model.js';
import { Unit } from '../modules/catalogs/unit.model.js';
import { Catalog } from '../modules/catalogs/catalog.model.js';
import { Person } from '../modules/people/person.model.js';
import { Project } from '../modules/projects/project.model.js';
import { StudentProject } from '../modules/student-projects/studentProject.model.js';
import {
  JournalPublication,
  ProceedingPublication,
  Publication,
} from '../modules/publications/publication.model.js';
import { TeachingMaterial } from '../modules/teaching-materials/teachingMaterial.model.js';
import { IpAsset } from '../modules/ip-events/ipAsset.model.js';
import { Event } from '../modules/ip-events/event.model.js';
import { ResearchGroup } from '../modules/research-groups/researchGroup.model.js';
import { OfficialDocument } from '../modules/documents/document.model.js';
import { ConversionRule } from '../modules/conversions/conversionRule.model.js';
import { ConversionResult } from '../modules/conversions/conversionResult.model.js';
import {
  executeConversionCalculation,
  normalizeEligibleProducts,
} from '../modules/conversions/conversion.engine.js';
import { normalizeVietnamese } from '../shared/utils/vietnamese.js';
import { ensureComprehensive5YearVhbDataset } from './seed5YearComprehensive.js';

const INITIAL_UNITS = [
  { code: 'QLKH', name: 'Phòng Quản lý Khoa học và Xuất bản', unitType: 'phong', description: 'Đơn vị đầu mối quản trị hệ thống NCKH VHB' },
  { code: 'CNTT', name: 'Khoa Công nghệ Thông tin', unitType: 'khoa', description: 'Đào tạo & nghiên cứu KHMT, CNPM, AI' },
  { code: 'KTQT', name: 'Khoa Kinh tế & Quản trị Kinh doanh', unitType: 'khoa', description: 'Kinh tế số, Tài chính, Quản trị doanh nghiệp' },
  { code: 'NNTT', name: 'Khoa Ngoại ngữ & Truyền thông', unitType: 'khoa', description: 'Ngôn ngữ ứng dụng và Truyền thông đa phương tiện' },
  { code: 'VNUD', name: 'Viện Nghiên cứu Ứng dụng & Đổi mới Sáng tạo', unitType: 'vien', description: 'Chuyển giao công nghệ và hợp tác doanh nghiệp' },
];

const INITIAL_CATALOGS = [
  // 6 Lĩnh vực KHCN chuẩn Bộ KH&CN + Các lĩnh vực đào tạo/nghiên cứu mũi nhọn của ĐH Victoria Hòa Bình
  { type: 'linh_vuc', code: 'LV_CNTT', name: 'Công nghệ thông tin & Trí tuệ nhân tạo', sortOrder: 1 },
  { type: 'linh_vuc', code: 'LV_KT', name: 'Khoa học kỹ thuật và công nghệ', sortOrder: 2 },
  { type: 'linh_vuc', code: 'LV_KTQT', name: 'Kinh tế, Tài chính & Quản trị kinh doanh', sortOrder: 3 },
  { type: 'linh_vuc', code: 'LV_NNTT', name: 'Ngôn ngữ, Văn hóa & Truyền thông', sortOrder: 4 },
  { type: 'linh_vuc', code: 'LV_GD', name: 'Khoa học giáo dục & Chuyển đổi số đại học', sortOrder: 5 },
  { type: 'linh_vuc', code: 'LV_DL', name: 'Du lịch, Khách sạn & Dịch vụ bền vững', sortOrder: 6 },
  { type: 'linh_vuc', code: 'LV_LUAT', name: 'Luật học & Quản lý nhà nước', sortOrder: 7 },
  { type: 'linh_vuc', code: 'LV_TN', name: 'Khoa học tự nhiên', sortOrder: 8 },
  { type: 'linh_vuc', code: 'LV_YD', name: 'Khoa học y - dược & Sức khỏe', sortOrder: 9 },
  { type: 'linh_vuc', code: 'LV_NN', name: 'Khoa học nông nghiệp & Môi trường', sortOrder: 10 },
  { type: 'linh_vuc', code: 'LV_XH', name: 'Khoa học xã hội', sortOrder: 11 },
  { type: 'linh_vuc', code: 'LV_NV', name: 'Khoa học nhân văn', sortOrder: 12 },
  { type: 'linh_vuc', code: 'LV_LN', name: 'Khoa học liên ngành & Đổi mới sáng tạo', sortOrder: 13 },

  { type: 'cap_quan_ly', code: 'CAP_TRUONG', name: 'Cấp Trường', sortOrder: 1 },
  { type: 'cap_quan_ly', code: 'CAP_BO_TINH', name: 'Cấp Bộ / Tỉnh / Thành phố', sortOrder: 2 },
  { type: 'cap_quan_ly', code: 'CAP_QUOC_GIA', name: 'Cấp Quốc gia', sortOrder: 3 },
  { type: 'cap_quan_ly', code: 'CAP_QUOC_TE', name: 'Hợp tác Quốc tế', sortOrder: 4 },

  { type: 'trang_thai_de_tai', code: 'DE_XUAT', name: 'Đề xuất', sortOrder: 1 },
  { type: 'trang_thai_de_tai', code: 'THUYET_MINH', name: 'Thuyết minh', sortOrder: 2 },
  { type: 'trang_thai_de_tai', code: 'DANG_THUC_HIEN', name: 'Đang thực hiện', sortOrder: 3 },
  { type: 'trang_thai_de_tai', code: 'TAM_DUNG', name: 'Tạm dừng', sortOrder: 4 },
  { type: 'trang_thai_de_tai', code: 'HUY_BO', name: 'Hủy bỏ', sortOrder: 5 },
  { type: 'trang_thai_de_tai', code: 'DA_NGHIEM_THU', name: 'Đã nghiệm thu', sortOrder: 6 },

  { type: 'hoc_vi', code: 'HV_CN', name: 'Cử nhân', sortOrder: 1 },
  { type: 'hoc_vi', code: 'HV_KS', name: 'Kỹ sư', sortOrder: 2 },
  { type: 'hoc_vi', code: 'HV_THS', name: 'Thạc sĩ', sortOrder: 3 },
  { type: 'hoc_vi', code: 'HV_TS', name: 'Tiến sĩ', sortOrder: 4 },
  { type: 'hoc_vi', code: 'HV_PGSTS', name: 'Phó Giáo sư, Tiến sĩ', sortOrder: 5 },
  { type: 'hoc_vi', code: 'HV_GSTS', name: 'Giáo sư, Tiến sĩ', sortOrder: 6 },

  // Định mức giờ NCKH bắt buộc / năm theo học vị (M02 + M11)
  { type: 'dinh_muc_gio', code: 'DM_CN', name: 'Cử nhân', numericValue: 60, sortOrder: 1 },
  { type: 'dinh_muc_gio', code: 'DM_KS', name: 'Kỹ sư', numericValue: 60, sortOrder: 2 },
  { type: 'dinh_muc_gio', code: 'DM_THS', name: 'Thạc sĩ', numericValue: 120, sortOrder: 3 },
  { type: 'dinh_muc_gio', code: 'DM_TS', name: 'Tiến sĩ', numericValue: 180, sortOrder: 4 },
  { type: 'dinh_muc_gio', code: 'DM_PGSTS', name: 'Phó Giáo sư, Tiến sĩ', numericValue: 240, sortOrder: 5 },
  { type: 'dinh_muc_gio', code: 'DM_GSTS', name: 'Giáo sư, Tiến sĩ', numericValue: 240, sortOrder: 6 },

  { type: 'phan_loai_tap_chi', code: 'TC_HDCDGS', name: 'Tạp chí trong nước tính điểm HĐCDGS', sortOrder: 1 },
  { type: 'phan_loai_tap_chi', code: 'TC_TT27', name: 'Phân loại theo TT27/2025/TT-BKHCN', sortOrder: 2 },
  { type: 'phan_loai_tap_chi', code: 'TC_SCOPUS_Q1', name: 'Scopus Q1', sortOrder: 3 },
  { type: 'phan_loai_tap_chi', code: 'TC_SCOPUS_Q2', name: 'Scopus Q2', sortOrder: 4 },
  { type: 'phan_loai_tap_chi', code: 'TC_SCOPUS_Q3', name: 'Scopus Q3', sortOrder: 5 },
  { type: 'phan_loai_tap_chi', code: 'TC_SCOPUS_Q4', name: 'Scopus Q4', sortOrder: 6 },
  { type: 'phan_loai_tap_chi', code: 'TC_WOS_SCIE', name: 'WoS (SCIE / SSCI / AHCI)', sortOrder: 7 },
  { type: 'phan_loai_tap_chi', code: 'TC_WOS_ESCI', name: 'WoS (ESCI)', sortOrder: 8 },

  { type: 'phan_loai_ky_yeu', code: 'KY_TRUONG', name: 'Kỷ yếu Hội thảo cấp Trường', sortOrder: 1 },
  { type: 'phan_loai_ky_yeu', code: 'KY_QG_ISBN', name: 'Kỷ yếu Quốc gia có ISBN', sortOrder: 2 },
  { type: 'phan_loai_ky_yeu', code: 'KY_QT_ISBN', name: 'Kỷ yếu Quốc tế có ISBN', sortOrder: 3 },

  { type: 'loai_shtt', code: 'SH_SANG_CHE', name: 'Bằng độc quyền sáng chế', sortOrder: 1 },
  { type: 'loai_shtt', code: 'SH_GPHI', name: 'Giải pháp hữu ích', sortOrder: 2 },
  { type: 'loai_shtt', code: 'SH_KDCN', name: 'Kiểu dáng công nghiệp', sortOrder: 3 },
  { type: 'loai_shtt', code: 'SH_NHAN_HIEU', name: 'Nhãn hiệu', sortOrder: 4 },
];

export async function ensureInitialSeedData() {
  const unitCount = await Unit.countDocuments();
  let unitMap = new Map();

  if (unitCount === 0) {
    for (const u of INITIAL_UNITS) {
      const doc = await Unit.create(u);
      unitMap.set(doc.code, doc._id);
    }
    console.log(`[Seed] Đã khởi tạo ${INITIAL_UNITS.length} đơn vị mẫu VHB.`);
  } else {
    const existingUnits = await Unit.find({}).select('_id code').lean();
    unitMap = new Map(existingUnits.map((u) => [u.code, u._id]));
  }

  const existingCatalogs = await Catalog.find({}).select('type code').lean();
  const existingCatKeys = new Set(existingCatalogs.map((c) => `${c.type}:${c.code}`));
  let addedCatalogs = 0;
  for (const c of INITIAL_CATALOGS) {
    if (!existingCatKeys.has(`${c.type}:${c.code}`)) {
      await Catalog.create(c);
      addedCatalogs += 1;
    }
  }
  if (addedCatalogs > 0) {
    console.log(`[Seed] Đã bổ sung ${addedCatalogs} danh mục lĩnh vực & phân loại KHCN chuẩn.`);
  }

  // Tự động khởi tạo 02 tài khoản Quản trị viên mặc định (admin & subadmin, mật khẩu 123456) nếu chưa có Admin
  await ensureDefaultAdminAccounts({ syncLegacySeedAdmins: true });

  const hasStaffAccount = await User.exists({ username: 'chuyenvien' });
  if (!hasStaffAccount) {
    const staffHash = await bcrypt.hash('Vhb@12345', 10);
    const qlkhId = unitMap.get('QLKH') || null;
    await User.create({
      username: 'chuyenvien',
      passwordHash: staffHash,
      fullName: 'Chuyên viên Phòng QLKH&XB',
      email: 'qlkh@vhb.edu.vn',
      role: ROLES.STAFF,
      unitId: qlkhId,
      isActive: true,
    });
    console.log('[Seed] Đã tạo tài khoản chuyên viên mặc định: chuyenvien (Vhb@12345).');
  }

  const cnttId = unitMap.get('CNTT') || null;
  const ktqtId = unitMap.get('KTQT') || null;

  const peopleCount = await Person.countDocuments();
  if (peopleCount === 0) {
    const samplePeople = [
      {
        personType: 'lecturer',
        code: 'GV-CNTT-2026-001',
        fullName: 'TS. Nguyễn Văn An',
        gender: 'nam',
        email: 'an.nv@vhb.edu.vn',
        phone: '0904123456',
        unitId: cnttId,
        academicDegree: 'Tiến sĩ',
        orcid: '0000-0002-6412-8891',
        hIndex: 8,
      },
      {
        personType: 'expert',
        code: 'CG-2026-001',
        fullName: 'PGS.TS. Trần Thị Minh Châu',
        gender: 'nu',
        email: 'chau.ttm@expert.vn',
        phone: '0913888999',
        unitId: ktqtId,
        academicDegree: 'Phó Giáo sư, Tiến sĩ',
        isInternal: false,
        externalOrganization: 'Viện Kinh tế & Chính sách Quốc gia',
        orcid: '0000-0001-9921-4402',
        scopusId: '57201928371',
        wosId: 'A-4921-2019',
        googleScholarUrl: 'https://scholar.google.com',
        hIndex: 14,
        contractInfo: 'HĐCG-08/2026/VHB-QLKH',
        conflictOfInterestNote: 'Không tham gia hội đồng các đề tài thuộc nhóm tư vấn trực tiếp.',
      },
      {
        personType: 'student',
        code: 'SV-CNTT-2026-001',
        fullName: 'Đỗ Văn Khoa',
        gender: 'nam',
        email: 'khoa.dv@sv.vhb.edu.vn',
        phone: '0978111222',
        unitId: cnttId,
        studentClass: 'K18-CNTT',
        cohort: 'K18',
      },
      {
        personType: 'student',
        code: 'SV-CNTT-2026-002',
        fullName: 'Nguyễn Quang Dương',
        gender: 'nam',
        email: 'duong.nq@sv.vhb.edu.vn',
        phone: '0978333444',
        unitId: cnttId,
        studentClass: 'K18-CNTT',
        cohort: 'K18',
      },
    ];

    for (const p of samplePeople) {
      await Person.create(p);
    }
    console.log(`[Seed] Đã khởi tạo ${samplePeople.length} hồ sơ nhân sự mẫu.`);
  }

  const projectCount = await Project.countDocuments();
  if (projectCount === 0) {
    await Project.create({
      code: 'DT-CNTT-2026-001',
      recordCategory: 'de_tai',
      titleVi: 'Nghiên cứu xây dựng nền tảng số hóa và quản lý dữ liệu Khoa học Công nghệ tập trung tại Trường ĐH Victoria Hòa Bình',
      titleEn: 'Centralized Science and Technology Management Platform at Victoria Hoa Binh University',
      level: 'Cấp Trường',
      status: 'da_nghiem_thu',
      field: 'Khoa học kỹ thuật và công nghệ',
      researchTypes: ['ung_dung', 'trien_khai'],
      academicYear: '2026-2027',
      durationMonths: 12,
      startDate: new Date('2026-03-01'),
      endDate: new Date('2026-12-20'),
      contractNumber: '01/2026/HĐ-KHCN-VHB',
      contractSignedDate: new Date('2026-03-01'),
      assignmentDecisionNo: '38/QĐ-VHB',
      assignmentDecisionDate: new Date('2026-02-25'),
      midtermReportStatus: 'dat_yeu_cau',
      unitId: cnttId,
      hostOrganization: {
        name: 'Trường Đại học Victoria Hòa Bình',
        email: 'qlkh@vhb.edu.vn',
        phone: '02183858888',
        headName: 'Ban Giám hiệu',
      },
      partnerOrganization: {
        name: 'Phòng Quản lý Khoa học và Xuất bản – ĐH Victoria Hòa Bình',
        organizationType: 'Đơn vị quản lý KHCN trong Trường',
        contactPerson: 'ThS. Chuyên viên QLKH&XB',
        phone: '02183858888',
        address: 'TP. Hòa Bình, Tỉnh Hòa Bình',
        transferContent: 'Chuyển giao vận hành chính thức phần mềm quản lý 11 phân hệ dữ liệu NCKH toàn trường.',
      },
      thesisDetails: {
        urgencyAndOverview:
          'Chuẩn hóa và số hóa toàn diện quy trình quản lý đề tài giảng viên, đề tài sinh viên, công bố khoa học, giáo trình, giải ngân 2 phía và quy đổi giờ NCKH tại Trường ĐH Victoria Hòa Bình.',
        objectives:
          'Xây dựng hệ thống phần mềm Web tập trung đáp ứng toàn diện nghiệp vụ quản lý KHCN đại học với khả năng truy xuất tức thì và xuất báo cáo chuẩn Nghị định 30/2020/NĐ-CP.',
        scopeAndSubjects:
          'Áp dụng cho Phòng QLKH&XB, các Khoa chuyên môn, đội ngũ giảng viên và sinh viên nghiên cứu khoa học toàn trường.',
        methodology:
          'Kiến trúc phân lớp RESTful API (Node.js/Express + MongoDB chỉ mục kép ESR) kết hợp giao diện React hiện đại tối ưu đa thiết bị.',
        expectedImpact:
          'Giảm 75% thời gian tổng hợp báo cáo định kỳ, minh bạch hóa đối soát kinh phí 2 phía và chuẩn hóa cơ sở dữ liệu kiểm định chất lượng đại học.',
      },
      members: [
        {
          fullName: 'TS. Nguyễn Văn An',
          code: 'GV-CNTT-2026-001',
          academicDegree: 'Tiến sĩ',
          unitName: 'Khoa Công nghệ Thông tin',
          role: 'chu_nhiem',
        },
      ],
      councilEvaluation: {
        decisionNumber: '142/QĐ-VHB-QLKH',
        decisionDate: new Date('2026-12-22'),
        members: [
          {
            fullName: 'PGS.TS. Trần Thị Minh Châu',
            academicDegree: 'Phó Giáo sư, Tiến sĩ',
            unitName: 'Viện Kinh tế & Chính sách Quốc gia',
            role: 'chu_tich',
          },
        ],
        averageScore: 92.5,
        gradeCode: 'xuat_sac',
        gradeLabel: 'Xuất sắc',
      },
      outputs: {
        scientific: { enabled: true, description: '01 bài báo đăng tạp chí chuyên ngành trong nước' },
        training: { enabled: true, description: 'Hỗ trợ hướng dẫn 01 nhóm sinh viên NCKH' },
        application: { enabled: true, description: 'Phần mềm quản lý NCKH triển khai tại Phòng QLKH&XB' },
      },
      budget: 65000000,
      summary: 'Hệ thống hóa 11 phân hệ dữ liệu nghiên cứu khoa học, minh chứng và quy đổi giờ chuẩn.',
      keywords: 'quản lý NCKH, chuyển đổi số đại học, Victoria Hòa Bình',
    });
    console.log('[Seed] Đã khởi tạo đề tài KHCN mẫu M04.');
  }

  const svProjectCount = await StudentProject.countDocuments();
  if (svProjectCount === 0) {
    await StudentProject.create({
      code: 'SV-CNTT-2026-001',
      titleVi: 'Phát triển Phần mềm Quản lý Nghiên cứu Khoa học VHB cho Phòng QLKH&XB',
      titleEn: 'VHB Scientific Research Management Software',
      field: 'Khoa học kỹ thuật và công nghệ',
      projectType: 'de_tai_nckh',
      status: 'dang_thuc_hien',
      academicYear: '2026-2027',
      unitId: cnttId,
      members: [
        {
          fullName: 'Đỗ Văn Khoa',
          code: 'SV-CNTT-2026-001',
          studentClass: 'K18-CNTT',
          cohort: 'K18',
          email: 'khoa.dv@sv.vhb.edu.vn',
          role: 'chu_nhiem',
        },
        {
          fullName: 'Nguyễn Quang Dương',
          code: 'SV-CNTT-2026-002',
          studentClass: 'K18-CNTT',
          cohort: 'K18',
          email: 'duong.nq@sv.vhb.edu.vn',
          role: 'thanh_vien',
        },
      ],
      supervisors: [
        {
          fullName: 'TS. Nguyễn Văn An',
          code: 'GV-CNTT-2026-001',
          academicDegree: 'Tiến sĩ',
          unitName: 'Khoa Công nghệ Thông tin',
          role: 'gvhd_1',
        },
      ],
      awards: {
        schoolAward: 'nhat',
        ministryAward: '',
        eurekaAward: '',
      },
      outputsText: 'Bộ tài liệu phân tích thiết kế + Phần mềm Web Fullstack React & Node.js',
      budget: 15000000,
      keywords: 'NCKH sinh viên, phần mềm quản lý KHCN',
    });
    console.log('[Seed] Đã khởi tạo đề tài NCKH Sinh viên mẫu M05.');
  }

  const pubCount = await Publication.countDocuments();
  if (pubCount === 0) {
    await JournalPublication.create({
      code: 'TC-CNTT-2026-001',
      title: 'Intelligent Knowledge Graph Architecture for University Research Portfolio Analytics',
      publishYear: 2026,
      unitId: cnttId,
      doi: '10.1016/j.future.2026.108241',
      url: 'https://doi.org/10.1016/j.future.2026.108241',
      fundingSource: 'Quỹ Phát triển KHCN Trường Đại học Victoria Hòa Bình',
      authors: [
        {
          fullName: 'TS. Nguyễn Văn An',
          academicDegree: 'Tiến sĩ',
          unitName: 'Khoa Công nghệ Thông tin',
          email: 'an.nv@vhb.edu.vn',
          roles: ['tac_gia_chinh', 'tac_gia_lien_he'],
        },
        {
          fullName: 'PGS.TS. Trần Thị Minh Châu',
          academicDegree: 'Phó Giáo sư, Tiến sĩ',
          unitName: 'Viện Kinh tế & Chính sách Quốc gia',
          roles: ['dong_tac_gia'],
        },
      ],
      journalName: 'Future Generation Computer Systems',
      issn: '0167-739X',
      volume: '164',
      issue: '2',
      pages: '112-126',
      acceptedDate: new Date('2026-08-10'),
      publishedDate: new Date('2026-10-05'),
      hdcdgsScore: 1.0,
      journalClassifications: ['scopus_q1', 'wos_scie'],
    });

    await ProceedingPublication.create({
      code: 'KY-KTQT-2026-001',
      title: 'Chuyển đổi số quản trị hoạt động khoa học công nghệ trong cơ sở giáo dục đại học Việt Nam',
      publishYear: 2026,
      unitId: ktqtId,
      authors: [
        {
          fullName: 'PGS.TS. Trần Thị Minh Châu',
          academicDegree: 'Phó Giáo sư, Tiến sĩ',
          unitName: 'Khoa Kinh tế & Quản trị Kinh doanh',
          roles: ['tac_gia_chinh'],
        },
      ],
      conferenceName: 'Hội thảo Quốc gia về Quản trị Đại học Số 2026',
      isbn: '978-604-80-9182-4',
      proceedingLevel: 'quoc_gia_co_isbn',
      hasIsbn: true,
      pages: '45-58',
      publisher: 'NXB Thông tin và Truyền thông',
    });
    console.log('[Seed] Đã khởi tạo 02 công bố khoa học mẫu M06 (Tạp chí Scopus Q1 & Kỷ yếu ISBN).');
  }

  // Seed dữ liệu mẫu Đợt 3 (M07 Tài liệu giảng dạy, M08 SHTT & Triển lãm)
  const tmCount = await TeachingMaterial.countDocuments();
  if (tmCount === 0) {
    await TeachingMaterial.create([
      {
        code: 'GT-CNTT-2026-001',
        materialType: 'giao_trinh',
        title: 'Giáo trình Phân tích và Thiết kế Hệ thống Thông tin Hiện đại',
        unitId: cnttId,
        publishYear: 2026,
        pageCount: 268,
        budget: 28000000,
        status: 'da_nghiem_thu',
        language: 'tieng_viet',
        editionType: 'lan_dau',
        courseCode: 'IT2045',
        courseName: 'Phân tích thiết kế hệ thống',
        credits: 3,
        majorName: 'Công nghệ Thông tin',
        managingFaculty: 'Khoa Công nghệ Thông tin',
        members: [
          {
            fullName: 'TS. Nguyễn Văn An',
            academicDegree: 'Tiến sĩ',
            unitName: 'Khoa Công nghệ Thông tin',
            role: 'chu_bien',
          },
        ],
        councilEvaluation: {
          decisionNumber: '168/QĐ-VHB-HĐGT',
          decisionDate: new Date('2026-11-25'),
          members: [
            {
              fullName: 'PGS.TS. Trần Thị Minh Châu',
              academicDegree: 'Phó Giáo sư, Tiến sĩ',
              unitName: 'Viện Kinh tế & Chính sách Quốc gia',
              role: 'chu_tich',
            },
          ],
          averageScore: 91.0,
          gradeCode: 'dat_cao',
          gradeLabel: 'Đạt yêu cầu cao',
        },
      },
      {
        code: 'CK-KTQT-2026-001',
        materialType: 'chuyen_khao',
        title: 'Quản trị Đổi mới Sáng tạo và Khởi nghiệp trong Trường Đại học Số',
        unitId: ktqtId,
        publishYear: 2026,
        pageCount: 312,
        budget: 35000000,
        status: 'da_xuat_ban',
        isbn: '978-604-80-8821-7',
        publisher: 'NXB Đại học Quốc gia',
        editionNumber: 1,
        formatType: 'ca_hai',
        field: 'Khoa học xã hội',
        appliedSpecialty: 'Quản trị Kinh doanh & Kinh tế số',
        members: [
          {
            fullName: 'PGS.TS. Trần Thị Minh Châu',
            academicDegree: 'Phó Giáo sư, Tiến sĩ',
            unitName: 'Khoa Kinh tế & Quản trị Kinh doanh',
            role: 'chu_bien',
          },
        ],
      },
    ]);
    console.log('[Seed] Đã khởi tạo 02 tài liệu giảng dạy mẫu M07 (Giáo trình & Sách chuyên khảo).');
  }

  const ipCount = await IpAsset.countDocuments();
  if (ipCount === 0) {
    await IpAsset.create({
      code: 'SH-CNTT-2026-001',
      name: 'Hệ thống phần mềm quản lý tập trung hồ sơ nghiên cứu khoa học và tự động quy đổi giờ chuẩn VHB',
      ipType: 'quyen_tac_gia',
      applicationNumber: '2026-QTG-1024',
      certificateNumber: '6192/2026/QTG',
      filingDate: new Date('2026-10-15'),
      grantDate: new Date('2026-12-10'),
      publishYear: 2026,
      ownerName: 'Trường Đại học Victoria Hòa Bình',
      unitId: cnttId,
      status: 'da_cap_bang',
      authors: [
        {
          fullName: 'TS. Nguyễn Văn An',
          academicDegree: 'Tiến sĩ',
          unitName: 'Khoa Công nghệ Thông tin',
          role: 'tac_gia_chinh',
        },
        {
          fullName: 'Đỗ Văn Khoa',
          unitName: 'Khoa Công nghệ Thông tin',
          role: 'dong_tac_gia',
        },
      ],
    });
    console.log('[Seed] Đã khởi tạo hồ sơ Sở hữu trí tuệ mẫu M08 (F05).');
  }

  const evCount = await Event.countDocuments();
  if (evCount === 0) {
    await Event.create({
      code: 'SK-CNTT-2026-001',
      name: 'Triển lãm Sản phẩm Khoa học Công nghệ & Khởi nghiệp Đổi mới Sáng tạo VHB 2026',
      eventType: 'trien_lam',
      level: 'Cấp Trường',
      organizer: 'Phòng Quản lý Khoa học và Xuất bản – ĐH Victoria Hòa Bình',
      unitId: cnttId,
      eventYear: 2026,
      startDate: new Date('2026-12-18'),
      endDate: new Date('2026-12-19'),
      location: 'Hội trường Lớn – Cơ sở chính ĐH Victoria Hòa Bình',
      status: 'da_ket_thuc',
      exhibitedProducts: 'Phần mềm Quản lý NCKH VHB; Mô hình Trợ lý học tập AI cho sinh viên.',
      participants: [
        {
          fullName: 'TS. Nguyễn Văn An',
          academicDegree: 'Tiến sĩ',
          unitName: 'Khoa Công nghệ Thông tin',
          role: 'truong_ban_to_chuc',
        },
        {
          fullName: 'Đỗ Văn Khoa',
          unitName: 'Khoa Công nghệ Thông tin',
          role: 'tac_gia_trung_bay',
        },
      ],
    });
    console.log('[Seed] Đã khởi tạo sự kiện Triển lãm KHCN mẫu M08 (F06).');
  }

  // Seed dữ liệu mẫu Đợt 4 (M09 Nhóm nghiên cứu & M10 Văn bản KHCN)
  const rgCount = await ResearchGroup.countDocuments();
  if (rgCount === 0) {
    await ResearchGroup.create({
      code: 'NC-CNTT-2026-001',
      name: 'Nhóm Nghiên cứu Trí tuệ Nhân tạo & Chuyển đổi số Giáo dục Đại học VHB',
      groupType: 'nhom_manh',
      unitId: cnttId,
      establishedYear: 2026,
      decisionNumber: '88/QĐ-VHB-QLKH',
      decisionDate: new Date('2026-04-12'),
      status: 'dang_hoat_dong',
      members: [
        {
          fullName: 'TS. Nguyễn Văn An',
          code: 'GV-CNTT-2026-001',
          academicDegree: 'Tiến sĩ',
          unitName: 'Khoa Công nghệ Thông tin',
          role: 'truong_nhom',
        },
        {
          fullName: 'PGS.TS. Trần Thị Minh Châu',
          academicDegree: 'Phó Giáo sư, Tiến sĩ',
          unitName: 'Viện Kinh tế & Chính sách Quốc gia',
          role: 'thanh_vien_chu_chot',
        },
        {
          fullName: 'Đỗ Văn Khoa',
          code: 'SV-CNTT-2026-001',
          unitName: 'Khoa Công nghệ Thông tin',
          role: 'thanh_vien',
        },
      ],
      researchDirections:
        'Học máy ứng dụng trong phân tích dữ liệu học thuật; Hệ thống quản trị đại học số; Xử lý ngôn ngữ tự nhiên tiếng Việt.',
      fiveYearPlan:
        'Giai đoạn 2026–2030: Chủ trì tối thiểu 03 đề tài cấp Trường/Tỉnh, công bố 05 bài báo Scopus/WoS, biên soạn 02 giáo trình chuẩn hóa và bồi dưỡng 10 sinh viên NCKH.',
      keyOutputsNote: 'Đề tài DT-CNTT-2026-001; Công bố Scopus Q1 TC-CNTT-2026-001; Phần mềm Quản lý NCKH VHB.',
    });
    console.log('[Seed] Đã khởi tạo Nhóm nghiên cứu mạnh mẫu M09 (F08).');
  }

  const docCount = await OfficialDocument.countDocuments();
  if (docCount === 0) {
    await OfficialDocument.create([
      {
        code: 'VB-BO-2025-001',
        documentNumber: '27/2025/TT-BKHCN',
        title: 'Thông tư quy định tiêu chuẩn, phân loại tạp chí khoa học và hướng dẫn quản lý nhiệm vụ KHCN',
        issuingLevel: 'bo',
        documentCategory: 'thong_tu',
        issuingAgency: 'Bộ Khoa học và Công nghệ',
        signerName: 'Lãnh đạo Bộ KH&CN',
        issuedDate: new Date('2025-11-15'),
        effectiveDate: new Date('2026-01-01'),
        status: 'con_hieu_luc',
      },
      {
        code: 'VB-TRUONG-2026-001',
        documentNumber: '105/QĐ-VHB',
        title: 'Quyết định ban hành Quy chế Quản lý hoạt động Khoa học Công nghệ và Quy đổi giờ chuẩn NCKH tại Trường ĐH Victoria Hòa Bình',
        issuingLevel: 'truong',
        documentCategory: 'quy_che',
        issuingAgency: 'Trường Đại học Victoria Hòa Bình',
        signerName: 'Hiệu trưởng',
        issuedDate: new Date('2026-09-05'),
        effectiveDate: new Date('2026-09-05'),
        status: 'con_hieu_luc',
      },
    ]);
    console.log('[Seed] Đã khởi tạo 02 văn bản quản lý KHCN mẫu M10 (F09).');
  }

  // Seed dữ liệu mẫu Đợt 5 (M11 Quy tắc quy đổi UC12 & Bảng chốt giờ NCKH mẫu UC13)
  const ruleCount = await ConversionRule.countDocuments();
  if (ruleCount === 0) {
    await ConversionRule.create([
      {
        ruleGroupCode: 'QD-DT-QUOCGIA',
        version: 1,
        isLatest: true,
        name: 'Đề tài KHCN&ĐMST cấp Quốc gia đã nghiệm thu',
        academicYear: 'ALL',
        productCategory: 'project',
        subTypeMatch: 'Cấp Quốc gia',
        standardPoints: 4.0,
        standardHours: 1000,
        distributionMode: 'lead_bonus',
        leadBonusPercent: 30,
        notes: 'Quyết định 105/QĐ-VHB – Phụ lục I.1',
      },
      {
        ruleGroupCode: 'QD-DT-BOTINH',
        version: 1,
        isLatest: true,
        name: 'Đề tài KHCN&ĐMST cấp Bộ / Tỉnh đã nghiệm thu',
        academicYear: 'ALL',
        productCategory: 'project',
        subTypeMatch: 'Cấp Bộ/Tỉnh',
        standardPoints: 2.5,
        standardHours: 600,
        distributionMode: 'lead_bonus',
        leadBonusPercent: 30,
        notes: 'Quyết định 105/QĐ-VHB – Phụ lục I.2',
      },
      {
        ruleGroupCode: 'QD-DT-TRUONG',
        version: 1,
        isLatest: true,
        name: 'Đề tài / Nhiệm vụ KHCN cấp Trường đã nghiệm thu',
        academicYear: 'ALL',
        productCategory: 'project',
        subTypeMatch: 'Cấp Trường',
        standardPoints: 1.5,
        standardHours: 300,
        distributionMode: 'lead_bonus',
        leadBonusPercent: 30,
        notes: 'Quyết định 105/QĐ-VHB – Phụ lục I.3',
      },
      {
        ruleGroupCode: 'QD-SV-GVHD',
        version: 1,
        isLatest: true,
        name: 'Hướng dẫn đề tài NCKH Sinh viên đã nghiệm thu',
        academicYear: 'ALL',
        productCategory: 'student_project',
        subTypeMatch: 'ALL',
        standardPoints: 0.75,
        standardHours: 90,
        distributionMode: 'lead_bonus',
        leadBonusPercent: 20,
        notes: 'Quyết định 105/QĐ-VHB – Phụ lục II',
      },
      {
        ruleGroupCode: 'QD-TC-SCOPUS-Q1',
        version: 1,
        isLatest: true,
        name: 'Bài báo quốc tế thuộc danh mục Scopus Q1 / WoS SCIE',
        academicYear: 'ALL',
        productCategory: 'journal',
        subTypeMatch: 'scopus_q1',
        standardPoints: 3.0,
        standardHours: 600,
        distributionMode: 'lead_bonus',
        leadBonusPercent: 30,
        notes: 'Quyết định 105/QĐ-VHB – Phụ lục III.1',
      },
      {
        ruleGroupCode: 'QD-TC-HDCDGS',
        version: 1,
        isLatest: true,
        name: 'Bài báo đăng tạp chí chuyên ngành tính điểm HĐCDGS',
        academicYear: 'ALL',
        productCategory: 'journal',
        subTypeMatch: 'hdcdgs',
        standardPoints: 1.0,
        standardHours: 180,
        distributionMode: 'lead_bonus',
        leadBonusPercent: 30,
        notes: 'Quyết định 105/QĐ-VHB – Phụ lục III.4',
      },
      {
        ruleGroupCode: 'QD-KY-QUOCTE-ISBN',
        version: 1,
        isLatest: true,
        name: 'Bài báo toàn văn đăng Kỷ yếu Hội thảo Quốc tế có ISBN',
        academicYear: 'ALL',
        productCategory: 'proceeding',
        subTypeMatch: 'quoc_te_co_isbn',
        standardPoints: 1.0,
        standardHours: 150,
        distributionMode: 'lead_bonus',
        leadBonusPercent: 30,
        notes: 'Quyết định 105/QĐ-VHB – Phụ lục III.6',
      },
      {
        ruleGroupCode: 'QD-TL-GIAOTRINH',
        version: 1,
        isLatest: true,
        name: 'Biên soạn Giáo trình đại học đã nghiệm thu / xuất bản',
        academicYear: 'ALL',
        productCategory: 'teaching_material',
        subTypeMatch: 'giao_trinh',
        standardPoints: 2.0,
        standardHours: 300,
        distributionMode: 'lead_bonus',
        leadBonusPercent: 30,
        notes: 'Quyết định 105/QĐ-VHB – Phụ lục IV.1',
      },
      {
        ruleGroupCode: 'QD-TL-CHUYENKHAO',
        version: 1,
        isLatest: true,
        name: 'Xuất bản Sách chuyên khảo có mã số ISBN',
        academicYear: 'ALL',
        productCategory: 'teaching_material',
        subTypeMatch: 'chuyen_khao',
        standardPoints: 2.5,
        standardHours: 360,
        distributionMode: 'lead_bonus',
        leadBonusPercent: 30,
        notes: 'Quyết định 105/QĐ-VHB – Phụ lục IV.2',
      },
      {
        ruleGroupCode: 'QD-SHTT-QUYENTACGIA',
        version: 1,
        isLatest: true,
        name: 'Giấy chứng nhận Đăng ký Quyền tác giả / Sáng chế đã cấp văn bằng',
        academicYear: 'ALL',
        productCategory: 'ip_asset',
        subTypeMatch: 'ALL',
        standardPoints: 1.5,
        standardHours: 200,
        distributionMode: 'lead_bonus',
        leadBonusPercent: 30,
        notes: 'Quyết định 105/QĐ-VHB – Phụ lục V',
      },
    ]);
    console.log('[Seed] Đã khởi tạo 10 quy tắc quy đổi giờ chuẩn NCKH mẫu M11 (UC12).');
  }

  const convResultCount = await ConversionResult.countDocuments();
  if (convResultCount === 0) {
    const academicYear = '2026-2027';
    const [allUnits, allPeople, projects, studentProjects, publications, teachingMaterials, ipAssets, rules] =
      await Promise.all([
        Unit.find({ deletedAt: null }).select('_id code name').lean(),
        Person.find({ deletedAt: null })
          .select('_id code personType fullName fullNameNormalized academicDegree unitId isInternal')
          .lean(),
        Project.find({ deletedAt: null, status: 'da_nghiem_thu', academicYear }).lean(),
        StudentProject.find({ deletedAt: null, status: 'da_nghiem_thu', academicYear }).lean(),
        Publication.find({ deletedAt: null, publishYear: { $in: [2026, 2027] } }).lean(),
        TeachingMaterial.find({
          deletedAt: null,
          status: { $in: ['da_nghiem_thu', 'da_xuat_ban'] },
          publishYear: { $in: [2026, 2027] },
        }).lean(),
        IpAsset.find({ deletedAt: null, status: 'da_cap_bang', publishYear: { $in: [2026, 2027] } }).lean(),
        ConversionRule.find({ deletedAt: null, isLatest: true, isActive: true }).lean(),
      ]);

    const unitMap = new Map(allUnits.map((u) => [String(u._id), u]));
    const personById = new Map(allPeople.map((p) => [String(p._id), p]));
    const personByName = new Map(
      allPeople.map((p) => [p.fullNameNormalized || normalizeVietnamese(p.fullName), p])
    );

    const products = normalizeEligibleProducts({
      projects,
      studentProjects,
      publications,
      teachingMaterials,
      ipAssets,
      unitMap,
      personById,
      personByName,
    });

    const calc = executeConversionCalculation({ products, rules, academicYear });
    if (calc.allocations.length > 0) {
      const batchCode = 'CHOT-2026-2027-L1';
      await ConversionResult.insertMany(
        calc.allocations.map((a) => ({
          ...a,
          batchCode,
          isLatestBatch: true,
          finalizedAt: new Date(),
        }))
      );
      const usedRuleIds = Array.from(new Set(calc.allocations.map((a) => String(a.ruleId))));
      await ConversionRule.updateMany(
        { _id: { $in: usedRuleIds } },
        { $set: { isLockedBySnapshot: true } }
      );
      console.log(
        `[Seed] Đã chốt mẫu bảng giờ NCKH ${batchCode} (${calc.summary.totalHours} giờ chuẩn cho ${calc.summary.totalLecturers} nhân sự).`
      );
    }
  }

  // Bổ sung đề tài đang thực hiện sắp đến hạn nghiệm thu (để minh họa trực tiếp Cảnh báo hạn 30 ngày)
  const dueSoonCode = 'DT-KTQT-2026-002';
  const hasDueSoonProj = await Project.findOne({ code: dueSoonCode }).select('_id').lean();
  if (!hasDueSoonProj) {
    const ktqtId = unitMap.get('KTQT') || null;
    const dueIn14Days = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
    await Project.create({
      code: dueSoonCode,
      recordCategory: 'de_tai',
      titleVi: 'Nghiên cứu mô hình quản trị tài chính số và khởi nghiệp xanh cho sinh viên Trường ĐH Victoria Hòa Bình',
      level: 'Cấp Trường',
      status: 'dang_thuc_hien',
      field: 'Kinh tế, Tài chính & Quản trị kinh doanh',
      researchTypes: ['ung_dung'],
      academicYear: '2026-2027',
      startDate: new Date('2026-04-01'),
      endDate: dueIn14Days,
      unitId: ktqtId,
      members: [
        {
          fullName: 'PGS.TS. Trần Thị Minh Châu',
          academicDegree: 'Phó Giáo sư, Tiến sĩ',
          unitName: 'Khoa Kinh tế & Quản trị Kinh doanh',
          role: 'chu_nhiem',
        },
      ],
      budget: 35000000,
    });
    console.log('[Seed] Đã bổ sung đề tài mẫu sắp đến hạn nghiệm thu (DT-KTQT-2026-002).');
  }

  // Bổ sung 3 tài khoản mẫu vai trò Chỉ xem (Lãnh đạo Khoa, Giảng viên, Sinh viên - Mục 2 & Mục 12)
  const demoReadOnlyUsers = ['truongkhoa', 'giangvien', 'sinhvien'];
  const existingDemoUsers = await User.find({ username: { $in: demoReadOnlyUsers } })
    .select('username')
    .lean();
  const existingUsernames = new Set(existingDemoUsers.map((u) => u.username));

  if (existingUsernames.size < demoReadOnlyUsers.length) {
    const cnttUnitId = unitMap.get('CNTT') || null;
    const [gvAn, svKhoa, defaultHash] = await Promise.all([
      Person.findOne({ code: 'GV-CNTT-2026-001' }).select('_id fullName email').lean(),
      Person.findOne({ code: 'SV-CNTT-2026-001' }).select('_id fullName email').lean(),
      bcrypt.hash('Vhb@12345', 10),
    ]);

    const toInsert = [];
    if (!existingUsernames.has('truongkhoa')) {
      toInsert.push({
        username: 'truongkhoa',
        passwordHash: defaultHash,
        fullName: 'Trưởng Khoa Công nghệ Thông tin',
        email: 'truongkhoa.cntt@vhb.edu.vn',
        role: ROLES.FACULTY_LEADER,
        unitId: cnttUnitId,
        isActive: true,
      });
    }
    if (!existingUsernames.has('giangvien')) {
      toInsert.push({
        username: 'giangvien',
        passwordHash: defaultHash,
        fullName: gvAn?.fullName || 'TS. Nguyễn Văn An',
        email: gvAn?.email || 'an.nv@vhb.edu.vn',
        role: ROLES.LECTURER,
        unitId: cnttUnitId,
        personId: gvAn?._id || null,
        isActive: true,
      });
    }
    if (!existingUsernames.has('sinhvien')) {
      toInsert.push({
        username: 'sinhvien',
        passwordHash: defaultHash,
        fullName: svKhoa?.fullName || 'Đỗ Văn Khoa',
        email: svKhoa?.email || 'khoa.dv@sv.vhb.edu.vn',
        role: ROLES.STUDENT,
        unitId: cnttUnitId,
        personId: svKhoa?._id || null,
        isActive: true,
      });
    }

    if (toInsert.length > 0) {
      await User.create(toInsert);
      console.log(
        '[Seed] Đã khởi tạo 3 tài khoản Chỉ xem mẫu: truongkhoa, giangvien, sinhvien (Mật khẩu: Vhb@12345).'
      );
    }
  }

  // Bổ sung hồ sơ mẫu thực tế phân tách đa Khoa (CNTT vs KTQT) & bài NCKH Sinh viên để kiểm chứng bộ lọc Giảng viên / Sinh viên theo Khoa
  await ensureRealisticFacultyScopedSeedData(unitMap);

  // Nạp toàn bộ 1.364 sinh viên thực tế VHB từ PDF + Hệ sinh thái dữ liệu KHCN 5 năm (2022–2027) đủ mọi tình huống nghiệp vụ
  await ensureComprehensive5YearVhbDataset();
}

async function ensureRealisticFacultyScopedSeedData(unitMap) {
  const cnttId = unitMap.get('CNTT') || null;
  const ktqtId = unitMap.get('KTQT') || null;

  // 1. Đảm bảo có Giảng viên & Sinh viên nội bộ Khoa Kinh tế (KTQT) và đề tài SV KTQT riêng biệt
  const hasKtqtLecturer = await Person.exists({ code: 'GV-KTQT-2026-002' });
  if (!hasKtqtLecturer && ktqtId) {
    await Person.create({
      personType: 'lecturer',
      code: 'GV-KTQT-2026-002',
      fullName: 'TS. Lê Hoàng Nam',
      gender: 'nam',
      email: 'nam.lh@vhb.edu.vn',
      phone: '0912555666',
      unitId: ktqtId,
      academicDegree: 'Tiến sĩ',
      isInternal: true,
      hIndex: 5,
    });
  }

  const hasKtqtStudent = await Person.exists({ code: 'SV-KTQT-2026-003' });
  if (!hasKtqtStudent && ktqtId) {
    await Person.create({
      personType: 'student',
      code: 'SV-KTQT-2026-003',
      fullName: 'Lê Thị Mai Anh',
      gender: 'nu',
      email: 'maianh.lt@sv.vhb.edu.vn',
      phone: '0988777666',
      unitId: ktqtId,
      studentClass: 'K18-KTQT',
      cohort: 'K18',
      isInternal: true,
    });
  }

  const hasKtqtStuProj = await StudentProject.exists({ code: 'SV-KTQT-2026-002' });
  if (!hasKtqtStuProj && ktqtId) {
    await StudentProject.create({
      code: 'SV-KTQT-2026-002',
      titleVi: 'Giải pháp thương mại điện tử xanh cho đặc sản nông sản địa phương tỉnh Hòa Bình',
      field: 'Kinh tế, Tài chính & Quản trị kinh doanh',
      projectType: 'khoi_nghiep',
      status: 'dang_thuc_hien',
      academicYear: '2026-2027',
      unitId: ktqtId,
      members: [
        {
          fullName: 'Lê Thị Mai Anh',
          code: 'SV-KTQT-2026-003',
          studentClass: 'K18-KTQT',
          cohort: 'K18',
          role: 'chu_nhiem',
        },
      ],
      supervisors: [
        {
          fullName: 'TS. Lê Hoàng Nam',
          code: 'GV-KTQT-2026-002',
          academicDegree: 'Tiến sĩ',
          unitName: 'Khoa Kinh tế & Quản trị Kinh doanh',
          role: 'gvhd_1',
        },
      ],
      budget: 12000000,
    });
  }

  // 2. Bổ sung 01 bài báo Kỷ yếu NCKH do Sinh viên Khoa CNTT đứng tên chính (để lọc rõ Giảng viên vs Sinh viên tại Khoa CNTT)
  const hasStuPub = await Publication.exists({ code: 'KY-CNTT-2026-002' });
  if (!hasStuPub && cnttId) {
    await ProceedingPublication.create({
      code: 'KY-CNTT-2026-002',
      title: 'Ứng dụng thị giác máy tính và học sâu hỗ trợ điểm danh và nhận diện tài liệu học thuật tại ĐH Victoria Hòa Bình',
      publishYear: 2026,
      unitId: cnttId,
      authors: [
        {
          code: 'SV-CNTT-2026-001',
          fullName: 'Đỗ Văn Khoa',
          unitName: 'Khoa Công nghệ Thông tin',
          email: 'khoa.dv@sv.vhb.edu.vn',
          roles: ['tac_gia_chinh'],
        },
        {
          code: 'SV-CNTT-2026-002',
          fullName: 'Nguyễn Quang Dương',
          unitName: 'Khoa Công nghệ Thông tin',
          roles: ['dong_tac_gia'],
        },
        {
          code: 'GV-CNTT-2026-001',
          fullName: 'TS. Nguyễn Văn An',
          academicDegree: 'Tiến sĩ',
          unitName: 'Khoa Công nghệ Thông tin',
          roles: ['tac_gia_lien_he'],
        },
      ],
      conferenceName: 'Hội nghị Khoa học Trẻ & Sinh viên Nghiên cứu Khoa học VHB 2026',
      isbn: '978-604-80-9510-5',
      proceedingLevel: 'cap_truong',
      hasIsbn: true,
      pages: '89-97',
      publisher: 'Trường Đại học Victoria Hòa Bình',
    });
  }

  // 2.5. Bổ sung thành viên nhóm nghiên cứu cho đề tài mẫu DT-CNTT-2026-001 (nếu đang chỉ có 1 chủ nhiệm) để hiển thị đầy đủ tập thể nghiên cứu trên Giấy khen
  const sampleMainProj = await Project.findOne({ code: 'DT-CNTT-2026-001', deletedAt: null })
    .select('_id members')
    .lean();
  if (sampleMainProj && Array.isArray(sampleMainProj.members) && sampleMainProj.members.length === 1) {
    await Project.collection.updateOne(
      { _id: sampleMainProj._id },
      {
        $set: {
          members: [
            sampleMainProj.members[0],
            {
              fullName: 'TS. Hoàng Minh Tuấn',
              code: 'GV-CNTT-2022-003',
              academicDegree: 'Tiến sĩ',
              unitName: 'Khoa Công nghệ Thông tin',
              role: 'thanh_vien',
            },
            {
              fullName: 'ThS. Đặng Thu Trang',
              code: 'GV-CNTT-2023-004',
              academicDegree: 'Thạc sĩ',
              unitName: 'Khoa Công nghệ Thông tin',
              role: 'thu_ky_khoa_hoc',
            },
          ],
        },
      }
    );
  }

  // 3. Tự động đồng bộ liên kết personId & code trên các hồ sơ mẫu đã có trong CSDL để lọc Giảng viên / Sinh viên chính xác 100%
  const allPeople = await Person.find({ deletedAt: null })
    .select('_id code fullName fullNameNormalized isInternal personType')
    .lean();
  const byNormName = new Map(
    allPeople.map((p) => [p.fullNameNormalized || normalizeVietnamese(p.fullName), p])
  );

  const patchArrayLinks = async (Model, arrayField) => {
    const docs = await Model.find({ [`${arrayField}.0`]: { $exists: true } }).lean();
    for (const doc of docs) {
      let changed = false;
      const arr = (doc[arrayField] || []).map((item) => {
        const matched = byNormName.get(normalizeVietnamese(item.fullName || ''));
        if (!matched) return item;
        const needPid = !item.personId;
        const needCode = !item.code && matched.code;
        if (!needPid && !needCode) return item;
        changed = true;
        return {
          ...item,
          personId: item.personId || matched._id,
          ...(matched.code && !item.code ? { code: matched.code } : {}),
        };
      });
      if (changed) {
        await Model.collection.updateOne({ _id: doc._id }, { $set: { [arrayField]: arr } });
      }
    }
  };

  await Promise.all([
    patchArrayLinks(Project, 'members'),
    patchArrayLinks(StudentProject, 'members'),
    patchArrayLinks(StudentProject, 'supervisors'),
    patchArrayLinks(Publication, 'authors'),
    patchArrayLinks(TeachingMaterial, 'members'),
    patchArrayLinks(IpAsset, 'authors'),
    patchArrayLinks(Event, 'participants'),
    patchArrayLinks(ResearchGroup, 'members'),
  ]);

  // 4. Dọn sạch chuyên gia ngoài trường (isInternal: false) nếu từng bị chốt nhầm vào bảng giờ nội bộ VHB
  const externalExpertCodes = allPeople
    .filter((p) => p.personType === 'expert' && p.isInternal === false)
    .map((p) => p.code)
    .filter(Boolean);
  if (externalExpertCodes.length > 0) {
    await ConversionResult.deleteMany({ personCode: { $in: externalExpertCodes } });
  }
}
