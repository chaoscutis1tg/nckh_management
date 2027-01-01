import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { BACKEND_ROOT_DIR, FRONTEND_DIST_DIR, PROJECT_ROOT_DIR } from '../src/config/env.js';
import { UPLOAD_ROOT_DIR } from '../src/shared/middlewares/upload.middleware.js';
import { BACKUP_ROOT_DIR } from '../src/modules/system/backup.cron.js';
import { parseBackupBuffer } from '../src/modules/system/storage.service.js';
import { suggestEvaluationGrade } from '../src/shared/utils/grading.js';
import { normalizeVietnamese } from '../src/shared/utils/vietnamese.js';
import {
  buildContributorGroupClause,
  buildRoleScopeFilter,
  isUserParticipantOnRecord,
  maskListForUser,
  mergeQueryWithScope,
} from '../src/shared/utils/scopeFilter.js';
import { BaseRepository, resolveSafeSort } from '../src/shared/base/base.repository.js';
import {
  assertSettlementLockNotViolated,
  computeCouncilAverageFromMembers,
  isProjectLockedAfterSettlement,
} from '../src/shared/base/subSchemas.js';
import { createRateLimiter } from '../src/shared/middlewares/rateLimit.middleware.js';
import { errorHandler } from '../src/shared/middlewares/error.middleware.js';
import {
  assertProjectEligibleForDisbursement,
  assertProposalReviewLifecycleAllowed,
  assertValidEventLifecycle,
  assertValidIpAssetLifecycle,
  assertValidOfficialDocumentLifecycle,
  assertValidProjectStatusTransition,
  assertValidResearchGroupLifecycle,
  assertValidTeachingMaterialLifecycle,
  resolveOfficialDocumentStatus,
} from '../src/shared/services/lifecycle.service.js';
import { resolveSafeAttachmentPath } from '../src/modules/attachments/attachment.routes.js';
import {
  assertWithinProjectBudget,
  computeDisbursementTotals,
} from '../src/modules/disbursements/disbursement.service.js';
import {
  distributeProductCredits,
  executeConversionCalculation,
  parseStartYearFromAcademicYear,
} from '../src/modules/conversions/conversion.engine.js';
import {
  buildDefaultCloudTitle,
  isValidHttpUrl,
  normalizeCloudUrl,
  parseCloudLinkInfo,
} from '../../frontend/src/lib/cloudLinks.js';
import {
  formatCurrencyVND,
  formatDateVN,
  formatFileSize,
  formatPersonWithDegree,
} from '../../frontend/src/lib/formatters.js';
import {
  getUserInitials,
  resolveProfileBannerStyle,
} from '../../frontend/src/layouts/lib/profileBanners.js';
import {
  buildQrSvgMarkup,
  generateQrMatrix,
} from '../../frontend/src/lib/qrSvg.js';
import { parseMutationForUndo } from '../../frontend/src/stores/undo.store.js';
import {
  assertProposalWindowOpenForUser,
  computeTopicSimilarity,
  evaluateProposalWindowStatus,
} from '../src/modules/system/proposalIntelligence.service.js';
import {
  clearProposalDraft,
  formatRemainingDurationVN,
  hasMeaningfulDraftContent,
  loadProposalDraft,
  saveProposalDraft,
} from '../../frontend/src/lib/proposalDraftStorage.js';
import {
  buildOfficialCertificateMeta,
  parseCertificateSerialLookup,
} from '../src/shared/utils/certificateSerial.js';
import {
  DEFAULT_EMAIL_TRIGGERS,
  EMAIL_TEMPLATE_CATALOG,
  EMAIL_TONE_PALETTES,
  renderVhbIrisEmailTemplate,
} from '../src/modules/system/emailTemplates.service.js';
import { isEmailTriggerEnabled } from '../src/modules/system/email.service.js';

// ==================== KIỂM THỬ HỘP TRẮNG (WHITE-BOX TESTING) ====================

test('[White-Box 01] Branch & Boundary Coverage – Thang điểm Hội đồng M04/M05 vs Giáo trình M07', () => {
  // Kiểm tra đầy đủ biên dưới, biên trên, điểm thập phân (Math.floor) và giá trị ngoài miền [0, 100] trả về null an toàn
  assert.equal(suggestEvaluationGrade(-0.1, 'project'), null);
  assert.equal(suggestEvaluationGrade(100.1, 'project'), null);
  assert.equal(suggestEvaluationGrade(Number.NaN, 'project'), null);

  // Miền Đề tài (M04/M05)
  assert.equal(suggestEvaluationGrade(0, 'project').code, 'khong_dat');
  assert.equal(suggestEvaluationGrade(49.99, 'project').code, 'khong_dat');
  assert.equal(suggestEvaluationGrade(50, 'project').code, 'trung_binh');
  assert.equal(suggestEvaluationGrade(69.9, 'project').code, 'trung_binh');
  assert.equal(suggestEvaluationGrade(70, 'project').code, 'kha');
  assert.equal(suggestEvaluationGrade(79.95, 'project').code, 'kha');
  assert.equal(suggestEvaluationGrade(80, 'project').code, 'gioi');
  assert.equal(suggestEvaluationGrade(89.99, 'project').code, 'gioi');
  assert.equal(suggestEvaluationGrade(90, 'project').code, 'xuat_sac');
  assert.equal(suggestEvaluationGrade(100, 'project').code, 'xuat_sac');

  // Miền Giáo trình (M07)
  assert.equal(suggestEvaluationGrade(69.99, 'teaching_material').code, 'khong_nghiem_thu');
  assert.equal(suggestEvaluationGrade(70, 'teaching_material').code, 'hop_lai');
  assert.equal(suggestEvaluationGrade(79.9, 'teaching_material').code, 'hop_lai');
  assert.equal(suggestEvaluationGrade(80, 'teaching_material').code, 'dat_chinh_sua');
  assert.equal(suggestEvaluationGrade(89.9, 'teaching_material').code, 'dat_chinh_sua');
  assert.equal(suggestEvaluationGrade(90, 'teaching_material').code, 'dat_cao');
});

