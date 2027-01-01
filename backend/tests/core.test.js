import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { createDbReadinessGuard, shouldFallbackToSpaIndex } from '../src/app.js';
import { buildDockerMongoCandidateUris } from '../src/config/db.js';
import {
  attachStaleViteHmrUpgradeBridge,
  buildWebSocketTextFrame,
  computeWebSocketAcceptKey,
} from '../src/shared/utils/viteHmrBridge.js';
import {
  OUTAGE_STATUS,
  buildResilientErrorMessage,
  classifyOutageError,
  shouldAutoRetryRequest,
} from '../../frontend/src/lib/connectionResilience.js';
import { PERMISSIONS, ROLES, ROLE_SCOPE, hasPermission } from '../src/config/permissions.js';
import {
  ROUTE_ALLOWED_ROLES,
  canRoleAccessPath,
  getPrimaryRecordsPathForRole,
} from '../../frontend/src/config/permissions.js';
import {
  getAdminConsoleGroups,
  getNavigationGroupsForRole,
  isAdminConsoleRoute,
  resolveNavInfoForRole,
} from '../../frontend/src/config/navigation.js';
import { suggestEvaluationGrade } from '../src/shared/utils/grading.js';
import { normalizeVietnamese } from '../src/shared/utils/vietnamese.js';
import { formatSuggestedCode } from '../src/shared/utils/codeGenerator.js';
import { buildExcelBuffer, parseAndValidateExcelBuffer } from '../src/shared/utils/excel.service.js';
import { detectCloudProvider, inferLinkDisplayTitle } from '../src/modules/attachments/attachment.routes.js';
import { AUDIT_ACTIONS } from '../src/modules/system/auditLog.model.js';
import { getMidnightScheduleInfo, pruneExcessBackupFiles } from '../src/modules/system/backup.cron.js';
import { resolveCurrentUploadSubdir } from '../src/shared/middlewares/upload.middleware.js';
import { detectCouncilMemberConflicts } from '../src/shared/base/subSchemas.js';
import { BaseRepository, resolveSafeSort } from '../src/shared/base/base.repository.js';
import { isUserParticipantOnRecord, maskRecordForUser } from '../src/shared/utils/scopeFilter.js';
import {
  assertWithinProjectBudget,
  computeDisbursementTotals,
} from '../src/modules/disbursements/disbursement.service.js';
import {
  distributeProductCredits,
  executeConversionCalculation,
  selectBestMatchingRule,
} from '../src/modules/conversions/conversion.engine.js';

test('Mục 7 – Thang điểm xếp loại Hội đồng Đề tài (M04/M05) phân biệt đúng với Giáo trình (M07)', () => {
  // Thang Đề tài: >=90 Xuất sắc, 80-89 Giỏi, 70-79 Khá, 50-69 Trung bình, <50 Không đạt
  // Quy tắc Mục 7: Điểm lẻ xét theo ngưỡng dưới (89.5 thuộc nhóm 80-89 -> Giỏi / Đạt, cần chỉnh sửa)
  assert.equal(suggestEvaluationGrade(95, 'project').code, 'xuat_sac');
  assert.equal(suggestEvaluationGrade(89.5, 'project').code, 'gioi');
  assert.equal(suggestEvaluationGrade(89.5, 'teaching_material').code, 'dat_chinh_sua');
  assert.equal(suggestEvaluationGrade(84, 'project').code, 'gioi');
  assert.equal(suggestEvaluationGrade(72, 'project').code, 'kha');
  assert.equal(suggestEvaluationGrade(48, 'project').code, 'khong_dat');

  // Thang Giáo trình (M07): 90-100 Đạt yêu cầu cao, 80-89 Đạt cần chỉnh sửa, 70-79 Họp lại HĐ, <70 Không nghiệm thu
  const tm92 = suggestEvaluationGrade(92, 'teaching_material');
  const tm85 = suggestEvaluationGrade(85, 'teaching_material');
  const tm75 = suggestEvaluationGrade(75, 'teaching_material');
  const tm65 = suggestEvaluationGrade(65, 'teaching_material');

  assert.notEqual(tm85.label, suggestEvaluationGrade(85, 'project').label);
  assert.match(tm92.label, /Đạt yêu cầu cao/i);
  assert.match(tm85.label, /chỉnh sửa/i);
  assert.match(tm75.label, /họp lại/i);
  assert.match(tm65.label, /Không nghiệm thu/i);
});

test('UC12 – Chia tỷ lệ điểm & giờ tác giả không bao giờ vượt trần sản phẩm (<= 100%)', () => {
  const rule = {
    standardPoints: 3.0,
    standardHours: 600,
    distributionMode: 'lead_bonus',
    leadBonusPercent: 30,
  };

  // Trường hợp 1 tác giả duy nhất -> nhận đủ 100%
  const single = distributeProductCredits([{ fullName: 'TS. An', role: 'chu_nhiem' }], rule);
  assert.equal(single.length, 1);
  assert.equal(single[0].convertedHours, 600);
  assert.equal(single[0].convertedPoints, 3.0);

  // Trường hợp 3 tác giả (1 tác giả chính + 2 đồng tác giả) với chia số lẻ 1/3
  const multi = distributeProductCredits(
    [
      { fullName: 'TS. An', roles: ['tac_gia_chinh'] },
      { fullName: 'ThS. Bình', roles: ['dong_tac_gia'] },
      { fullName: 'CN. Chi', roles: ['dong_tac_gia'] },
    ],
    rule
  );

  const sumHours = multi.reduce((s, m) => s + m.convertedHours, 0);
  const sumPoints = multi.reduce((s, m) => s + m.convertedPoints, 0);

  // Tổng thành phần khớp chính xác trần 600 giờ & 3.0 điểm, tác giả chính hưởng cao hơn đồng tác giả
  assert.equal(Math.round(sumHours * 100) / 100, 600);
  assert.equal(Math.round(sumPoints * 100) / 100, 3.0);
  assert.ok(multi[0].convertedHours > multi[1].convertedHours);
});

test('UC12 & UC13 – Khớp nhiều quy tắc chọn mức giờ cao nhất; sản phẩm không khớp tách cảnh báo riêng (không gán 0)', () => {
  const rules = [
    {
      _id: 'r1',
      ruleGroupCode: 'QD-TC-HDCDGS',
      version: 1,
      name: 'Tạp chí HĐCDGS',
      academicYear: 'ALL',
      productCategory: 'journal',
      subTypeMatch: 'hdcdgs',
      standardPoints: 1.0,
      standardHours: 180,
      isActive: true,
    },
    {
      _id: 'r2',
      ruleGroupCode: 'QD-TC-SCOPUS-Q1',
      version: 1,
      name: 'Tạp chí Scopus Q1',
      academicYear: 'ALL',
      productCategory: 'journal',
      subTypeMatch: 'scopus_q1',
      standardPoints: 3.0,
      standardHours: 600,
      isActive: true,
    },
  ];

  // Bài báo đạt cả HĐCDGS lẫn Scopus Q1 -> phải tự động lấy mức cao nhất (600 giờ)
  const dualMatchedPaper = {
    productCategory: 'journal',
    sourceId: 'p1',
    sourceCode: 'TC-001',
    sourceTitle: 'Bài báo quốc tế Q1',
    sourceSubType: 'scopus_q1, hdcdgs',
    matchTokens: ['hdcdgs', 'scopus_q1'],
    contributors: [{ personName: 'TS. Nguyễn Văn An', roles: ['tac_gia_chinh'] }],
  };

  // Bài báo chưa có quy tắc khớp -> tách sang unmatchedProducts, không sinh dòng 0 giờ
  const unmatchedPaper = {
    productCategory: 'journal',
    sourceId: 'p2',
    sourceCode: 'TC-002',
    sourceTitle: 'Bài báo quốc tế thường chưa cấu hình mã',
    sourceSubType: 'quoc_te_thuong',
    matchTokens: ['quoc_te_thuong'],
    contributors: [{ personName: 'ThS. Lê Hoàng', roles: ['tac_gia_chinh'] }],
  };

  const best = selectBestMatchingRule(dualMatchedPaper, rules, '2026-2027');
  assert.equal(best.ruleGroupCode, 'QD-TC-SCOPUS-Q1');
  assert.equal(best.standardHours, 600);

  const calc = executeConversionCalculation({
    products: [dualMatchedPaper, unmatchedPaper],
    rules,
    academicYear: '2026-2027',
  });

  assert.equal(calc.summary.matchedProductCount, 1);
  assert.equal(calc.summary.unmatchedProductCount, 1);
  assert.equal(calc.allocations.length, 1);
  assert.equal(calc.allocations[0].convertedHours, 600);
  assert.equal(calc.unmatchedProducts[0].sourceCode, 'TC-002');
});