test('[White-Box 02] Condition & Security Coverage – Chống ReDoS, Escape Regex & Sort Whitelist trong BaseRepository', () => {
  const repo = new BaseRepository(null, {
    defaultSearchFields: ['titleNormalized', 'code'],
    scopeConfig: {
      unitField: 'unitId',
      personIdFields: ['members.personId'],
      normalizedNameFields: ['leaderNameNormalized'],
    },
  });

  // Từ khóa chứa ký tự đặc biệt Regex và dài quá 120 ký tự -> phải được cắt <= 120 và escape an toàn
  const hostileKeyword = `[a+]+(b)*?$^|\\${'x'.repeat(200)}`;
  const q = repo.buildScopedQuery({
    keyword: hostileKeyword,
    user: { role: 'admin' },
  });
  assert.equal(q.deletedAt, null);
  assert.ok(Array.isArray(q.$or));
  const rawPattern = q.$or[0].titleNormalized.$regex;
  assert.ok(rawPattern.length <= 140);
  assert.doesNotThrow(() => new RegExp(rawPattern, 'i'));

  // Kiểm tra đầy đủ các khóa sắp xếp hợp lệ (kèm tie-breaker createdAt: -1 ổn định phân trang) & từ chối khóa lạ
  assert.deepEqual(resolveSafeSort('newest'), { createdAt: -1 });
  assert.deepEqual(resolveSafeSort('oldest'), { createdAt: 1 });
  assert.deepEqual(resolveSafeSort('budget_asc'), { budget: 1, updatedAt: -1 });
  assert.deepEqual(resolveSafeSort('code_desc'), { code: -1, createdAt: -1 });
  assert.deepEqual(resolveSafeSort('$where:malicious', { updatedAt: -1 }), { updatedAt: -1 });
});

test('[White-Box 03] Multi-Condition Coverage – buildRoleScopeFilter, mergeQueryWithScope & maskListForUser', () => {
  const validUnitId = '65f000000000000000000010';
  const validPersonId = '65f000000000000000000020';

  // 1. Admin & Staff -> rỗng {} (toàn trường)
  assert.deepEqual(buildRoleScopeFilter({ role: 'admin' }), {});
  assert.deepEqual(buildRoleScopeFilter({ role: 'staff' }), {});

  // 2. Faculty Leader thiếu unitId -> khóa cứng _id: null để không khớp nhầm bản ghi unitId: null
  assert.deepEqual(buildRoleScopeFilter({ role: 'faculty_leader', unitId: '' }), { _id: null });
  const deanFilter = buildRoleScopeFilter({ role: 'faculty_leader', unitId: validUnitId });
  assert.equal(String(deanFilter.unitId), validUnitId);

  // 2b. Giảng viên / Sinh viên trên phân hệ Khoa (allowUnitBrowse: true): khóa cứng theo Khoa + hỗ trợ viewScope='mine'
  const lecFacultyBrowse = buildRoleScopeFilter(
    { role: 'lecturer', unitId: validUnitId, personId: validPersonId, fullName: 'TS. Nguyễn Văn An' },
    { allowUnitBrowse: true, viewScope: 'faculty' }
  );
  assert.equal(String(lecFacultyBrowse.unitId), validUnitId);
  assert.equal(lecFacultyBrowse.$or, undefined);

  const lecMineBrowse = buildRoleScopeFilter(
    { role: 'lecturer', unitId: validUnitId, personId: validPersonId, fullName: 'TS. Nguyễn Văn An' },
    { allowUnitBrowse: true, viewScope: 'mine' }
  );
  assert.equal(String(lecMineBrowse.unitId), validUnitId);
  assert.ok(Array.isArray(lecMineBrowse.$or));

  // 2c. Bộ lọc Đối tượng thực hiện (Giảng viên vs Sinh viên) cho Trưởng khoa
  const stuClause = buildContributorGroupClause('student', {
    studentIds: [validPersonId],
    studentNames: ['Đỗ Văn Khoa'],
    arrayPaths: ['authors'],
  });
  assert.ok(Array.isArray(stuClause.$or));

  const lecClause = buildContributorGroupClause('lecturer', {
    lecturerIds: [validPersonId],
    studentIds: ['65f000000000000000000099'],
    arrayPaths: ['authors'],
  });
  assert.ok(Array.isArray(lecClause.$and));

  // 3. Lecturer trên bảng Person (selfPersonCollection: true) có personId và không có personId
  const selfWithId = buildRoleScopeFilter(
    { role: 'lecturer', personId: validPersonId, fullName: 'Đỗ Văn Khoa' },
    { selfPersonCollection: true }
  );
  assert.equal(String(selfWithId._id), validPersonId);

  const selfByName = buildRoleScopeFilter(
    { role: 'student', personId: null, fullName: 'Đỗ Văn Khoa' },
    { selfPersonCollection: true }
  );
  assert.equal(selfByName.fullNameNormalized, 'do van khoa');

  // 4. Gộp 2 mệnh đề $or đồng thời không làm ghi đè nhau
  const merged = mergeQueryWithScope(
    { deletedAt: null, $or: [{ code: 'DT-01' }] },
    { $or: [{ 'members.personId': validPersonId }] }
  );
  assert.equal(merged.$or, undefined);
  assert.equal(merged.$and.length, 2);

  // 5. Che dấu kinh phí trên danh sách hỗn hợp (1 đề tài mình tham gia + 1 đề tài người khác)
  const records = [
    {
      code: 'DT-OWN',
      budget: 50_000_000,
      disbursedAmount: 10_000_000,
      confirmedDisbursedAmount: 10_000_000,
      pendingDisbursementAmount: 0,
      conflictOfInterestNote: 'Mật',
      members: [{ personId: validPersonId, fullName: 'TS. Nguyễn Văn An' }],
    },
    {
      code: 'DT-OTHER',
      budget: 80_000_000,
      disbursedAmount: 20_000_000,
      confirmedDisbursedAmount: 20_000_000,
      pendingDisbursementAmount: 5_000_000,
      conflictOfInterestNote: 'Mật',
      members: [{ personId: '65f000000000000000000099', fullName: 'Người khác' }],
    },
  ];

  const maskedForLecturer = maskListForUser(records, {
    role: 'lecturer',
    personId: validPersonId,
    fullName: 'TS. Nguyễn Văn An',
  });
  assert.equal(maskedForLecturer[0].budget, 50_000_000);
  assert.equal(maskedForLecturer[0].disbursedAmount, 10_000_000);
  assert.equal(maskedForLecturer[0].conflictOfInterestNote, '');
  assert.equal(maskedForLecturer[1].budget, null);
  assert.equal(maskedForLecturer[1].disbursedAmount, null);
  assert.equal(maskedForLecturer[1].confirmedDisbursedAmount, null);
  assert.equal(maskedForLecturer[1].pendingDisbursementAmount, null);

  // Sinh viên khớp qua GVHD / tên chuẩn hóa
  assert.equal(
    isUserParticipantOnRecord(
      { supervisors: [{ fullName: 'TS. Nguyễn Văn An' }] },
      { role: 'lecturer', fullName: 'TS. Nguyen Van An' }
    ),
    true
  );
});