test('UC04 & UC11 – Chuẩn hóa tiếng Việt không dấu, gợi ý mã và phát hiện trùng thành viên Hội đồng', () => {
  assert.equal(
    normalizeVietnamese('  Đặng Trần Quốc Khánh  '),
    'dang tran quoc khanh'
  );

  const code = formatSuggestedCode({ moduleCode: 'M04', unitCode: 'cntt', year: 2026, sequence: 7 });
  assert.equal(code, 'DT-CNTT-2026-007');

  const conflicts = detectCouncilMemberConflicts(
    [{ personId: '65f1a', fullName: 'TS. Nguyễn Văn An', role: 'chu_nhiem' }],
    [
      { personId: '65f1a', fullName: 'TS. Nguyễn Văn An', role: 'uy_vien' },
      { personId: '65f2b', fullName: 'PGS.TS. Minh Châu', role: 'chu_tich' },
    ]
  );
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].fullName, 'TS. Nguyễn Văn An');
});

test('Grill-Me Chốt – Chia giờ trên tổng N tác giả nhưng chỉ lưu nhân sự VHB; Phân quyền ẩn Kinh phí nhạy cảm', () => {
  const rules = [
    {
      _id: 'r1',
      ruleGroupCode: 'QD-TC-SCOPUS-Q1',
      version: 1,
      name: 'Scopus Q1',
      academicYear: 'ALL',
      productCategory: 'journal',
      subTypeMatch: 'scopus_q1',
      standardPoints: 3.0,
      standardHours: 600,
      distributionMode: 'equal_split',
      isActive: true,
    },
  ];

  // Bài báo 2 đồng tác giả (1 giảng viên VHB + 1 đồng tác giả ngoài trường) -> tổng N=2 nên mỗi người 50% (300h), chỉ lưu 1 bản ghi của VHB
  const jointPaper = {
    productCategory: 'journal',
    sourceId: 'p_joint',
    sourceCode: 'TC-JOINT-01',
    sourceTitle: 'Joint International Paper',
    sourceSubType: 'scopus_q1',
    matchTokens: ['scopus_q1'],
    contributors: [
      { personName: 'TS. Nguyễn Văn An', roles: ['tac_gia_chinh'], isInternalVhb: true },
      { personName: 'Prof. John Smith', roles: ['dong_tac_gia'], isInternalVhb: false },
    ],
  };

  const calc = executeConversionCalculation({
    products: [jointPaper],
    rules,
    academicYear: '2026-2027',
  });

  assert.equal(calc.allocations.length, 1);
  assert.equal(calc.allocations[0].personName, 'TS. Nguyễn Văn An');
  assert.equal(calc.allocations[0].convertedHours, 300);

  // Kiểm tra ẩn trường nhạy cảm: Lãnh đạo Khoa giữ Kinh phí nhưng ẩn Xung đột lợi ích; Giảng viên & SV ẩn cả hai
  const sampleRecord = {
    code: 'DT-001',
    budget: 65000000,
    conflictOfInterestNote: 'Mật nội bộ hội đồng',
    contractInfo: 'HĐ-01',
  };

  const forDean = maskRecordForUser(sampleRecord, { role: 'faculty_leader' });
  assert.equal(forDean.budget, 65000000);
  assert.equal(forDean.conflictOfInterestNote, '');

  const forLecturer = maskRecordForUser(sampleRecord, { role: 'lecturer' });
  assert.equal(forLecturer.budget, null);
  assert.equal(forLecturer.conflictOfInterestNote, '');
});

test('RBAC Scope – BaseRepository.buildScopedQuery khóa chặt phạm vi Khoa & Cá nhân khi tìm kiếm / xuất Excel', () => {
  const repo = new BaseRepository(null, {
    defaultSearchFields: ['titleNormalized', 'code'],
    scopeConfig: {
      unitField: 'unitId',
      personIdFields: ['members.personId'],
      normalizedNameFields: ['leaderNameNormalized'],
    },
  });

  // Lãnh đạo Khoa tìm từ khóa + xuất Excel -> tự động khóa unitId theo Khoa của tài khoản
  const deanQuery = repo.buildScopedQuery({
    keyword: 'Trí tuệ nhân tạo',
    user: {
      role: 'faculty_leader',
      unitId: '65f000000000000000000001',
    },
  });
  assert.equal(deanQuery.deletedAt, null);
  assert.equal(String(deanQuery.unitId), '65f000000000000000000001');
  assert.ok(Array.isArray(deanQuery.$or));

  // Giảng viên vừa tìm từ khóa ($or) vừa áp phạm vi cá nhân ($or) -> phải gộp bằng $and không làm mất bộ lọc quyền
  const lecturerQuery = repo.buildScopedQuery({
    keyword: 'AI',
    user: {
      role: 'lecturer',
      personId: '65f000000000000000000099',
      fullName: 'Nguyễn Văn An',
    },
  });
  assert.equal(lecturerQuery.deletedAt, null);
  assert.ok(Array.isArray(lecturerQuery.$and));
  assert.equal(lecturerQuery.$and.length, 2);
});

test('UC10 Nghị định 30/2020 – Xuất Excel báo cáo có Quốc hiệu, Tiêu ngữ, Tổng cộng và Chữ ký 3 cấp', async () => {
  const columns = [
    { key: 'code', header: 'Mã đề tài*', width: 22 },
    { key: 'titleVi', header: 'Tên đề tài*', width: 40 },
    { key: 'budget', header: 'Kinh phí (VNĐ)', width: 18 },
  ];
  const rows = [
    { code: 'DT-001', titleVi: 'Đề tài số 1', budget: 30000000 },
    { code: 'DT-002', titleVi: 'Đề tài số 2', budget: 45000000 },
  ];

  const reportBuffer = await buildExcelBuffer({
    sheetName: 'BaoCaoDeTai',
    reportTitle: 'BÁO CÁO TỔNG HỢP ĐỀ TÀI KHCN',
    reporterName: 'Chuyên viên VHB',
    columns,
    rows,
  });

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(reportBuffer);
  const sheet = wb.getWorksheet('BaoCaoDeTai');

  const allText = [];
  sheet.eachRow((r) => {
    r.eachCell((c) => {
      if (c.value !== null && c.value !== undefined) allText.push(String(c.value));
    });
  });
  const joined = allText.join(' | ');

  assert.match(joined, /CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM/);
  assert.match(joined, /Độc lập - Tự do - Hạnh phúc/);
  assert.match(joined, /TRƯỜNG ĐẠI HỌC VICTORIA HÒA BÌNH/);
  assert.match(joined, /TỔNG CỘNG/);
  assert.match(joined, /75000000/);
  assert.match(joined, /HIỆU TRƯỞNG/);

  // Tệp báo cáo đã xuất nếu được nạp ngược lại vào hàm đọc Excel vẫn tự nhận diện hàng tiêu đề 8 và bỏ qua dòng Tổng cộng & Chữ ký
  const parsed = await parseAndValidateExcelBuffer(reportBuffer, { columns });
  assert.equal(parsed.summary.validCount, 2);
  assert.equal(parsed.validRows[0].data.code, 'DT-001');
  assert.equal(parsed.validRows[1].data.code, 'DT-002');
});

test('UC08 Cloud Storage – Nhận diện chính xác Google Drive, OneDrive/SharePoint, Dropbox, iCloud', () => {
  assert.equal(
    detectCloudProvider('https://drive.google.com/file/d/1AbCdEfGhIjKlMn/view?usp=sharing').code,
    'google_drive'
  );
  assert.equal(
    detectCloudProvider('https://vhb-my.sharepoint.com/:b:/g/personal/qlkh/EVx123').code,
    'onedrive'
  );
  assert.equal(
    detectCloudProvider('https://www.dropbox.com/s/xyz/Bai_Bao_Scopus_Q1.pdf?dl=0').code,
    'dropbox'
  );
  assert.equal(
    detectCloudProvider('https://www.icloud.com/iclouddrive/098abc#MinhChung').code,
    'icloud'
  );

  // Tự động rút tên tệp hoặc đặt tên gọn theo nền tảng Cloud
  assert.equal(
    inferLinkDisplayTitle(
      'https://www.dropbox.com/s/xyz/Bai_Bao_Scopus_Q1.pdf?dl=0',
      'Bài báo / Toàn văn'
    ),
    'Bai_Bao_Scopus_Q1.pdf'
  );
  assert.match(
    inferLinkDisplayTitle(
      'https://drive.google.com/file/d/1AbCdEfGhIjKlMn/view?usp=sharing',
      'Quyết định'
    ),
    /Google Drive/
  );
});