test('[White-Box 04] Path & Loop Coverage – Động cơ Quy đổi Giờ NCKH (UC12–UC13)', () => {
  assert.equal(parseStartYearFromAcademicYear('2026-2027'), 2026);
  assert.equal(normalizeVietnamese('Nghiên cứu Đổi mới Sáng tạo'), 'nghien cuu doi moi sang tao');

  // Kiểm tra 7 đồng tác giả chia lẻ 1/7 không bao giờ vượt trần nhờ bù sai số làm tròn ở phần tử cuối
  const sevenAuthors = Array.from({ length: 7 }, (_, idx) => ({
    fullName: `Tác giả ${idx + 1}`,
    roles: [idx === 0 ? 'tac_gia_chinh' : 'dong_tac_gia'],
  }));
  const credits = distributeProductCredits(sevenAuthors, {
    standardPoints: 2.5,
    standardHours: 500,
    distributionMode: 'lead_bonus',
    leadBonusPercent: 30,
  });
  const totalHours = Math.round(credits.reduce((s, c) => s + c.convertedHours, 0) * 100) / 100;
  const totalPoints = Math.round(credits.reduce((s, c) => s + c.convertedPoints, 0) * 100) / 100;
  assert.equal(totalHours, 500);
  assert.equal(totalPoints, 2.5);

  // Ưu tiên quy tắc năm học cụ thể hoặc mức giờ cao nhất khi cùng khớp
  const calc = executeConversionCalculation({
    academicYear: '2026-2027',
    rules: [
      {
        _id: 'r_all',
        ruleGroupCode: 'R-ALL',
        version: 1,
        name: 'Quy tắc chung',
        academicYear: 'ALL',
        productCategory: 'ip_asset',
        subTypeMatch: 'ALL',
        standardPoints: 1.5,
        standardHours: 300,
        distributionMode: 'equal_split',
        isActive: true,
      },
      {
        _id: 'r_patent',
        ruleGroupCode: 'R-PATENT',
        version: 2,
        name: 'Bằng độc quyền sáng chế',
        academicYear: '2026-2027',
        productCategory: 'ip_asset',
        subTypeMatch: 'sang_che',
        standardPoints: 4.0,
        standardHours: 800,
        distributionMode: 'equal_split',
        isActive: true,
      },
    ],
    products: [
      {
        productCategory: 'ip_asset',
        sourceId: 'ip1',
        sourceCode: 'SHTT-001',
        sourceTitle: 'Sáng chế AI',
        sourceSubType: 'sang_che',
        matchTokens: ['sang_che'],
        contributors: [
          { personId: 'p1', personName: 'TS. An', roles: ['tac_gia_chinh'], isInternalVhb: true },
          { personId: 'p2', personName: 'TS. Bình', roles: ['dong_tac_gia'], isInternalVhb: true },
        ],
      },
    ],
  });
  assert.equal(calc.allocations.length, 2);
  assert.equal(calc.allocations[0].convertedHours, 400);
  assert.equal(calc.summary.totalHours, 800);
});

test('[White-Box 05] State & Boundary Coverage – Giải ngân 2 phía, Chống Path Traversal & Rate Limiter', () => {
  // 1. Đề tài giải ngân đủ 100% và đã xác nhận hết -> trạng thái 'da_chi_du'
  const fullPaid = computeDisbursementTotals(
    [
      { amount: 10_000_000, status: 'da_chi_tra' },
      { amount: 15_000_000, status: 'da_chi_tra' },
    ],
    25_000_000
  );
  assert.equal(fullPaid.paymentStatus, 'da_chi_du');
  assert.equal(fullPaid.disbursedPercent, 100);
  assert.equal(fullPaid.remainingUnpaid, 0);
  assert.equal(fullPaid.remainingToCommit, 0);

  // Biên chính xác bằng hạn mức còn lại -> hợp lệ; vượt 1 đồng -> báo lỗi 400
  const validBudgetCheck = assertWithinProjectBudget({
    projectBudget: 25_000_000,
    committedAmount: 20_000_000,
    requestedAmount: 5_000_000,
  });
  assert.equal(validBudgetCheck.availableAfter, 0);
  assert.equal(validBudgetCheck.percentOfBudget, 20);
  assert.throws(
    () =>
      assertWithinProjectBudget({
        projectBudget: 25_000_000,
        committedAmount: 20_000_000,
        requestedAmount: 5_000_001,
      }),
    /vượt quá hạn mức/
  );

  // 2. Kiểm tra bảo mật đường dẫn tệp đính kèm (Path Traversal & Sibling Directory Prefix)
  const fakeRoot = path.join(os.tmpdir(), 'vhb_uploads_root');
  assert.equal(resolveSafeAttachmentPath('', fakeRoot), null);
  assert.equal(resolveSafeAttachmentPath('   ', fakeRoot), null);
  assert.equal(resolveSafeAttachmentPath('../../etc/passwd', fakeRoot), null);
  assert.equal(resolveSafeAttachmentPath('..\\vhb_uploads_root_secret\\leak.pdf', fakeRoot), null);
  const validResolved = resolveSafeAttachmentPath('2026/12/report.pdf', fakeRoot);
  assert.equal(validResolved, path.resolve(fakeRoot, '2026/12/report.pdf'));

  // 3. Kiểm tra Sliding-Window Rate Limiter chặn đúng ở ngưỡng N+1
  const limiter = createRateLimiter({ windowMs: 60_000, maxRequests: 2 });
  const headers = {};
  const mockRes = { setHeader: (k, v) => { headers[k] = v; } };
  const mockReq = { ip: '10.0.0.99', headers: {} };

  let capturedErr = null;
  limiter(mockReq, mockRes, (err) => { capturedErr = err || null; });
  assert.equal(capturedErr, null);
  assert.equal(headers['X-RateLimit-Remaining'], '1');

  limiter(mockReq, mockRes, (err) => { capturedErr = err || null; });
  assert.equal(capturedErr, null);
  assert.equal(headers['X-RateLimit-Remaining'], '0');

  limiter(mockReq, mockRes, (err) => { capturedErr = err || null; });
  assert.ok(capturedErr);
  assert.equal(capturedErr.statusCode, 429);
});