test('Quản lý lưu trữ dài hạn – Phân vùng thư mục uploads/YYYY/MM & Đầy đủ Enum Nhật ký UC15', () => {
  const { relativeSubdir } = resolveCurrentUploadSubdir(new Date('2026-12-30T03:00:00Z'));
  assert.equal(relativeSubdir, '2026/12');

  for (const requiredAction of [
    'ATTACH_CLOUD_LINK',
    'FINALIZE_CONVERSION',
    'VERSION_UPGRADE',
    'DEACTIVATE_RULE',
    'AUTO_BACKUP',
    'EXPORT_BACKUP',
    'STORAGE_MAINTENANCE',
  ]) {
    assert.ok(AUDIT_ACTIONS.includes(requiredAction), `Thiếu action nhật ký: ${requiredAction}`);
  }
});

test('Cronjob 00:00 (12h đêm GMT+7) – Tính chính xác thời gian chờ tới nửa đêm giờ Việt Nam', () => {
  // 23:59:30 giờ Việt Nam (16:59:30 UTC) -> còn đúng 30.000 ms (30 giây) là tới 00:00:00 đêm
  const nearMidnightVN = new Date('2026-12-30T16:59:30.000Z');
  const info = getMidnightScheduleInfo(nearMidnightVN, 'Asia/Ho_Chi_Minh');
  assert.equal(info.hour, 23);
  assert.equal(info.minute, 59);
  assert.equal(info.second, 30);
  assert.equal(info.msUntilMidnight, 30 * 1000);
  assert.equal(info.nextMidnightIso, '2026-12-30T17:00:00.000Z');
});

test('Chính sách Backup – Xoay vòng nghiêm ngặt chỉ giữ đúng 5 bản sao lưu gần nhất', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vhb-backup-test-'));
  try {
    const baseTime = Date.now() - 10 * 60 * 1000;
    for (let i = 1; i <= 8; i += 1) {
      const fPath = path.join(tmpDir, `vhb_nckh_backup_2026120${i}_000000.json.gz`);
      fs.writeFileSync(fPath, `backup-${i}`);
      const t = new Date(baseTime + i * 10000);
      fs.utimesSync(fPath, t, t);
    }

    const removed = pruneExcessBackupFiles(5, tmpDir);
    assert.equal(removed, 3);

    const remaining = fs.readdirSync(tmpDir).sort();
    assert.equal(remaining.length, 5);
    assert.deepEqual(remaining, [
      'vhb_nckh_backup_20261204_000000.json.gz',
      'vhb_nckh_backup_20261205_000000.json.gz',
      'vhb_nckh_backup_20261206_000000.json.gz',
      'vhb_nckh_backup_20261207_000000.json.gz',
      'vhb_nckh_backup_20261208_000000.json.gz',
    ]);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Duyệt chi phí & Giải ngân theo Đợt (Confirm 2 phía) – Không vượt trần Kinh phí & phân quyền thành viên đề tài', () => {
  const budget = 35_000_000;
  // Đợt 1 (20% = 7tr) đã giải ngân chờ GV xác nhận + Đợt 2 (30% = 10.5tr) đang chờ duyệt
  const summary1 = computeDisbursementTotals(
    [
      { amount: 7_000_000, status: 'cho_xac_nhan' },
      { amount: 10_500_000, status: 'cho_duyet' },
      { amount: 5_000_000, status: 'tu_choi' }, // Đơn bị từ chối không trừ hạn mức
    ],
    budget
  );
  assert.equal(summary1.disbursedAmount, 7_000_000);
  assert.equal(summary1.confirmedDisbursedAmount, 0);
  assert.equal(summary1.pendingDisbursementAmount, 10_500_000);
  assert.equal(summary1.remainingToCommit, 17_500_000);
  assert.equal(summary1.paymentStatus, 'cho_xac_nhan');
  assert.equal(summary1.disbursedPercent, 20);

  // Chặn lập thêm đơn vượt quá 17.500.000 VNĐ còn lại
  assert.throws(
    () =>
      assertWithinProjectBudget({
        projectBudget: budget,
        committedAmount: summary1.disbursedAmount + summary1.pendingDisbursementAmount,
        requestedAmount: 20_000_000,
      }),
    /vượt quá hạn mức kinh phí còn lại/
  );

  // Giảng viên là Chủ nhiệm trực tiếp của đề tài -> được phép xem Kinh phí đề tài mình để xác nhận 2 phía
  const ownProject = {
    code: 'DT-KTQT-2026-002',
    budget: 35_000_000,
    members: [{ personId: '65f000000000000000000088', fullName: 'TS. Nguyễn Văn An', role: 'chu_nhiem' }],
  };
  assert.equal(
    isUserParticipantOnRecord(ownProject, {
      role: 'lecturer',
      personId: '65f000000000000000000088',
    }),
    true
  );
  const maskedOwn = maskRecordForUser(ownProject, {
    role: 'lecturer',
    personId: '65f000000000000000000088',
  });
  assert.equal(maskedOwn.budget, 35_000_000);

  // Kiểm tra bộ giải mã sắp xếp an toàn
  assert.deepEqual(resolveSafeSort('budget_desc'), { budget: -1, updatedAt: -1 });
  assert.deepEqual(resolveSafeSort('unknown_injection', { createdAt: -1 }), { createdAt: -1 });
});

test('Ma trận Phân quyền & Thanh điều hướng 5 Vai trò – Tách biệt rõ ràng chức năng từng Role', () => {
  const countItems = (role) =>
    getNavigationGroupsForRole(role).reduce((acc, grp) => acc + grp.items.length, 0);

  // Số lượng mục menu trên Sidebar Nghiệp vụ phân hóa rõ rệt theo 5 vai trò (đã tách riêng Cài đặt & Điều hành Hệ thống của Admin sang Sidebar Admin Console độc lập)
  assert.equal(countItems(ROLES.ADMIN), 10);
  assert.equal(countItems(ROLES.STAFF), 10);
  assert.equal(countItems(ROLES.FACULTY_LEADER), 9);
  assert.equal(countItems(ROLES.LECTURER), 8);
  assert.equal(countItems(ROLES.STUDENT), 4);

  // Không gian Điều hành & Cài đặt Hệ thống (Admin Console Sidebar) độc lập hoàn toàn với 3 nhóm / 7 chức năng chuyên biệt
  const adminConsoleGroups = getAdminConsoleGroups();
  assert.equal(adminConsoleGroups.length, 3);
  const adminConsoleItems = adminConsoleGroups.flatMap((grp) => grp.items);
  assert.equal(adminConsoleItems.length, 7);
  assert.ok(adminConsoleItems.some((item) => item.path === '/he-thong?tab=emails'));
  assert.equal(isAdminConsoleRoute('/he-thong'), true);
  assert.equal(isAdminConsoleRoute('/ui-kit'), true);
  assert.equal(isAdminConsoleRoute('/de-tai'), false);
  const emailNavInfo = resolveNavInfoForRole('/he-thong', ROLES.ADMIN, '?tab=emails');
  assert.equal(emailNavInfo.title, 'Trung tâm Email & Mẫu thư');

  // Sinh viên chỉ được vào 4 trang cốt lõi (Tổng quan, NCKH SV, Công bố, Văn bản), chặn M04/M07/M03/M02/M11/UI-Kit
  assert.equal(canRoleAccessPath(ROLES.STUDENT, '/nckh-sinh-vien'), true);
  assert.equal(canRoleAccessPath(ROLES.STUDENT, '/cong-bo'), true);
  assert.equal(canRoleAccessPath(ROLES.STUDENT, '/van-ban'), true);
  assert.equal(canRoleAccessPath(ROLES.STUDENT, '/de-tai'), false);
  assert.equal(canRoleAccessPath(ROLES.STUDENT, '/tai-lieu-giang-day'), false);
  assert.equal(canRoleAccessPath(ROLES.STUDENT, '/ho-so-nhan-su'), false);
  assert.equal(canRoleAccessPath(ROLES.STUDENT, '/danh-muc'), false);
  assert.equal(canRoleAccessPath(ROLES.STUDENT, '/quy-doi-bao-cao'), false);
  assert.equal(canRoleAccessPath(ROLES.STUDENT, '/ui-kit'), false);
  assert.equal(getPrimaryRecordsPathForRole(ROLES.STUDENT), '/nckh-sinh-vien');

  // Giảng viên không thấy Quản lý nhân sự toàn trường (M03), Danh mục nền (M02), Hệ thống (M01) hay UI Kit
  assert.equal(canRoleAccessPath(ROLES.LECTURER, '/de-tai'), true);
  assert.equal(canRoleAccessPath(ROLES.LECTURER, '/quy-doi-bao-cao'), true);
  assert.equal(canRoleAccessPath(ROLES.LECTURER, '/ho-so-nhan-su'), false);
  assert.equal(canRoleAccessPath(ROLES.LECTURER, '/danh-muc'), false);
  assert.equal(canRoleAccessPath(ROLES.LECTURER, '/ui-kit'), false);

  // Lãnh đạo Khoa được quản lý/xem Nhân sự Khoa (M03) & Xuất báo cáo, nhưng không vào Cấu hình danh mục (M02)
  assert.equal(canRoleAccessPath(ROLES.FACULTY_LEADER, '/ho-so-nhan-su'), true);
  assert.equal(canRoleAccessPath(ROLES.FACULTY_LEADER, '/danh-muc'), false);
  assert.equal(hasPermission(ROLES.FACULTY_LEADER, PERMISSIONS.REPORTS_EXPORT), true);
  assert.equal(hasPermission(ROLES.LECTURER, PERMISSIONS.REPORTS_EXPORT), false);
  assert.equal(ROLE_SCOPE[ROLES.FACULTY_LEADER], 'unit');
  assert.equal(ROLE_SCOPE[ROLES.LECTURER], 'self');
  assert.equal(ROLE_SCOPE[ROLES.STUDENT], 'self');
  assert.deepEqual(ROUTE_ALLOWED_ROLES['/ui-kit'], [ROLES.ADMIN]);
});