test('[White-Box 06] Frontend Shared Libraries – Chống XSS URL, Nhận diện Cloud Embed, Tiền tệ VNĐ & Banner Profile', () => {
  // 1. Chặn hoàn toàn giao thức javascript: / data: chống XSS trong trình nhúng minh chứng
  assert.equal(isValidHttpUrl('javascript:alert(1)'), false);
  assert.equal(isValidHttpUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(normalizeCloudUrl('drive.google.com/file/d/1AbC/view'), 'https://drive.google.com/file/d/1AbC/view');
  assert.equal(isValidHttpUrl('drive.google.com/file/d/1AbC/view'), true);

  // 2. Tự động sinh link Preview nhúng trực tiếp cho Google Drive & YouTube
  const driveInfo = parseCloudLinkInfo('https://drive.google.com/file/d/1VhbDoc999/view?usp=sharing');
  assert.equal(driveInfo.providerCode, 'google_drive');
  assert.equal(driveInfo.embedKind, 'iframe');
  assert.equal(driveInfo.embedUrl, 'https://drive.google.com/file/d/1VhbDoc999/preview');

  const ytInfo = parseCloudLinkInfo('https://youtu.be/dQw4w9WgXcQ');
  assert.equal(ytInfo.providerCode, 'youtube');
  assert.equal(ytInfo.embedUrl, 'https://www.youtube.com/embed/dQw4w9WgXcQ');

  assert.equal(
    buildDefaultCloudTitle('https://cdn.vhb.edu.vn/docs/Bao_Cao_Tong_Ket.pdf', 'Báo cáo'),
    'Bao_Cao_Tong_Ket.pdf'
  );

  // 3. Định dạng tiền tệ VNĐ, dung lượng tệp & ghép học vị không lặp tiền tố
  assert.match(formatCurrencyVND(35_000_000), /35\.000\.000 VNĐ/);
  assert.equal(formatCurrencyVND(null), '—');
  assert.equal(formatDateVN('invalid-date'), '—');
  assert.equal(formatFileSize(0), '0 B');
  assert.equal(formatFileSize(1024 * 1024), '1.0 MB');
  assert.equal(formatPersonWithDegree('Tiến sĩ', 'TS. Nguyễn Văn An'), 'TS. Nguyễn Văn An');
  assert.equal(formatPersonWithDegree('Thạc sĩ', 'Lê Minh Hoàng'), 'Thạc sĩ Lê Minh Hoàng');

  // 4. Khởi tạo chữ tắt Avatar & màu Banner tùy chọn an toàn
  assert.equal(getUserInitials('Nguyễn Văn An'), 'NA');
  const customBanner = resolveProfileBannerStyle('custom', '#1E3A8A');
  assert.ok(customBanner.background.includes('#1E3A8A'));
});

test('[White-Box 07] Production Packaging Paths – Định vị bất biến thư mục Dist, Uploads & Backups từ mọi thư mục làm việc', () => {
  assert.equal(path.basename(BACKEND_ROOT_DIR), 'backend');
  assert.equal(FRONTEND_DIST_DIR, path.resolve(PROJECT_ROOT_DIR, 'frontend', 'dist'));
  assert.equal(UPLOAD_ROOT_DIR, path.resolve(BACKEND_ROOT_DIR, 'uploads'));
  assert.equal(BACKUP_ROOT_DIR, path.resolve(PROJECT_ROOT_DIR, 'backups'));
});

test('[White-Box 08] Council Member Scorecard, Auto-Lock Settlement & ISO/IEC 18004 QR Code SVG', () => {
  // 1. Tự động tính điểm trung bình từ phiếu điểm từng thành viên Hội đồng
  assert.equal(computeCouncilAverageFromMembers([]), null);
  assert.equal(
    computeCouncilAverageFromMembers([
      { fullName: 'Chủ tịch', score: 92 },
      { fullName: 'Phản biện 1', score: 88 },
      { fullName: 'Phản biện 2', score: 90 },
      { fullName: 'Thư ký', score: null },
    ]),
    90
  );

  // 2. Cơ chế tự động khóa hồ sơ sau khi Đã nghiệm thu + Đã quyết toán đủ 100% kinh phí
  const lockedRecord = {
    status: 'da_nghiem_thu',
    budget: 30_000_000,
    paymentStatus: 'da_chi_du',
    isUnlockedByAdmin: false,
    councilEvaluation: {
      averageScore: 89,
      grade: 'gioi',
      members: [{ fullName: 'GS. Chủ tịch', role: 'chu_tich', score: 89 }],
    },
    members: [{ fullName: 'TS. Nguyễn Văn An', role: 'chu_nhiem' }],
  };
  assert.equal(isProjectLockedAfterSettlement(lockedRecord), true);
  assert.equal(
    isProjectLockedAfterSettlement({ ...lockedRecord, paymentStatus: 'dang_giai_ngan' }),
    false
  );
  assert.equal(
    isProjectLockedAfterSettlement({ ...lockedRecord, isUnlockedByAdmin: true }),
    false
  );

  // Non-admin cố sửa kinh phí hoặc danh sách thành viên trên hồ sơ đã khóa -> trả lỗi 403
  assert.throws(
    () =>
      assertSettlementLockNotViolated(
        lockedRecord,
        { budget: 45_000_000 },
        { role: 'staff' }
      ),
    (err) => err.statusCode === 403
  );
  // Admin vẫn được phép chỉnh sửa hoặc mở khóa
  assert.doesNotThrow(() =>
    assertSettlementLockNotViolated(
      lockedRecord,
      { budget: 45_000_000 },
      { role: 'admin' }
    )
  );

  // 3. Trình sinh mã QR Vector SVG chuẩn ISO/IEC 18004 (Byte-mode Reed-Solomon ECC-L)
  const qrPayload = 'VHB-VERIFY|M05|SV-CNTT-2026-001|SCORE:91.5|YEAR:2026-2027';
  const matrix = generateQrMatrix(qrPayload);
  assert.ok(Array.isArray(matrix));
  assert.ok(matrix.length >= 21 && matrix.length <= 57);
  assert.equal((matrix.length - 17) % 4, 0);
  // Kiểm tra góc Finder Pattern 7x7 luôn là module tối (true) tại (0,0), (0,6), (6,0)
  assert.equal(matrix[0][0], true);
  assert.equal(matrix[0][6], true);
  assert.equal(matrix[6][0], true);

  const svgMarkup = buildQrSvgMarkup(qrPayload, 120);
  assert.match(svgMarkup, /^<svg[^>]+viewBox=/);
  assert.match(svgMarkup, /shape-rendering="crispEdges"/);
});

test('[White-Box 09] Smart Undo Interceptor (Ctrl + Z) – Nhận diện chính xác thao tác Tạo mới, Cập nhật, Xóa mềm & Ngừng sử dụng', () => {
  const sampleId = '65f000000000000000000099';

  // 1. Không bắt các truy vấn GET hoặc chính endpoint /undo, /auth/*
  assert.equal(parseMutationForUndo({ method: 'GET', url: '/projects' }), null);
  assert.equal(parseMutationForUndo({ method: 'POST', url: '/undo' }), null);
  assert.equal(parseMutationForUndo({ method: 'POST', url: '/auth/login' }), null);

  // 2. Tạo mới đề tài M04 -> operation = 'create'
  const createUndo = parseMutationForUndo({
    method: 'POST',
    url: '/projects',
    responseBody: { data: { _id: sampleId, code: 'DT-CNTT-2026-500' } },
  });
  assert.equal(createUndo.entityKey, 'project');
  assert.equal(createUndo.operation, 'create');
  assert.equal(createUndo.targetId, sampleId);
  assert.match(createUndo.description, /DT-CNTT-2026-500/);

  // 3. Cập nhật đề tài -> operation = 'update'
  const updateUndo = parseMutationForUndo({
    method: 'PATCH',
    url: `/projects/${sampleId}`,
    responseBody: { data: { _id: sampleId, code: 'DT-CNTT-2026-500' } },
  });
  assert.equal(updateUndo.operation, 'update');

  // 4. Xóa mềm thông thường vs Tự động chuyển Ngừng sử dụng (UC07 deactivatedInstead)
  const deleteUndo = parseMutationForUndo({
    method: 'DELETE',
    url: `/documents/${sampleId}`,
    responseBody: { message: 'Đã xóa' },
  });
  assert.equal(deleteUndo.entityKey, 'document');
  assert.equal(deleteUndo.operation, 'delete');

  const deactivateUndo = parseMutationForUndo({
    method: 'DELETE',
    url: `/people/${sampleId}`,
    responseBody: { data: { deactivatedInstead: true, item: { _id: sampleId, code: 'GV-01' } } },
  });
  assert.equal(deactivateUndo.entityKey, 'person');
  assert.equal(deactivateUndo.operation, 'deactivate');
});

test('[White-Box 10] Disaster Recovery Parser – Giải mã an toàn cả tệp Backup JSON thuần và Gzip (.json.gz), chặn tệp hỏng', () => {
  const validPayload = {
    backupMeta: { system: 'VHB', version: '1.0.0' },
    collections: { units: [{ _id: '65f000000000000000000010', code: 'CNTT' }] },
  };
  const plainBuf = Buffer.from(JSON.stringify(validPayload), 'utf8');
  const gzBuf = zlib.gzipSync(plainBuf);

  assert.equal(parseBackupBuffer(plainBuf).collections.units[0].code, 'CNTT');
  assert.equal(parseBackupBuffer(gzBuf).collections.units[0].code, 'CNTT');

  // Chặn tệp rỗng, Gzip hỏng và JSON thiếu cấu trúc collections
  assert.throws(() => parseBackupBuffer(Buffer.alloc(0)), (e) => e.statusCode === 400);
  assert.throws(() => parseBackupBuffer(Buffer.from([0x1f, 0x8b, 0x00, 0xff])), (e) => e.statusCode === 400);
  assert.throws(
    () => parseBackupBuffer(Buffer.from(JSON.stringify({ hello: 'world' }), 'utf8')),
    (e) => e.statusCode === 400
  );
});

test('[White-Box 11] Global Exception Handler – Phân loại chính xác CastError (400), ValidationError (422), Duplicate Key (409), JSON Syntax (400), Timeout (503) & Multer (400)', () => {
  const invokeErr = (err) => {
    let capturedStatus = 200;
    let capturedBody = null;
    const mockRes = {
      status(code) {
        capturedStatus = code;
        return this;
      },
      json(payload) {
        capturedBody = payload;
        return this;
      },
    };
    errorHandler(err, {}, mockRes, () => {});
    return { status: capturedStatus, body: capturedBody };
  };

  // 1. CastError -> 400
  const castRes = invokeErr({ name: 'CastError', path: '_id' });
  assert.equal(castRes.status, 400);
  assert.equal(castRes.body.success, false);

  // 2. Mongoose ValidationError -> 422
  const valRes = invokeErr({
    name: 'ValidationError',
    errors: { titleVi: { message: 'Tên đề tài không hợp lệ' } },
  });
  assert.equal(valRes.status, 422);
  assert.equal(valRes.body.errors.titleVi, 'Tên đề tài không hợp lệ');

  // 3. MongoDB Duplicate Key 11000 -> 409 kèm nhãn tiếng Việt rõ nghĩa
  const dupRes = invokeErr({ code: 11000, keyValue: { code: 'DT-CNTT-2026-001' } });
  assert.equal(dupRes.status, 409);
  assert.match(dupRes.body.message, /Mã hồ sơ/);

  // 4. Malformed JSON SyntaxError -> 400
  const jsonErr = new SyntaxError('Unexpected token');
  jsonErr.body = '{bad';
  const jsonRes = invokeErr(jsonErr);
  assert.equal(jsonRes.status, 400);

  // 5. MongoDB Query Timeout (code 50) -> 503
  const timeoutRes = invokeErr({ code: 50 });
  assert.equal(timeoutRes.status, 503);

  // 6. Multer File Size Exceeded -> 400
  const multerRes = invokeErr({ name: 'MulterError', code: 'LIMIT_FILE_SIZE' });
  assert.equal(multerRes.status, 400);
  assert.match(multerRes.body.message, /MB/);
});

test('[White-Box 12] Business Lifecycle State Machine – Ràng buộc Vòng đời Đề tài, Giải ngân, Gia hạn & Văn bản KHCN', () => {
  // 1. Chặn lập/chi giải ngân trên đề tài chưa phê duyệt ('de_xuat') hoặc đã hủy ('huy_bo')
  assert.throws(
    () => assertProjectEligibleForDisbursement({ code: 'DT-01', status: 'de_xuat' }),
    /chưa phê duyệt/
  );
  assert.throws(
    () => assertProjectEligibleForDisbursement({ code: 'DT-02', status: 'huy_bo' }),
    /Hủy bỏ/
  );
  assert.equal(
    assertProjectEligibleForDisbursement({ code: 'DT-03', status: 'dang_thuc_hien' }),
    true
  );

  // 2. Chặn sơ duyệt/phê duyệt lại đối với đề tài đã kết thúc ('da_nghiem_thu' / 'huy_bo')
  assert.throws(
    () => assertProposalReviewLifecycleAllowed({ code: 'DT-04', status: 'da_nghiem_thu' }, 'office'),
    /kết thúc/
  );
  assert.throws(
    () => assertProposalReviewLifecycleAllowed({ code: 'DT-05', status: 'dang_thuc_hien' }, 'faculty'),
    /phê duyệt giao thực hiện/
  );

  // 3. Chặn lùi trạng thái đề tài đã phát sinh giải ngân quay về 'de_xuat' & giới hạn gia hạn tối đa 2 lần
  assert.throws(
    () =>
      assertValidProjectStatusTransition(
        { code: 'DT-06', status: 'dang_thuc_hien', disbursedAmount: 15_000_000 },
        { status: 'de_xuat' }
      ),
    /không thể lùi ngược vòng đời/
  );
  assert.throws(
    () =>
      assertValidProjectStatusTransition(
        { code: 'DT-07', status: 'dang_thuc_hien', disbursedAmount: 0 },
        { extensions: [{ extensionNo: 1 }, { extensionNo: 2 }, { extensionNo: 3 }] }
      ),
    /tối đa 02 lần/
  );
  assert.throws(
    () =>
      assertValidProjectStatusTransition(
        { code: 'DT-08', status: 'dang_thuc_hien', disbursedAmount: 0 },
        {
          extensions: [
            {
              extensionNo: 1,
              previousEndDate: '2027-06-30',
              extendedEndDate: '2027-03-01',
            },
          ],
        }
      ),
    /không được nhỏ hơn/
  );

  // 4. Đồng bộ tự động hiệu lực Văn bản KHCN theo mốc thời gian
  const refNow = new Date('2026-12-30T00:00:00.000Z');
  assert.equal(
    resolveOfficialDocumentStatus({ status: 'con_hieu_luc', effectiveDate: '2027-05-01' }, refNow),
    'chua_hieu_luc'
  );
  assert.equal(
    resolveOfficialDocumentStatus({ status: 'con_hieu_luc', expirationDate: '2025-12-31' }, refNow),
    'het_hieu_luc'
  );
  assert.equal(
    resolveOfficialDocumentStatus({ status: 'bi_thay_the', effectiveDate: '2027-05-01' }, refNow),
    'bi_thay_the'
  );
});

test('[White-Box 13] Full Lifecycle State Machine Across M07 (Học liệu/Sách), M08 (SHTT & Sự kiện), M09 (Nhóm NC) & M10 (Văn bản thay thế)', () => {
  // 1. M07 – Tài liệu Giảng dạy & Sách
  // Chặn xuất bản khi Hội đồng xếp loại Không nghiệm thu hoặc Họp lại HĐ
  assert.throws(
    () =>
      assertValidTeachingMaterialLifecycle(null, {
        materialType: 'giao_trinh',
        status: 'da_xuat_ban',
        councilEvaluation: { gradeCode: 'khong_nghiem_thu' },
      }),
    (err) => err.statusCode === 400
  );
  // Chặn Sách chuyên khảo chuyển sang Đã xuất bản khi thiếu cả ISBN lẫn Nhà xuất bản
  assert.throws(
    () =>
      assertValidTeachingMaterialLifecycle(null, {
        materialType: 'chuyen_khao',
        status: 'da_xuat_ban',
        isbn: '',
        publisher: '',
      }),
    (err) => err.statusCode === 422
  );
  assert.equal(
    assertValidTeachingMaterialLifecycle(null, {
      materialType: 'chuyen_khao',
      status: 'da_xuat_ban',
      isbn: '978-604-80-9999-1',
      publisher: 'NXB Thông tin và Truyền thông',
    }),
    true
  );
  // Chặn lùi tài liệu Đã xuất bản về Đang biên soạn
  assert.throws(
    () =>
      assertValidTeachingMaterialLifecycle(
        { code: 'CK-01', status: 'da_xuat_ban', materialType: 'chuyen_khao' },
        { status: 'dang_bien_soan' }
      ),
    (err) => err.statusCode === 400
  );

  // 2. M08 – Sở hữu Trí tuệ (IpAsset)
  // Chặn chuyển sang Đã cấp văn bằng khi chưa nhập Số văn bằng
  assert.throws(
    () =>
      assertValidIpAssetLifecycle(null, {
        status: 'da_cap_bang',
        certificateNumber: '',
      }),
    (err) => err.statusCode === 422
  );
  // Chặn nhảy cóc từ Từ chối/Hủy đơn sang Đã cấp văn bằng
  assert.throws(
    () =>
      assertValidIpAssetLifecycle(
        { code: 'SH-01', status: 'tu_choi_huy' },
        { status: 'da_cap_bang', certificateNumber: 'VN-1-00123' }
      ),
    (err) => err.statusCode === 400
  );
  // Chặn lùi hồ sơ Đã cấp văn bằng về Đã nộp đơn
  assert.throws(
    () =>
      assertValidIpAssetLifecycle(
        { code: 'SH-02', status: 'da_cap_bang', certificateNumber: 'VN-1-00123' },
        { status: 'da_nop_don' }
      ),
    (err) => err.statusCode === 400
  );

  // 3. M08 – Triển lãm & Hội thảo (Event)
  const refNow = new Date('2026-12-31T00:00:00.000Z');
  assert.throws(
    () =>
      assertValidEventLifecycle(
        null,
        { status: 'da_ket_thuc', startDate: '2027-06-01' },
        refNow
      ),
    (err) => err.statusCode === 422
  );
  assert.throws(
    () =>
      assertValidEventLifecycle(
        { code: 'SK-01', status: 'da_ket_thuc' },
        { status: 'ke_hoach' },
        refNow
      ),
    (err) => err.statusCode === 400
  );

  // 4. M09 – Nhóm Nghiên cứu (ResearchGroup)
  assert.throws(
    () =>
      assertValidResearchGroupLifecycle(null, {
        groupType: 'nhom_manh',
        status: 'dang_hoat_dong',
        members: [{ fullName: 'TS. A', role: 'truong_nhom' }, { fullName: 'ThS. B', role: 'thanh_vien' }],
      }),
    (err) => err.statusCode === 422
  );
  assert.throws(
    () =>
      assertValidResearchGroupLifecycle(
        { code: 'NC-01', groupType: 'nhom_tiem_nang', status: 'ngung_hoat_dong' },
        {
          groupType: 'nhom_manh',
          status: 'ngung_hoat_dong',
          members: [
            { fullName: 'TS. A', role: 'truong_nhom' },
            { fullName: 'TS. B', role: 'thanh_vien' },
            { fullName: 'ThS. C', role: 'thanh_vien' },
          ],
        }
      ),
    (err) => err.statusCode === 400
  );
  assert.equal(
    assertValidResearchGroupLifecycle(null, {
      groupType: 'nhom_manh',
      status: 'dang_hoat_dong',
      members: [
        { fullName: 'TS. A', role: 'truong_nhom' },
        { fullName: 'TS. B', role: 'thanh_vien' },
        { fullName: 'ThS. C', role: 'thanh_vien' },
      ],
    }),
    true
  );

  // 5. M10 – Văn bản Quản lý KHCN chuyển sang Đã bị thay thế
  assert.throws(
    () => assertValidOfficialDocumentLifecycle(null, { status: 'bi_thay_the', replacedByNote: '' }),
    (err) => err.statusCode === 422
  );
  assert.equal(
    assertValidOfficialDocumentLifecycle(null, {
      status: 'bi_thay_the',
      replacedByNote: 'Thay thế bởi Quyết định 888/QĐ-VHB',
    }),
    true
  );
});

test('[White-Box 14] Proposal Intelligence (5-Year Topic Similarity & Submission Window) + Auto-Save Draft Storage', () => {
  // 1. Thuật toán so khớp độ tương đồng tên đề tài tiếng Việt không dấu (bỏ từ nối phổ thông)
  const exactScore = computeTopicSimilarity(
    'Nghiên cứu ứng dụng AI dự báo vi khí hậu nhà màng thông minh',
    'Nghiên cứu ứng dụng AI dự báo vi khí hậu nhà màng thông minh'
  );
  assert.equal(exactScore, 100);

  const highSimScore = computeTopicSimilarity(
    'Xây dựng giải pháp AI và IoT dự báo vi khí hậu nhà màng nông nghiệp Hòa Bình',
    'Nghiên cứu nền tảng IoT & AI dự báo vi khí hậu nhà màng nông nghiệp công nghệ cao Hòa Bình'
  );
  assert.ok(highSimScore >= 65, `Kỳ vọng độ tương đồng cao >= 65%, thực tế: ${highSimScore}%`);

  const unrelatedScore = computeTopicSimilarity(
    'Phát triển du lịch cộng đồng gắn với văn hóa Mường tại Hòa Bình',
    'Thiết kế vi mạch điều khiển động cơ xe điện không chổi than'
  );
  assert.ok(unrelatedScore < 25);

  // 2. Máy trạng thái Đợt Mở / Đóng Cổng Đăng ký Đề tài theo Thời hạn
  const refNow = new Date('2026-10-10T08:00:00.000Z');
  const closedCfg = { proposalWindowEnabled: false, proposalWindowName: 'Đợt 1' };
  assert.equal(evaluateProposalWindowStatus(closedCfg, refNow).canSubmit, false);
  assert.throws(
    () => assertProposalWindowOpenForUser(closedCfg, { role: 'lecturer' }, refNow),
    (e) => e.statusCode === 403
  );
  // Admin / Staff vẫn được phép tạo hồ sơ hỗ trợ ngoại lệ
  assert.doesNotThrow(() =>
    assertProposalWindowOpenForUser(closedCfg, { role: 'admin' }, refNow)
  );

  // Chưa tới ngày mở cổng -> upcoming (canSubmit = false)
  const upcomingCfg = {
    proposalWindowEnabled: true,
    proposalOpenAt: '2026-10-20T00:00:00.000Z',
  };
  const upcomingSt = evaluateProposalWindowStatus(upcomingCfg, refNow);
  assert.equal(upcomingSt.state, 'upcoming');
  assert.equal(upcomingSt.canSubmit, false);

  // Quá hạn chót: tắt nộp muộn -> closed; bật nộp muộn -> grace_late (isLate = true)
  const expiredHard = {
    proposalWindowEnabled: true,
    proposalDeadlineAt: '2026-10-01T00:00:00.000Z',
    proposalAllowLateSubmission: false,
  };
  assert.equal(evaluateProposalWindowStatus(expiredHard, refNow).canSubmit, false);

  const expiredGrace = {
    proposalWindowEnabled: true,
    proposalDeadlineAt: '2026-10-01T00:00:00.000Z',
    proposalAllowLateSubmission: true,
  };
  const graceSt = evaluateProposalWindowStatus(expiredGrace, refNow);
  assert.equal(graceSt.state, 'grace_late');
  assert.equal(graceSt.canSubmit, true);
  assert.equal(graceSt.isLate, true);

  // 3. Lưu nháp tự động biểu mẫu đề xuất (tách theo User & Module, giữ Link Cloud và đếm tệp cục bộ cần chọn lại)
  const memMap = new Map();
  const mockStorage = {
    getItem: (k) => (memMap.has(k) ? memMap.get(k) : null),
    setItem: (k, v) => memMap.set(k, v),
    removeItem: (k) => memMap.delete(k),
  };

  assert.equal(hasMeaningfulDraftContent({ titleVi: '  ', summary: '' }), false);
  assert.equal(saveProposalDraft('M04', 'u1', { titleVi: '' }, mockStorage), null);

  const saved = saveProposalDraft(
    'M04',
    'u1',
    {
      titleVi: 'Đề tài nháp đang viết dở khi mất điện',
      summary: 'Mục tiêu nghiên cứu tự động hóa kiểm định.',
      pendingFiles: [
        { sourceType: 'link', url: 'https://drive.google.com/file/d/1Draft/view', title: 'Thuyết minh Drive' },
        { sourceType: 'local', name: 'local-video.mp4' },
      ],
    },
    mockStorage
  );
  assert.ok(saved);
  assert.equal(saved.savedCloudLinks.length, 1);
  assert.equal(saved.droppedLocalFileCount, 1);

  // Cô lập theo userId: u2 không thấy bản nháp của u1
  assert.equal(loadProposalDraft('M04', 'u2', mockStorage), null);
  const loadedU1 = loadProposalDraft('M04', 'u1', mockStorage);
  assert.equal(loadedU1.titleVi, 'Đề tài nháp đang viết dở khi mất điện');

  assert.equal(clearProposalDraft('M04', 'u1', mockStorage), true);
  assert.equal(loadProposalDraft('M04', 'u1', mockStorage), null);

  assert.match(formatRemainingDurationVN(3 * 24 * 3600 * 1000 + 5 * 3600 * 1000), /3 ngày 5 giờ/);
  assert.match(formatRemainingDurationVN(0), /hết thời hạn/i);
});

test('[White-Box 15] Official Merit Certificate Serial & Registry Number Generator + Anti-Forgery Checksum', () => {
  // 1. Hồ sơ đạt Xuất sắc / Giải thưởng -> Sinh Số hiệu GIẤY KHEN (GK-VHB/YYYY/...)
  const merit = buildOfficialCertificateMeta({
    code: 'DT-CNTT-2026-001',
    academicYear: '2026-2027',
    gradeCode: 'xuat_sac',
    gradeLabel: 'Xuất sắc',
  });
  assert.equal(merit.isMeritAward, true);
  assert.equal(merit.honorHeading, 'GIẤY KHEN');
  assert.match(merit.certificateSerial, /^GK-VHB\/2026\/DTCNTT-001-[A-Z0-9]{2}$/);
  assert.equal(merit.registryBookNo, '001/2026/SĐK-KT&KHCN-CNTT');

  // 2. Hồ sơ nghiệm thu mức Đạt / Trung bình không có giải -> Sinh Số hiệu GIẤY CHỨNG NHẬN (GCN-VHB/YYYY/...)
  const cert = buildOfficialCertificateMeta({
    code: 'SV-KTQT-2025-018',
    academicYear: '2025-2026',
    gradeCode: 'trung_binh',
    gradeLabel: 'Đạt',
  });
  assert.equal(cert.isMeritAward, false);
  assert.equal(cert.honorHeading, 'GIẤY CHỨNG NHẬN');
  assert.match(cert.certificateSerial, /^GCN-VHB\/2025\/SVKTQT-018-[A-Z0-9]{2}$/);

  // 3. Giải mã ngược từ Số hiệu Giấy khen & phát hiện sửa giả mạo 2 ký tự Checksum
  const parsedOk = parseCertificateSerialLookup(merit.certificateSerial);
  assert.ok(parsedOk);
  assert.equal(parsedOk.candidateRecordCode, 'DT-CNTT-2026-001');
  assert.equal(parsedOk.checksumValid, true);

  const badChecksum = merit.checksum === 'AA' ? 'BB' : 'AA';
  const forgedSerial = merit.certificateSerial.replace(/-[A-Z0-9]{2}$/, `-${badChecksum}`);
  const parsedForged = parseCertificateSerialLookup(forgedSerial);
  assert.ok(parsedForged);
  assert.equal(parsedForged.checksumValid, false);
});

test('[White-Box 16] VHB IRIS Email Design System (13 Mẫu Thư, 4 Tone Màu Ngữ cảnh) & Cơ chế Thanh trượt Bật/Tắt True/False', () => {
  // 1. Đủ 13 mẫu email phủ kín 4 nhóm nghiệp vụ & 4 bảng màu ngữ cảnh chuẩn Royal Indigo
  assert.equal(EMAIL_TEMPLATE_CATALOG.length, 13);
  assert.deepEqual(Object.keys(EMAIL_TONE_PALETTES), ['indigo', 'emerald', 'amber', 'rose']);
  assert.equal(Object.keys(DEFAULT_EMAIL_TRIGGERS).length, 12);

  // 2. Render kiểm tra toàn bộ 13 mẫu không lỗi, có HTML inline table chuẩn, chứa nhận diện VHB IRIS & chân trang tùy biến
  const customSettings = {
    systemName: 'VHB IRIS',
    universityName: 'Trường Đại học Victoria Hòa Bình',
    departmentName: 'Phòng Quản lý Khoa học và Xuất bản',
    publicBaseUrl: 'https://vhbiris.io.vn',
    contactEmail: 'qlkh@vhb.edu.vn',
    emailSignatureTitle: 'Hội đồng Khoa học & Đào tạo – VHB IRIS',
    emailFooterNote: 'Thư điện tử chuẩn hóa từ Cổng VHB IRIS.',
  };

  for (const tpl of EMAIL_TEMPLATE_CATALOG) {
    const rendered = renderVhbIrisEmailTemplate(tpl.key, {}, customSettings);
    assert.ok(rendered.subject.includes('[VHB IRIS'), `Subject mẫu ${tpl.key} phải gắn nhãn [VHB IRIS`);
    assert.ok(rendered.html.includes('<!DOCTYPE html>'), `HTML mẫu ${tpl.key} phải là tài liệu chuẩn`);
    assert.ok(rendered.html.includes('Hội đồng Khoa học &amp; Đào tạo – VHB IRIS') || rendered.html.includes('Hội đồng Khoa học'));
    assert.ok(rendered.html.includes('Thư điện tử chuẩn hóa từ Cổng VHB IRIS.'));
    assert.ok(rendered.text.length > 20, `Plain-text fallback mẫu ${tpl.key} phải đầy đủ nội dung`);
    assert.ok(['indigo', 'emerald', 'amber', 'rose'].includes(rendered.tone));
  }

  // 3. Kiểm tra đổi biến thể (variant) đổi đúng tone màu ngữ cảnh (Ví dụ: Sơ duyệt Khoa Đạt -> emerald, Yêu cầu chỉnh sửa -> amber)
  const facApproved = renderVhbIrisEmailTemplate(
    'proposal_faculty_reviewed',
    { variant: 'approved' },
    customSettings
  );
  assert.equal(facApproved.tone, 'emerald');
  const facRevision = renderVhbIrisEmailTemplate(
    'proposal_faculty_reviewed',
    { variant: 'revision' },
    customSettings
  );
  assert.equal(facRevision.tone, 'amber');

  const overdueReminder = renderVhbIrisEmailTemplate(
    'deadline_reminder',
    { variant: 'overdue' },
    customSettings
  );
  assert.equal(overdueReminder.tone, 'rose');

  // 4. Logic Thanh trượt Bật/Tắt True/False giới hạn số lượng Email gửi ra
  assert.equal(isEmailTriggerEnabled('password_reset_otp', { emailMasterEnabled: true }), true);
  assert.equal(
    isEmailTriggerEnabled('account_provisioned', { emailMasterEnabled: true }),
    false,
    'Cấp tài khoản mới mặc định TẮT để tránh tốn quota khi cấp phát hàng loạt'
  );
  assert.equal(
    isEmailTriggerEnabled('password_reset_otp', {
      emailMasterEnabled: true,
      emailTriggers: { password_reset_otp: false },
    }),
    false
  );
  assert.equal(
    isEmailTriggerEnabled('deadline_reminder', {
      emailMasterEnabled: false,
      emailTriggers: { deadline_reminder: true },
    }),
    false,
    'Khi Công tắc Email tổng = false thì toàn bộ luồng tự động phải dừng gửi'
  );
  assert.equal(
    isEmailTriggerEnabled('smtp_test', { emailMasterEnabled: false }),
    true,
    'Thư kiểm thử kết nối SMTP của Admin luôn được phép chạy khi bấm thủ công'
  );
});