test('Chịu lỗi Sập Máy chủ, Gián đoạn CSDL & Cầu nối WebSocket Vite HMR (Zero Console Errors)', async () => {
  // 1. Bảo vệ SPA Fallback không trả nhầm text/html cho gói JS/CSS hoặc /@vite/client
  assert.equal(shouldFallbackToSpaIndex('/'), true);
  assert.equal(shouldFallbackToSpaIndex('/ho-so-nhan-su'), true);
  assert.equal(shouldFallbackToSpaIndex('/de-tai'), true);
  assert.equal(shouldFallbackToSpaIndex('/api/dashboard/summary'), false);
  assert.equal(shouldFallbackToSpaIndex('/assets/PeoplePage-oldhash.js'), false);
  assert.equal(shouldFallbackToSpaIndex('/uploads/2026-12/evidence.pdf'), false);
  assert.equal(shouldFallbackToSpaIndex('/@vite/client'), false);
  assert.equal(shouldFallbackToSpaIndex('/favicon.svg'), false);

  // 2. Cổng bảo vệ sẵn sàng MongoDB: cho phép /health đi qua, trả 503 DB_UNAVAILABLE ngay lập tức cho truy vấn nghiệp vụ khi mất DB
  let reconnectTriggered = 0;
  const guardWhenDown = createDbReadinessGuard({
    checkConnected: () => false,
    triggerReconnect: () => {
      reconnectTriggered += 1;
    },
  });

  let healthPassed = false;
  guardWhenDown({ path: '/health' }, {}, () => {
    healthPassed = true;
  });
  assert.equal(healthPassed, true);
  assert.equal(reconnectTriggered, 0);

  let capturedStatus = null;
  let capturedBody = null;
  const mockRes = {
    headers: {},
    setHeader(k, v) {
      this.headers[k] = v;
    },
    status(code) {
      capturedStatus = code;
      return this;
    },
    json(payload) {
      capturedBody = payload;
      return this;
    },
  };
  guardWhenDown({ path: '/projects' }, mockRes, () => {
    assert.fail('Không được đi sâu vào Mongoose khi CSDL đang đứt kết nối');
  });
  assert.equal(capturedStatus, 503);
  assert.equal(capturedBody?.code, 'DB_UNAVAILABLE');
  assert.equal(capturedBody?.retryable, true);
  assert.equal(reconnectTriggered, 1);

  // 3. Phân loại lỗi sập máy chủ & chính sách chỉ tự động retry cho GET (không bao giờ tự retry POST/PUT/DELETE tránh trùng dữ liệu)
  const netRefusedErr = { code: 'ERR_NETWORK', message: 'Network Error' };
  const dbDownErr = {
    response: { status: 503, data: { code: 'DB_UNAVAILABLE', message: 'Mất CSDL' } },
  };
  const validationErr = {
    response: { status: 422, data: { message: 'Thiếu tên đề tài' } },
  };

  assert.equal(classifyOutageError(netRefusedErr, true), OUTAGE_STATUS.SERVER_DOWN);
  assert.equal(classifyOutageError(netRefusedErr, false), OUTAGE_STATUS.BROWSER_OFFLINE);
  assert.equal(classifyOutageError(dbDownErr, true), OUTAGE_STATUS.DB_UNAVAILABLE);
  assert.equal(classifyOutageError(validationErr, true), null);

  assert.equal(
    shouldAutoRetryRequest({ method: 'get', url: '/people', __vhbRetryCount: 0 }, netRefusedErr, true),
    true
  );
  assert.equal(
    shouldAutoRetryRequest({ method: 'get', url: '/people', __vhbRetryCount: 2 }, netRefusedErr, true),
    false
  );
  assert.equal(
    shouldAutoRetryRequest({ method: 'get', url: '/health', __vhbRetryCount: 0 }, netRefusedErr, true),
    false
  );
  assert.equal(
    shouldAutoRetryRequest({ method: 'post', url: '/projects', __vhbRetryCount: 0 }, netRefusedErr, true),
    false
  );
  assert.equal(
    shouldAutoRetryRequest({ method: 'patch', url: '/disbursements/1', __vhbRetryCount: 0 }, dbDownErr, true),
    false
  );

  const writeMsg = buildResilientErrorMessage({
    error: netRefusedErr,
    outageType: OUTAGE_STATUS.SERVER_DOWN,
    method: 'post',
  });
  assert.match(writeMsg, /giữ nguyên trên màn hình/i);

  // 4. Cầu nối RFC-6455 WebSocket Upgrade cho tab Vite HMR cũ: trả 101 Switching Protocols + khung full-reload rồi đóng sạch
  const frame = buildWebSocketTextFrame('{"type":"full-reload","path":"*"}');
  assert.equal(frame[0], 0x81);
  assert.equal(
    computeWebSocketAcceptKey('dGhlIHNhbXBsZSBub25jZQ=='),
    's3pPLMBiTxaQ9kYGzzhZRbK+xOo='
  );

  const testServer = http.createServer((_req, res) => res.end('ok'));
  attachStaleViteHmrUpgradeBridge(testServer, () => false);
  await new Promise((resolve) => testServer.listen(0, '127.0.0.1', resolve));
  const { port } = testServer.address();

  try {
    const wsPayload = await new Promise((resolve, reject) => {
      const req = http.request({
        host: '127.0.0.1',
        port,
        path: '/',
        headers: {
          Connection: 'Upgrade',
          Upgrade: 'websocket',
          'Sec-WebSocket-Version': '13',
          'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==',
          'Sec-WebSocket-Protocol': 'vite-hmr',
        },
      });
      req.on('upgrade', (res, socket, head) => {
        const chunks = head && head.length ? [head] : [];
        socket.on('data', (chunk) => chunks.push(chunk));
        socket.on('end', () => {
          resolve({
            statusCode: res.statusCode,
            protocol: res.headers['sec-websocket-protocol'],
            rawBuffer: Buffer.concat(chunks),
          });
        });
      });
      req.on('error', reject);
      req.end();
    });

    assert.equal(wsPayload.statusCode, 101);
    assert.equal(wsPayload.protocol, 'vite-hmr');
    assert.match(wsPayload.rawBuffer.toString('utf8'), /"type":"full-reload"/);
  } finally {
    await new Promise((resolve) => testServer.close(resolve));
  }

  // 7. Tự động dò kết nối MongoDB bên trong Docker khi tệp .env vô tình chứa 127.0.0.1 / localhost
  const dockerCandidates = buildDockerMongoCandidateUris(
    'mongodb://127.0.0.1:27017/nckh_vhb',
    true
  );
  assert.equal(dockerCandidates[0], 'mongodb://mongodb:27017/nckh_vhb');
  assert.ok(dockerCandidates.includes('mongodb://vhb-iris-mongodb:27017/nckh_vhb'));
  assert.ok(dockerCandidates.includes('mongodb://mongo:27017/nckh_vhb'));
  assert.ok(dockerCandidates.includes('mongodb://host.docker.internal:27017/nckh_vhb'));
  assert.ok(dockerCandidates.includes('mongodb://172.17.0.1:27017/nckh_vhb'));

  // Khi chạy ngoài máy thật (inDocker = false), giữ nguyên đúng 1 URI cấu hình
  assert.deepEqual(
    buildDockerMongoCandidateUris('mongodb://127.0.0.1:27017/nckh_vhb', false),
    ['mongodb://127.0.0.1:27017/nckh_vhb']
  );
});
