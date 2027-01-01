process.env.NODE_ENV = 'test';

import http from 'node:http';
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { ensureInitialSeedData } from '../src/database/seed.js';
import { ensureDefaultAdminAccounts } from '../src/modules/system/adminBootstrap.service.js';
import { User } from '../src/modules/system/user.model.js';

const TEST_MONGO_URI = 'mongodb://127.0.0.1:27017/nckh_vhb_blackbox_test';

let server;
let baseUrl = '';
const cookiesByRole = {};

async function apiCall(
  apiPath,
  { method = 'GET', role = null, body = undefined, headers = {}, expectBinary = false } = {}
) {
  const reqHeaders = { ...headers };
  if (role && cookiesByRole[role]) {
    reqHeaders.Cookie = cookiesByRole[role];
  }
  if (body !== undefined) {
    reqHeaders['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${baseUrl}${apiPath}`, {
    method,
    headers: reqHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    redirect: 'manual',
  });

  const setCookie = res.headers.getSetCookie?.() || [];
  if (expectBinary) {
    const arrayBuffer = await res.arrayBuffer();
    return { status: res.status, headers: res.headers, buffer: Buffer.from(arrayBuffer), setCookie };
  }

  const json = await res.json().catch(() => null);
  return { status: res.status, headers: res.headers, json, setCookie };
}

before(async () => {
  await mongoose.connect(TEST_MONGO_URI, { serverSelectionTimeoutMS: 5000 });
  await mongoose.connection.db.dropDatabase();
  await ensureInitialSeedData();

  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  if (mongoose.connection.readyState === 1) {
    await mongoose.connection.db.dropDatabase();
    await mongoose.disconnect();
  }
});

// ==================== KIỂM THỬ HỘP ĐEN (BLACK-BOX API & USE CASE TESTING) ====================

test('[Black-Box 01] UC01–UC03: Xác thực 5 Vai trò, Chặn sai mật khẩu & Hồ sơ Discord Profile', async () => {
  // 1. Truy cập chưa đăng nhập -> 401 & Kiểm chứng Header tương thích HTTP IP mạng LAN (không ép HTTPS gây ERR_SSL_PROTOCOL_ERROR)
  const unauth = await apiCall('/api/auth/me');
  assert.equal(unauth.status, 401);
  const cspHeader = unauth.headers.get('content-security-policy') || '';
  assert.equal(
    cspHeader.includes('upgrade-insecure-requests'),
    false,
    'CSP không được gắn upgrade-insecure-requests khi chạy HTTP LAN'
  );
  assert.equal(unauth.headers.get('cross-origin-opener-policy'), null);
  assert.equal(unauth.headers.get('origin-agent-cluster'), null);
  assert.equal(unauth.headers.get('strict-transport-security'), null);

  // 2. Đăng nhập sai mật khẩu -> 401
  const badLogin = await apiCall('/api/auth/login', {
    method: 'POST',
    body: { username: 'admin', password: 'WrongPassword@999' },
  });
  assert.equal(badLogin.status, 401);

  // 3. Đăng nhập thành công đủ 5 tài khoản mẫu & lưu HttpOnly Cookie
  const accounts = [
    ['admin', 'admin', '123456'],
    ['staff', 'chuyenvien', 'Vhb@12345'],
    ['faculty_leader', 'truongkhoa', 'Vhb@12345'],
    ['lecturer', 'giangvien', 'Vhb@12345'],
    ['student', 'sinhvien', 'Vhb@12345'],
  ];

  for (const [roleKey, username, password] of accounts) {
    const res = await apiCall('/api/auth/login', {
      method: 'POST',
      body: { username, password },
    });
    assert.equal(res.status, 200, `Đăng nhập thất bại cho ${username}`);
    assert.equal(res.json?.data?.role, roleKey);
    const rawCookie = (res.setCookie || [])[0] || '';
    assert.match(rawCookie, /access_token=/);
    assert.match(rawCookie, /HttpOnly/i);
    cookiesByRole[roleKey] = rawCookie.split(';')[0];
  }

  // 4. Cập nhật Profile cá nhân (Discord Banner, Bio, Tài khoản nhận giải ngân) & đọc My-Workspace
  const patchProf = await apiCall('/api/auth/profile', {
    method: 'PATCH',
    role: 'lecturer',
    body: {
      positionTitle: 'Giảng viên chính Bộ môn KHMT',
      bio: 'Nghiên cứu Học máy và Xử lý ngôn ngữ tự nhiên.',
      bannerPreset: 'emerald_aurora',
      bankInfo: {
        bankName: 'Vietcombank',
        accountNumber: '0911000888999',
        accountHolder: 'NGUYEN VAN AN',
        branch: 'CN Hòa Bình',
      },
    },
  });
  assert.equal(patchProf.status, 200);
  assert.equal(patchProf.json?.data?.bannerPreset, 'emerald_aurora');
  assert.equal(patchProf.json?.data?.bankInfo?.bankName, 'Vietcombank');

  const wsRes = await apiCall('/api/auth/my-workspace', { role: 'lecturer' });
  assert.equal(wsRes.status, 200);
  assert.ok(wsRes.json?.data?.research);
  assert.ok(wsRes.json?.data?.finance);
});

test('[Black-Box 02] Ma trận Phân quyền RBAC 5 Vai trò – Chống leo thang đặc quyền dọc & ngang', async () => {
  // 1. Sinh viên bị chặn 403 hoàn toàn ở M01, M02 (bảng quản trị), M03 (danh sách), M04, M07, M08, M09, M11
  const forbiddenForStudent = [
    '/api/system/users',
    '/api/catalogs/units?page=1&limit=10',
    '/api/people?page=1&limit=10',
    '/api/projects?page=1&limit=10',
    '/api/teaching-materials?page=1&limit=10',
    '/api/ip-events/assets?page=1&limit=10',
    '/api/research-groups?page=1&limit=10',
    '/api/conversions/results?page=1&limit=10',
  ];
  for (const endpoint of forbiddenForStudent) {
    const res = await apiCall(endpoint, { role: 'student' });
    assert.equal(res.status, 403, `Sinh viên đáng lẽ phải bị chặn 403 tại ${endpoint}`);
  }

  // Sinh viên vào được đúng M05, M06, M10 và chỉ thấy đề tài của nhóm mình
  const stuProjRes = await apiCall('/api/student-projects?page=1&limit=20', { role: 'student' });
  assert.equal(stuProjRes.status, 200);
  assert.ok(stuProjRes.json.data.length >= 1);

  // 2. Giảng viên không được xem danh sách M03 toàn trường, không được chạy Dry-run M11, không được Thêm mới M04
  assert.equal((await apiCall('/api/people?page=1&limit=10', { role: 'lecturer' })).status, 403);
  assert.equal(
    (
      await apiCall('/api/conversions/dry-run', {
        method: 'POST',
        role: 'lecturer',
        body: { academicYear: '2026-2027' },
      })
    ).status,
    403
  );
  assert.equal(
    (
      await apiCall('/api/projects', {
        method: 'POST',
        role: 'lecturer',
        body: { code: 'DT-HACK-01', titleVi: 'Thử ghi trái phép' },
      })
    ).status,
    403
  );

  // 3. Lãnh đạo Khoa: Bị chặn bảng cấu hình M02, nhưng xem được danh sách M03/M04 khóa chặt trong Khoa CNTT của mình
  assert.equal(
    (await apiCall('/api/catalogs/items?page=1&limit=10', { role: 'faculty_leader' })).status,
    403
  );
  assert.equal(
    (await apiCall('/api/catalogs/units?all=true', { role: 'faculty_leader' })).status,
    200
  );

  const deanMe = await apiCall('/api/auth/me', { role: 'faculty_leader' });
  const deanUnitId = String(deanMe.json.data.unitId);
  const deanProjects = await apiCall('/api/projects?page=1&limit=50', { role: 'faculty_leader' });
  assert.equal(deanProjects.status, 200);
  for (const proj of deanProjects.json.data) {
    assert.equal(String(proj.unitId?._id || proj.unitId), deanUnitId);
  }

  // 4. Chuyên viên chạy được Dry-run M11 (200) nhưng không được Chốt khóa bảng giờ Finalize (403 - chỉ Admin)
  const staffDryRun = await apiCall('/api/conversions/dry-run', {
    method: 'POST',
    role: 'staff',
    body: { academicYear: '2026-2027' },
  });
  assert.equal(staffDryRun.status, 200);

  const staffFinalize = await apiCall('/api/conversions/finalize', {
    method: 'POST',
    role: 'staff',
    body: { academicYear: '2026-2027' },
  });
  assert.equal(staffFinalize.status, 403);
});

test('[Black-Box 03] UC04–UC07: Tạo mới, Trùng mã 409, Chống ghi đè đồng thời 409, Xóa mềm & Khôi phục', async () => {
  const lecturerMe = await apiCall('/api/auth/me', { role: 'lecturer' });
  const lecturerUser = lecturerMe.json.data;

  // 1. Chuyên viên tạo mới Đề tài M04 gắn Giảng viên làm Chủ nhiệm
  const createRes = await apiCall('/api/projects', {
    method: 'POST',
    role: 'staff',
    body: {
      code: 'DT-CNTT-2026-999',
      recordCategory: 'de_tai',
      titleVi: 'Nghiên cứu kiểm thử tự động hệ thống quản lý KHCN thông minh',
      level: 'Cấp Trường',
      status: 'dang_thuc_hien',
      field: 'Công nghệ thông tin & Trí tuệ nhân tạo',
      researchTypes: ['ung_dung'],
      academicYear: '2026-2027',
      unitId: lecturerUser.unitId,
      budget: 20_000_000,
      members: [
        {
          personId: lecturerUser.personId,
          fullName: lecturerUser.fullName,
          role: 'chu_nhiem',
        },
      ],
    },
  });
  assert.equal(createRes.status, 201);
  const createdProject = createRes.json.data;

  // 2. Tạo trùng mã đề tài -> 409 Conflict
  const dupRes = await apiCall('/api/projects', {
    method: 'POST',
    role: 'staff',
    body: {
      code: 'DT-CNTT-2026-999',
      recordCategory: 'de_tai',
      titleVi: 'Đề tài trùng mã',
      level: 'Cấp Trường',
      status: 'de_xuat',
      members: [{ fullName: 'TS. Nguyễn Văn An', role: 'chu_nhiem' }],
    },
  });
  assert.equal(dupRes.status, 409);

  // 3. Cập nhật hợp lệ lần 1 -> 200
  const fullUpdatePayload = {
    code: createdProject.code,
    recordCategory: createdProject.recordCategory,
    titleVi: 'Nghiên cứu kiểm thử hộp đen & hộp trắng hệ thống KHCN VHB (Bản cập nhật)',
    level: createdProject.level,
    status: createdProject.status,
    field: createdProject.field,
    researchTypes: createdProject.researchTypes,
    academicYear: createdProject.academicYear,
    unitId: String(createdProject.unitId?._id || createdProject.unitId || ''),
    budget: createdProject.budget,
    members: createdProject.members,
    expectedUpdatedAt: createdProject.updatedAt,
  };
  const firstUpdate = await apiCall(`/api/projects/${createdProject._id}`, {
    method: 'PATCH',
    role: 'staff',
    body: fullUpdatePayload,
  });
  assert.equal(firstUpdate.status, 200);

  // 4. Dùng lại expectedUpdatedAt cũ -> bắt buộc bị chặn 409 Conflict (UC06 Chống ghi đè đồng thời)
  const staleUpdate = await apiCall(`/api/projects/${createdProject._id}`, {
    method: 'PATCH',
    role: 'staff',
    body: {
      ...fullUpdatePayload,
      titleVi: 'Ghi đè bằng dữ liệu cũ',
      expectedUpdatedAt: createdProject.updatedAt,
    },
  });
  assert.equal(staleUpdate.status, 409);

  // 5. Xóa mềm (UC07) -> Chuyên viên không khôi phục được (403) -> Admin khôi phục thành công (200)
  const delRes = await apiCall(`/api/projects/${createdProject._id}`, {
    method: 'DELETE',
    role: 'staff',
  });
  assert.equal(delRes.status, 200);

  const staffRestore = await apiCall(`/api/projects/${createdProject._id}/restore`, {
    method: 'POST',
    role: 'staff',
  });
  assert.equal(staffRestore.status, 403);

  const adminRestore = await apiCall(`/api/projects/${createdProject._id}/restore`, {
    method: 'POST',
    role: 'admin',
  });
  assert.equal(adminRestore.status, 200);
});

test('[Black-Box 04] Quy trình Duyệt chi phí & Giải ngân Xác nhận 2 Phía + Đính kèm Cloud Minh chứng UC08', async () => {
  // Lấy đề tài vừa khôi phục DT-CNTT-2026-999 (Kinh phí 20.000.000 VNĐ)
  const listRes = await apiCall('/api/projects?keyword=DT-CNTT-2026-999', { role: 'lecturer' });
  assert.equal(listRes.status, 200);
  assert.equal(listRes.json.data.length, 1);
  const project = listRes.json.data[0];
  assert.equal(project.budget, 20_000_000); // Chủ nhiệm xem được đúng kinh phí đề tài mình

  // 1. Giảng viên Chủ nhiệm đề xuất vượt trần 25.000.000 > 20.000.000 -> bị chặn 400
  const overBudget = await apiCall('/api/disbursements', {
    method: 'POST',
    role: 'lecturer',
    body: {
      refModule: 'M04',
      projectId: project._id,
      installmentLabel: 'Đợt vượt trần',
      amount: 25_000_000,
    },
  });
  assert.equal(overBudget.status, 400);

  // 2. Giảng viên gửi đơn đề nghị Đợt 1 (25% = 5.000.000 VNĐ) -> 201 ('cho_duyet')
  const proposeRes = await apiCall('/api/disbursements', {
    method: 'POST',
    role: 'lecturer',
    body: {
      refModule: 'M04',
      projectId: project._id,
      installmentLabel: 'Đợt 1 – Tạm ứng mở đề tài (25%)',
      amount: 5_000_000,
      proposalNote: 'Đề nghị tạm ứng kinh phí triển khai khảo sát.',
    },
  });
  assert.equal(proposeRes.status, 201);
  const disbId = proposeRes.json.data._id;
  assert.equal(proposeRes.json.data.status, 'cho_duyet');

  // 3. Chuyên viên Duyệt đơn ('da_duyet') -> Giải ngân chuyển khoản ('cho_xac_nhan')
  const approveRes = await apiCall(`/api/disbursements/${disbId}/approve`, {
    method: 'PATCH',
    role: 'staff',
  });
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.json.data.status, 'da_duyet');

  const payRes = await apiCall(`/api/disbursements/${disbId}/disburse`, {
    method: 'PATCH',
    role: 'staff',
    body: {
      paymentMethod: 'chuyen_khoan',
      voucherNo: 'UNC-VHB-2026-888',
    },
  });
  assert.equal(payRes.status, 200);
  assert.equal(payRes.json.data.status, 'cho_xac_nhan');

  // 4. Giảng viên xác nhận sai số tiền (4.000.000 != 5.000.000) -> bị chặn 400/422; xác nhận đúng 5.000.000 -> hoàn tất 2 phía ('da_chi_tra')
  const wrongConfirm = await apiCall(`/api/disbursements/${disbId}/confirm-receipt`, {
    method: 'PATCH',
    role: 'lecturer',
    body: { confirmedAmount: 4_000_000 },
  });
  assert.ok([400, 422].includes(wrongConfirm.status));

  const okConfirm = await apiCall(`/api/disbursements/${disbId}/confirm-receipt`, {
    method: 'PATCH',
    role: 'lecturer',
    body: {
      confirmedAmount: 5_000_000,
      recipientNote: 'Đã nhận đủ 5.000.000 VNĐ qua Vietcombank.',
    },
  });
  assert.equal(okConfirm.status, 200);
  assert.equal(okConfirm.json.data.status, 'da_chi_tra');

  // Kiểm tra đồng bộ ngược lên hồ sơ Đề tài M04
  const syncedProj = await apiCall(`/api/projects/${project._id}`, { role: 'lecturer' });
  assert.equal(syncedProj.json.data.disbursedAmount, 5_000_000);
  assert.equal(syncedProj.json.data.confirmedDisbursedAmount, 5_000_000);
  assert.equal(syncedProj.json.data.paymentStatus, 'dang_giai_ngan');

  // 5. Giảng viên Chủ nhiệm gắn liên kết Google Drive báo cáo tiến độ (UC08) trực tiếp lên đề tài của mình -> 201
  const badCloudLink = await apiCall('/api/attachments/links', {
    method: 'POST',
    role: 'lecturer',
    body: {
      refModule: 'M04',
      refId: project._id,
      links: [{ url: 'ftp://invalid-protocol.local/file.pdf', evidenceType: 'thuyet_minh' }],
    },
  });
  assert.equal(badCloudLink.status, 422);

  const goodCloudLink = await apiCall('/api/attachments/links', {
    method: 'POST',
    role: 'lecturer',
    body: {
      refModule: 'M04',
      refId: project._id,
      links: [
        {
          url: 'https://drive.google.com/file/d/1VhbProgressReport2026/view?usp=sharing',
          title: 'Báo cáo tiến độ giữa kỳ (Google Drive)',
          evidenceType: 'thuyet_minh',
        },
      ],
    },
  });
  assert.equal(goodCloudLink.status, 201);
});

test('[Black-Box 05] UC10, UC14 & Dashboard Scoped Cache: Xuất Excel, Báo cáo NĐ 30/2020 & Tách biệt số liệu 5 Vai trò', async () => {
  // 1. Dashboard Summary & Analytics tách biệt hoàn toàn giữa Admin (toàn trường) và Sinh viên (chỉ hồ sơ SV)
  const adminDash = await apiCall('/api/dashboard/summary', { role: 'admin' });
  const studentDash = await apiCall('/api/dashboard/summary', { role: 'student' });
  assert.equal(adminDash.status, 200);
  assert.equal(studentDash.status, 200);
  assert.ok(adminDash.json.data.counts.projects > 0);
  assert.equal(studentDash.json.data.counts.projects, 0);
  assert.equal(studentDash.json.data.counts.teachingMaterials, 0);

  const adminAnalytics = await apiCall('/api/dashboard/analytics', { role: 'admin' });
  const studentAnalytics = await apiCall('/api/dashboard/analytics', { role: 'student' });
  assert.equal(adminAnalytics.status, 200);
  assert.equal(studentAnalytics.status, 200);
  const adminProjComp = adminAnalytics.json.data.portfolioComposition.find((x) => x.key === 'projects')?.value || 0;
  const stuProjComp = studentAnalytics.json.data.portfolioComposition.find((x) => x.key === 'projects')?.value || 0;
  assert.ok(adminProjComp > 0);
  assert.equal(stuProjComp, 0);

  // 2. Xuất Excel Đề tài (M04) & Sổ Giải ngân trả về đúng định dạng nhị phân .xlsx
  const excelProj = await apiCall('/api/projects/excel/export', {
    role: 'staff',
    expectBinary: true,
  });
  assert.equal(excelProj.status, 200);
  assert.match(excelProj.headers.get('content-type') || '', /spreadsheetml/);
  assert.ok(excelProj.buffer.length > 2000);

  const excelDisb = await apiCall('/api/disbursements/excel/export?refModule=M04', {
    role: 'staff',
    expectBinary: true,
  });
  assert.equal(excelDisb.status, 200);
  assert.match(excelDisb.headers.get('content-type') || '', /spreadsheetml/);
  assert.ok(excelDisb.buffer.length > 2000);

  // 3. Báo cáo Hành chính NĐ 30/2020: Trưởng khoa xuất được đúng phạm vi Khoa, Giảng viên bị chặn 403
  const deanReport = await apiCall('/api/official-report?scope=executive&academicYear=2026-2027', {
    role: 'faculty_leader',
  });
  assert.equal(deanReport.status, 200);
  assert.ok(deanReport.json.data.meta.unit?.code);

  const lecturerReport = await apiCall('/api/official-report?scope=executive', {
    role: 'lecturer',
  });
  assert.equal(lecturerReport.status, 403);
});

test('[Black-Box 06] Bao phủ toàn diện 11 Phân hệ (M01, M02, M03, M05, M06, M07, M08, M09, M10, M11)', async () => {
  // 1. M01: Chặn Admin tự khóa hoặc tự xóa tài khoản đang đăng nhập của chính mình; kiểm tra Audit Logs & Storage Overview
  const adminMe = await apiCall('/api/auth/me', { role: 'admin' });
  const adminId = adminMe.json.data._id;

  const selfLock = await apiCall(`/api/system/users/${adminId}`, {
    method: 'PATCH',
    role: 'admin',
    body: { isActive: false },
  });
  assert.equal(selfLock.status, 400);

  const selfDel = await apiCall(`/api/system/users/${adminId}`, {
    method: 'DELETE',
    role: 'admin',
  });
  assert.equal(selfDel.status, 400);

  assert.equal((await apiCall('/api/system/audit-logs?page=1&limit=10', { role: 'admin' })).status, 200);
  assert.equal((await apiCall('/api/system/storage-overview', { role: 'admin' })).status, 200);

  // 2. M02: Toàn vẹn tham chiếu (UC07) – Xóa Đơn vị đang được đề tài/nhân sự tham chiếu -> tự chuyển sang Ngừng sử dụng (deactivatedInstead) thay vì xóa mất liên kết
  const unitsList = await apiCall('/api/catalogs/units?all=true', { role: 'admin' });
  const cnttUnit = unitsList.json.data.find((u) => u.code === 'CNTT');
  assert.ok(cnttUnit);

  const safeDelUnit = await apiCall(`/api/catalogs/units/${cnttUnit._id}`, {
    method: 'DELETE',
    role: 'admin',
  });
  assert.equal(safeDelUnit.status, 200);
  assert.equal(safeDelUnit.json.data.deactivatedInstead, true);

  // Bật hoạt động trở lại cho đơn vị CNTT
  await apiCall(`/api/catalogs/units/${cnttUnit._id}`, {
    method: 'PATCH',
    role: 'admin',
    body: { isActive: true },
  });

  // 3. M03: Giảng viên xem được Hồ sơ Lý lịch Khoa học (Dossier) của chính mình để in PDF/Word
  const lecturerMe = await apiCall('/api/auth/me', { role: 'lecturer' });
  if (lecturerMe.json.data.personId) {
    const dossierRes = await apiCall(`/api/people/${lecturerMe.json.data.personId}/dossier`, {
      role: 'lecturer',
    });
    assert.equal(dossierRes.status, 200);
    assert.ok(dossierRes.json.data.person);
  }

  // 4. M05: Sinh viên đính kèm được link Cloud báo cáo lên đề tài NCKH Sinh viên của nhóm mình (201) và bị chặn (403) trên đề tài nhóm khác cùng Khoa
  const stuProjects = await apiCall('/api/student-projects?viewScope=mine&page=1&limit=10', { role: 'student' });
  const ownStuProject = stuProjects.json.data[0];
  assert.ok(ownStuProject);

  const stuAttachOk = await apiCall('/api/attachments/links', {
    method: 'POST',
    role: 'student',
    body: {
      refModule: 'M05',
      refId: ownStuProject._id,
      links: [
        {
          url: 'https://drive.google.com/file/d/1StudentReportVHB/view?usp=sharing',
          title: 'Báo cáo tổng kết NCKH Sinh viên',
          evidenceType: 'bai_bao',
        },
      ],
    },
  });
  assert.equal(stuAttachOk.status, 201);

  // 5. M06: Công bố khoa học – Chặn trùng mã DOI (409 Conflict)
  const pub1 = await apiCall('/api/publications', {
    method: 'POST',
    role: 'staff',
    body: {
      publicationType: 'journal',
      code: 'TC-CNTT-2026-801',
      title: 'Deep Learning for Smart University Governance',
      publishYear: 2026,
      unitId: cnttUnit._id,
      doi: '10.1016/j.vhb.2026.801',
      journalName: 'Journal of Smart Education',
      issn: '1234-5678',
      journalClassifications: ['scopus_q1'],
      authors: [{ fullName: 'TS. Nguyễn Văn An', roles: ['tac_gia_chinh'] }],
    },
  });
  assert.equal(pub1.status, 201);

  const pubDupDoi = await apiCall('/api/publications', {
    method: 'POST',
    role: 'staff',
    body: {
      publicationType: 'journal',
      code: 'TC-CNTT-2026-802',
      title: 'Another Paper With Duplicate DOI',
      publishYear: 2026,
      unitId: cnttUnit._id,
      doi: '10.1016/j.vhb.2026.801',
      journalName: 'Journal of Smart Education',
      authors: [{ fullName: 'TS. Nguyễn Văn An', roles: ['tac_gia_chinh'] }],
    },
  });
  assert.equal(pubDupDoi.status, 409);

  // 6. M07: Tài liệu giảng dạy – Tự động chuẩn hóa xếp loại Hội đồng theo thang riêng Giáo trình (86 điểm -> 'dat_chinh_sua')
  const matRes = await apiCall('/api/teaching-materials', {
    method: 'POST',
    role: 'staff',
    body: {
      materialType: 'giao_trinh',
      code: 'GT-CNTT-2026-801',
      title: 'Giáo trình Kiểm thử Phần mềm Hiện đại',
      unitId: cnttUnit._id,
      publishYear: 2026,
      status: 'da_nghiem_thu',
      members: [{ fullName: 'TS. Nguyễn Văn An', role: 'chu_bien' }],
      councilEvaluation: {
        decisionNumber: '199/QĐ-VHB',
        averageScore: 86,
      },
    },
  });
  assert.equal(matRes.status, 201);
  assert.equal(matRes.json.data.councilEvaluation.gradeCode, 'dat_chinh_sua');

  // 7. M08, M09, M10: Gợi ý mã tự động & Truy vấn danh sách phân trang
  assert.equal((await apiCall('/api/ip-events/assets/suggest-code?unitCode=CNTT', { role: 'staff' })).status, 200);
  assert.equal((await apiCall('/api/research-groups/suggest-code?unitCode=CNTT', { role: 'staff' })).status, 200);
  assert.equal((await apiCall('/api/documents/suggest-code?issuingLevel=truong', { role: 'staff' })).status, 200);
  assert.equal((await apiCall('/api/documents?page=1&limit=10', { role: 'student' })).status, 200);

  // 8. M11: Sửa quy tắc quy đổi đã khóa lịch sử (isLockedBySnapshot: true) -> Tự động sinh phiên bản mới v+1 (UC12) & Xuất sổ Excel 3 Sheet
  const rulesRes = await apiCall('/api/conversions/rules?page=1&limit=50', { role: 'admin' });
  assert.equal(rulesRes.status, 200);
  const lockedRule = rulesRes.json.data.find((r) => r.isLockedBySnapshot);
  assert.ok(lockedRule, 'Phải có quy tắc đã khóa bởi bảng chốt mẫu');

  const upgradeRes = await apiCall(`/api/conversions/rules/${lockedRule._id}`, {
    method: 'PATCH',
    role: 'admin',
    body: {
      ruleGroupCode: lockedRule.ruleGroupCode,
      name: `${lockedRule.name} (Điều chỉnh định mức)`,
      academicYear: lockedRule.academicYear,
      productCategory: lockedRule.productCategory,
      subTypeMatch: lockedRule.subTypeMatch,
      standardPoints: lockedRule.standardPoints,
      standardHours: lockedRule.standardHours + 20,
      distributionMode: lockedRule.distributionMode,
      leadBonusPercent: lockedRule.leadBonusPercent,
      isActive: true,
      expectedUpdatedAt: lockedRule.updatedAt,
    },
  });
  assert.equal(upgradeRes.status, 200);
  assert.equal(upgradeRes.json.data.version, lockedRule.version + 1);
  assert.equal(upgradeRes.json.data.isLatest, true);

  const convExcel = await apiCall('/api/conversions/excel/export?academicYear=2026-2027', {
    role: 'faculty_leader',
    expectBinary: true,
  });
  assert.equal(convExcel.status, 200);
  assert.match(convExcel.headers.get('content-type') || '', /spreadsheetml/);
  assert.ok(convExcel.buffer.length > 3000);
});

test('[Black-Box 07] Cô lập tuyệt đối theo Khoa & Bộ lọc Giảng viên / Sinh viên thực tế cho Trưởng khoa, Giảng viên, Sinh viên', async () => {
  const deanMe = await apiCall('/api/auth/me', { role: 'faculty_leader' });
  const deanUnitId = String(deanMe.json.data.unitId);

  // 1. Trưởng khoa CNTT xem Đề tài (M04):
  // - actorGroup=all: Gộp cả Đề tài Giảng viên (M04) và Đề tài Sinh viên (M05) thuộc đúng Khoa CNTT, tuyệt đối không lọt đề tài Khoa KTQT
  const deanAllProjects = await apiCall('/api/projects?actorGroup=all&page=1&limit=50', {
    role: 'faculty_leader',
  });
  assert.equal(deanAllProjects.status, 200);
  assert.ok(deanAllProjects.json.data.some((p) => p.actorGroup === 'lecturer'));
  assert.ok(deanAllProjects.json.data.some((p) => p.actorGroup === 'student'));
  for (const p of deanAllProjects.json.data) {
    assert.equal(String(p.unitId?._id || p.unitId), deanUnitId, `Lọt đề tài khác Khoa: ${p.code}`);
    assert.equal(p.code.includes('KTQT'), false);
  }

  // - actorGroup=lecturer vs actorGroup=student tách bạch 100%
  const deanLecOnly = await apiCall('/api/projects?actorGroup=lecturer&page=1&limit=50', {
    role: 'faculty_leader',
  });
  assert.equal(deanLecOnly.status, 200);
  assert.ok(deanLecOnly.json.data.length > 0);
  assert.ok(deanLecOnly.json.data.every((p) => p.actorGroup === 'lecturer'));

  const deanStuOnly = await apiCall('/api/projects?actorGroup=student&page=1&limit=50', {
    role: 'faculty_leader',
  });
  assert.equal(deanStuOnly.status, 200);
  assert.ok(deanStuOnly.json.data.length > 0);
  assert.ok(deanStuOnly.json.data.every((p) => p.actorGroup === 'student'));

  // 2. Trưởng khoa CNTT lọc Bài báo / Công bố NCKH (M06) theo Giảng viên vs Sinh viên trong Khoa
  const deanPubsAll = await apiCall('/api/publications?page=1&limit=50', {
    role: 'faculty_leader',
  });
  assert.equal(deanPubsAll.status, 200);
  assert.ok(
    deanPubsAll.json.data.every((pub) => String(pub.unitId?._id || pub.unitId) === deanUnitId),
    'Trưởng khoa không được thấy bài công bố của Khoa khác'
  );

  const deanPubsLec = await apiCall('/api/publications?contributorGroup=lecturer&page=1&limit=50', {
    role: 'faculty_leader',
  });
  const deanPubsStu = await apiCall('/api/publications?contributorGroup=student&page=1&limit=50', {
    role: 'faculty_leader',
  });
  assert.equal(deanPubsLec.status, 200);
  assert.equal(deanPubsStu.status, 200);
  assert.ok(deanPubsLec.json.data.some((p) => p.code === 'TC-CNTT-2026-001'));
  assert.equal(
    deanPubsLec.json.data.some((p) => p.code === 'KY-CNTT-2026-002'),
    false,
    'Bộ lọc Bài NCKH Giảng viên không được lẫn bài do Sinh viên chủ trì'
  );
  assert.ok(deanPubsStu.json.data.some((p) => p.code === 'KY-CNTT-2026-002'));

  // 3. Trưởng khoa xem Nhân sự Khoa (M03): Chỉ thấy Giảng viên & Sinh viên của Khoa CNTT, tuyệt đối không thấy Chuyên gia ngoài hoặc Khoa KTQT
  const deanPeople = await apiCall('/api/people?page=1&limit=50', { role: 'faculty_leader' });
  assert.equal(deanPeople.status, 200);
  assert.ok(deanPeople.json.data.length >= 2);
  for (const person of deanPeople.json.data) {
    assert.equal(String(person.unitId?._id || person.unitId), deanUnitId);
    assert.ok(['lecturer', 'student'].includes(person.personType));
  }

  // 4. Quy đổi Điểm/Giờ NCKH (M11): Tách lọc personGroup=lecturer vs student, Sinh viên miễn áp định mức GV ('student_exempt') và không lẫn Chuyên gia ngoài trường
  const convSummaryAll = await apiCall(
    '/api/conversions/lecturer-summary?academicYear=2026-2027&page=1&limit=50',
    { role: 'admin' }
  );
  assert.equal(convSummaryAll.status, 200);
  assert.equal(
    convSummaryAll.json.data.some((row) => row.personCode === 'CG-2026-001'),
    false,
    'Bảng quy đổi giờ nội bộ không được chứa Chuyên gia ngoài trường'
  );
  const stuConvRow = convSummaryAll.json.data.find((row) => row.personType === 'student');
  assert.ok(stuConvRow, 'Phải ghi nhận giờ/điểm tham gia NCKH của Sinh viên');
  assert.equal(stuConvRow.quotaStatus, 'student_exempt');
  assert.equal(stuConvRow.quotaHours, 0);

  const deanConvLec = await apiCall(
    '/api/conversions/lecturer-summary?academicYear=2026-2027&personGroup=lecturer',
    { role: 'faculty_leader' }
  );
  assert.equal(deanConvLec.status, 200);
  assert.ok(deanConvLec.json.data.every((r) => r.personType === 'lecturer'));

  // 5. Giảng viên & Sinh viên: Chỉ thấy đề tài thuộc Khoa CNTT của mình (tuyệt đối không thấy Khoa KTQT), ẩn kinh phí đề tài người khác cùng Khoa
  const staffProjects = await apiCall('/api/projects?page=1&limit=50', { role: 'staff' });
  const ktqtProject = staffProjects.json.data.find((p) => p.code.includes('KTQT'));
  assert.ok(ktqtProject, 'Dữ liệu mẫu phải có đề tài Khoa KTQT để kiểm chứng cô lập Khoa');

  // Chuyên viên tạo 1 đề tài đồng nghiệp khác cùng Khoa CNTT để kiểm tra Giảng viên xem được nhưng bị ẩn Kinh phí
  const colleagueProjRes = await apiCall('/api/projects', {
    method: 'POST',
    role: 'staff',
    body: {
      code: 'DT-CNTT-2026-888',
      recordCategory: 'de_tai',
      titleVi: 'Nghiên cứu mạng cảm biến IoT thông minh của đồng nghiệp cùng Khoa CNTT',
      level: 'Cấp Trường',
      status: 'dang_thuc_hien',
      academicYear: '2026-2027',
      unitId: deanUnitId,
      budget: 42_000_000,
      members: [{ fullName: 'ThS. Phạm Quốc Bảo', role: 'chu_nhiem' }],
    },
  });
  assert.equal(colleagueProjRes.status, 201);

  const lecFacultyProjects = await apiCall('/api/projects?page=1&limit=50', { role: 'lecturer' });
  assert.equal(lecFacultyProjects.status, 200);
  assert.ok(
    lecFacultyProjects.json.data.every((p) => String(p.unitId?._id || p.unitId) === deanUnitId),
    'Giảng viên CNTT tuyệt đối không được thấy đề tài của Khoa KTQT'
  );
  const seenColleague = lecFacultyProjects.json.data.find((p) => p.code === 'DT-CNTT-2026-888');
  assert.ok(seenColleague, 'Giảng viên phải thấy đề tài học thuật của đồng nghiệp cùng Khoa');
  assert.equal(seenColleague.budget, null, 'Phải ẩn kinh phí của đề tài đồng nghiệp không tham gia');

  const lecMineProjects = await apiCall('/api/projects?viewScope=mine&page=1&limit=50', {
    role: 'lecturer',
  });
  assert.equal(lecMineProjects.status, 200);
  assert.equal(
    lecMineProjects.json.data.some((p) => p.code === 'DT-CNTT-2026-888'),
    false,
    'Bộ lọc viewScope=mine chỉ trả về đề tài chính Giảng viên tham gia'
  );

  const stuFacultyProjects = await apiCall('/api/student-projects?page=1&limit=50', {
    role: 'student',
  });
  assert.equal(stuFacultyProjects.status, 200);
  assert.ok(
    stuFacultyProjects.json.data.every((sp) => String(sp.unitId?._id || sp.unitId) === deanUnitId),
    'Sinh viên CNTT tuyệt đối không được thấy đề tài SV của Khoa KTQT'
  );

  // Chặn truy cập trực tiếp chi tiết & tệp minh chứng của đề tài Khoa KTQT từ tài khoản Trưởng khoa / Giảng viên CNTT
  const crossFacultyDetail = await apiCall(`/api/projects/${ktqtProject._id}`, {
    role: 'faculty_leader',
  });
  assert.equal(crossFacultyDetail.status, 404);

  const crossFacultyAttachments = await apiCall(
    `/api/attachments?refModule=M04&refId=${ktqtProject._id}`,
    { role: 'faculty_leader' }
  );
  assert.equal(crossFacultyAttachments.status, 403);
});

test('[Black-Box 08] Quy trình Đăng ký Đề xuất 3 cấp (GV/SV -> Trưởng khoa -> Phòng QLKH), Phiếu chấm HĐ, Tự khóa Quyết toán & Dashboard 5 năm + SMTP', async () => {
  // 1. Giảng viên gửi đề xuất trực tuyến đề tài M04 (Cấp 1 -> stage = faculty_review)
  const lecProposeRes = await apiCall('/api/projects/propose', {
    method: 'POST',
    role: 'lecturer',
    body: {
      titleVi: 'Nghiên cứu hệ thống trợ lý học thuật AI phục vụ sinh viên ĐH Victoria Hòa Bình',
      recordCategory: 'de_tai',
      level: 'Cấp Trường',
      field: 'Công nghệ thông tin & Trí tuệ nhân tạo',
      academicYear: '2026-2027',
      proposedBudget: 28_000_000,
      summary: 'Xây dựng mô hình RAG tiếng Việt tra cứu quy chế đào tạo và học liệu số, xuất bản 01 bài báo.',
    },
  });
  assert.equal(lecProposeRes.status, 201);
  const proposedProj = lecProposeRes.json.data;
  assert.equal(proposedProj.status, 'de_xuat');
  assert.equal(proposedProj.proposalWorkflow.stage, 'faculty_review');

  // 2. Trưởng khoa CNTT sơ duyệt đề xuất (Cấp 2 -> stage = office_review)
  const deanReviewRes = await apiCall(`/api/projects/${proposedProj._id}/faculty-review`, {
    method: 'PATCH',
    role: 'faculty_leader',
    body: {
      decision: 'approved',
      comment: 'Khoa CNTT nhất trí thông qua đề cương, đề nghị Trường phê duyệt kinh phí.',
    },
  });
  assert.equal(deanReviewRes.status, 200);
  assert.equal(deanReviewRes.json.data.proposalWorkflow.stage, 'office_review');
  assert.equal(deanReviewRes.json.data.status, 'thuyet_minh');

  // 3. Phòng QLKH&XB phê duyệt chính thức & cấp kinh phí (Cấp 3 -> stage = approved, status = dang_thuc_hien)
  const officeApproveRes = await apiCall(`/api/projects/${proposedProj._id}/office-approve`, {
    method: 'PATCH',
    role: 'staff',
    body: {
      decision: 'approved',
      approvedBudget: 25_000_000,
      officialDecisionNo: '299/QĐ-VHB',
      comment: 'Phê duyệt giao nhiệm vụ KHCN cấp Trường năm học 2026–2027.',
    },
  });
  assert.equal(officeApproveRes.status, 200);
  assert.equal(officeApproveRes.json.data.proposalWorkflow.stage, 'approved');
  assert.equal(officeApproveRes.json.data.status, 'dang_thuc_hien');
  assert.equal(officeApproveRes.json.data.budget, 25_000_000);

  // 4. Sinh viên gửi đề xuất trực tuyến đề tài NCKH SV (M05)
  const stuProposeRes = await apiCall('/api/student-projects/propose', {
    method: 'POST',
    role: 'student',
    body: {
      titleVi: 'Ứng dụng nhận diện dược liệu Hòa Bình trên thiết bị di động cho sinh viên',
      projectType: 'de_tai_nckh',
      field: 'Công nghệ thông tin',
      academicYear: '2026-2027',
      proposedBudget: 0,
      summary: 'Thu thập bộ ảnh lá dược liệu và huấn luyện mô hình MobileNet nhẹ cho ứng dụng di động.',
      supervisors: [{ fullName: 'TS. Nguyễn Văn An', role: 'gvhd_1' }],
    },
  });
  assert.equal(stuProposeRes.status, 201);
  const proposedStu = stuProposeRes.json.data;
  assert.equal(proposedStu.proposalWorkflow.stage, 'faculty_review');

  // Duyệt thẳng đề tài SV không cấp kinh phí (budget = 0) & chấm điểm từng thành viên Hội đồng để kiểm tra Tự khóa Quyết toán (A3)
  await apiCall(`/api/student-projects/${proposedStu._id}/faculty-review`, {
    method: 'PATCH',
    role: 'faculty_leader',
    body: { decision: 'approved', comment: 'Đồng ý trình Trường.' },
  });
  const approvedStu = await apiCall(`/api/student-projects/${proposedStu._id}/office-approve`, {
    method: 'PATCH',
    role: 'staff',
    body: { decision: 'approved', approvedBudget: 0, officialDecisionNo: '301/QĐ-VHB' },
  });
  assert.equal(approvedStu.status, 200);

  const approvedStuData = approvedStu.json.data;
  const councilAcceptStu = await apiCall(`/api/student-projects/${proposedStu._id}`, {
    method: 'PATCH',
    role: 'staff',
    body: {
      code: approvedStuData.code,
      titleVi: approvedStuData.titleVi,
      academicYear: approvedStuData.academicYear,
      unitId: String(approvedStuData.unitId?._id || approvedStuData.unitId),
      projectType: approvedStuData.projectType,
      status: 'da_nghiem_thu',
      budget: 0,
      members: approvedStuData.members,
      supervisors: approvedStuData.supervisors,
      councilEvaluation: {
        decisionNumber: '355/QĐ-VHB',
        members: [
          { fullName: 'PGS.TS. Chủ tịch HĐ', role: 'chu_tich', score: 93, comment: 'Xuất sắc' },
          { fullName: 'TS. Phản biện 1', role: 'phan_bien_1', score: 89, comment: 'Tốt' },
          { fullName: 'ThS. Thư ký HĐ', role: 'thu_ky', score: 91, comment: 'Đầy đủ hồ sơ' },
        ],
      },
      expectedUpdatedAt: approvedStuData.updatedAt,
    },
  });
  assert.equal(councilAcceptStu.status, 200);
  assert.equal(councilAcceptStu.json.data.councilEvaluation.averageScore, 91);
  assert.equal(councilAcceptStu.json.data.councilEvaluation.gradeCode, 'xuat_sac');
  assert.equal(councilAcceptStu.json.data.isSettlementLocked, true);

  // Hồ sơ đã tự động khóa quyết toán -> Chuyên viên (staff) cố sửa kinh phí hoặc thành viên phải bị chặn 403
  const acceptedStuData = councilAcceptStu.json.data;
  const blockedEditByStaff = await apiCall(`/api/student-projects/${proposedStu._id}`, {
    method: 'PATCH',
    role: 'staff',
    body: {
      code: acceptedStuData.code,
      titleVi: acceptedStuData.titleVi,
      academicYear: acceptedStuData.academicYear,
      unitId: String(acceptedStuData.unitId?._id || acceptedStuData.unitId),
      projectType: acceptedStuData.projectType,
      status: 'da_nghiem_thu',
      budget: 9_000_000,
      members: acceptedStuData.members,
      supervisors: acceptedStuData.supervisors,
      councilEvaluation: acceptedStuData.councilEvaluation,
      expectedUpdatedAt: acceptedStuData.updatedAt,
    },
  });
  assert.equal(blockedEditByStaff.status, 403);

  // Admin mở khóa tạm thời -> isUnlockedByAdmin = true & isSettlementLocked = false
  const adminUnlock = await apiCall(`/api/student-projects/${proposedStu._id}/toggle-lock`, {
    method: 'POST',
    role: 'admin',
  });
  assert.equal(adminUnlock.status, 200);
  assert.equal(adminUnlock.json.data.isUnlockedByAdmin, true);
  assert.equal(adminUnlock.json.data.isSettlementLocked, false);

  // 5. Dashboard 5 năm theo Năm học + Cảnh báo sớm Giảng viên thiếu định mức + Gửi Email nhắc hạn (A4)
  const analytics2025 = await apiCall('/api/dashboard/analytics?academicYear=2025-2026&refresh=1', {
    role: 'admin',
  });
  assert.equal(analytics2025.status, 200);
  assert.equal(analytics2025.json.data.academicYear, '2025-2026');
  assert.ok(Array.isArray(analytics2025.json.data.facultyFiveYearGrowth));
  assert.ok(Array.isArray(analytics2025.json.data.lecturerQuotaWarnings));

  const deadlineEmailRes = await apiCall('/api/notifications/send-deadline-reminders', {
    method: 'POST',
    role: 'staff',
  });
  assert.equal(deadlineEmailRes.status, 200);
  assert.ok(['smtp', 'simulated_outbox'].includes(deadlineEmailRes.json.data.mode));

  const disburseEmailRes = await apiCall('/api/notifications/send-disbursement-reminders', {
    method: 'POST',
    role: 'staff',
  });
  assert.equal(disburseEmailRes.status, 200);
  assert.ok(['smtp', 'simulated_outbox'].includes(disburseEmailRes.json.data.mode));
});

test('[Black-Box 09] Chức năng Hoàn tác (Ctrl + Z) – Khôi phục Xóa mềm, Hoàn tác Cập nhật nội dung & Thu hồi Tạo mới', async () => {
  const unitsRes = await apiCall('/api/catalogs/units?all=true', { role: 'staff' });
  const cnttUnit = unitsRes.json.data.find((u) => u.code === 'CNTT');

  // 1. Tạo mới 1 đề tài
  const createRes = await apiCall('/api/projects', {
    method: 'POST',
    role: 'staff',
    body: {
      code: 'DT-CNTT-2026-777',
      recordCategory: 'de_tai',
      titleVi: 'Tiêu đề gốc trước khi chỉnh sửa của đề tài kiểm thử Ctrl Z',
      level: 'Cấp Trường',
      status: 'dang_thuc_hien',
      academicYear: '2026-2027',
      unitId: String(cnttUnit._id),
      budget: 20_000_000,
      members: [{ fullName: 'TS. Nguyễn Văn An', role: 'chu_nhiem' }],
    },
  });
  assert.equal(createRes.status, 201);
  const created = createRes.json.data;

  // 2. Sửa tiêu đề & kinh phí đề tài -> bấm Ctrl+Z (operation: 'update') phải khôi phục đúng tiêu đề & kinh phí gốc
  const updateRes = await apiCall(`/api/projects/${created._id}`, {
    method: 'PATCH',
    role: 'staff',
    body: {
      code: created.code,
      recordCategory: 'de_tai',
      titleVi: 'Tiêu đề ĐÃ BỊ SỬA NHẦM cần bấm Ctrl Z',
      level: 'Cấp Trường',
      status: 'dang_thuc_hien',
      academicYear: '2026-2027',
      unitId: String(cnttUnit._id),
      budget: 55_000_000,
      members: [{ fullName: 'TS. Nguyễn Văn An', role: 'chu_nhiem' }],
      expectedUpdatedAt: created.updatedAt,
    },
  });
  assert.equal(updateRes.status, 200);
  assert.equal(updateRes.json.data.budget, 55_000_000);

  const undoUpdateRes = await apiCall('/api/undo', {
    method: 'POST',
    role: 'staff',
    body: {
      entityKey: 'project',
      targetId: String(created._id),
      operation: 'update',
      label: created.code,
    },
  });
  assert.equal(undoUpdateRes.status, 200);
  assert.equal(
    undoUpdateRes.json.data.titleVi,
    'Tiêu đề gốc trước khi chỉnh sửa của đề tài kiểm thử Ctrl Z'
  );
  assert.equal(undoUpdateRes.json.data.budget, 20_000_000);

  // 3. Xóa mềm đề tài -> bấm Ctrl+Z (operation: 'delete') phải khôi phục lại ngay cả với vai trò Chuyên viên (staff) vừa xóa
  const delRes = await apiCall(`/api/projects/${created._id}`, {
    method: 'DELETE',
    role: 'staff',
  });
  assert.equal(delRes.status, 200);

  const undoDeleteRes = await apiCall('/api/undo', {
    method: 'POST',
    role: 'staff',
    body: {
      entityKey: 'project',
      targetId: String(created._id),
      operation: 'delete',
      label: created.code,
    },
  });
  assert.equal(undoDeleteRes.status, 200);
  assert.equal(undoDeleteRes.json.data.deletedAt, null);

  // 4. Bấm Ctrl+Z tiếp để thu hồi bản ghi vừa tạo mới nhầm (operation: 'create')
  const undoCreateRes = await apiCall('/api/undo', {
    method: 'POST',
    role: 'staff',
    body: {
      entityKey: 'project',
      targetId: String(created._id),
      operation: 'create',
      label: created.code,
    },
  });
  assert.equal(undoCreateRes.status, 200);
  assert.ok(undoCreateRes.json.data.deletedAt);
});

test('[Black-Box 10] Vận hành Thực tiễn Production – Thu hồi phiên JWT tức thì, Cấp phát tài khoản hàng loạt & Khôi phục thảm họa từ Backup', async () => {
  // 1. Cấp phát tự động tài khoản hàng loạt từ hồ sơ M03 (Dry-run trước -> Cấp phát thật cho Giảng viên chưa có tài khoản)
  const dryProvision = await apiCall('/api/system/users/bulk-provision', {
    method: 'POST',
    role: 'admin',
    body: {
      personType: 'lecturer',
      dryRun: true,
    },
  });
  assert.equal(dryProvision.status, 200);
  assert.ok(dryProvision.json.data.toCreateCount > 0);

  const realProvision = await apiCall('/api/system/users/bulk-provision', {
    method: 'POST',
    role: 'admin',
    body: {
      personType: 'lecturer',
      defaultPassword: 'Vhb@12345',
      dryRun: false,
    },
  });
  assert.equal(realProvision.status, 201);
  assert.equal(realProvision.json.data.createdCount, dryProvision.json.data.toCreateCount);
  const sampleNewUsername = realProvision.json.data.sampleUsernames[0];
  assert.ok(sampleNewUsername);

  // 2. Đăng nhập bằng tài khoản Giảng viên vừa cấp phát tự động -> kiểm tra thu hồi phiên JWT tức thì khi Admin khóa hoặc Reset mật khẩu
  const baseUrl = await apiCall('/api/health').then(() => null);
  void baseUrl;
  const usersList = await apiCall(`/api/system/users?keyword=${sampleNewUsername}`, {
    role: 'admin',
  });
  const provisionedUser = usersList.json.data.find((u) => u.username === sampleNewUsername);
  assert.ok(provisionedUser);
  assert.ok(provisionedUser.personId, 'Tài khoản cấp phát tự động phải liên kết sẵn hồ sơ Person M03');

  // Đăng nhập trực tiếp lấy cookie phiên của tài khoản mới
  const loginNewRes = await apiCall('/api/auth/login', {
    method: 'POST',
    body: { username: sampleNewUsername, password: 'Vhb@12345' },
  });
  assert.equal(loginNewRes.status, 200);
  const newCookie = (loginNewRes.headers.get('set-cookie') || '').split(';')[0];
  assert.ok(newCookie.startsWith('access_token='));

  // Xác nhận cookie đang dùng bình thường
  const meActive = await apiCall('/api/auth/me', {
    headers: { Cookie: newCookie },
  });
  assert.equal(meActive.status, 200);

  // Admin khóa tài khoản (isActive = false) -> Cookie JWT cũ bị chặn 401 NGAY LẬP TỨC (không chờ hết hạn 8 tiếng!)
  await apiCall(`/api/system/users/${provisionedUser._id}`, {
    method: 'PATCH',
    role: 'admin',
    body: { isActive: false },
  });
  const meAfterDisable = await apiCall('/api/projects?page=1&limit=5', {
    headers: { Cookie: newCookie },
  });
  assert.equal(meAfterDisable.status, 401);

  // Admin mở lại tài khoản nhưng Reset mật khẩu -> sessionVersion tăng lên -> Cookie JWT cũ vẫn bị vô hiệu hóa 401
  await apiCall(`/api/system/users/${provisionedUser._id}`, {
    method: 'PATCH',
    role: 'admin',
    body: { isActive: true },
  });
  await apiCall(`/api/system/users/${provisionedUser._id}/reset-password`, {
    method: 'POST',
    role: 'admin',
    body: { newPassword: 'VhbNew@999' },
  });
  const meAfterPwReset = await apiCall('/api/projects?page=1&limit=5', {
    headers: { Cookie: newCookie },
  });
  assert.equal(meAfterPwReset.status, 401);

  // 3. Khôi phục thảm họa (Disaster Recovery): Chạy Sao lưu Gzip -> Sửa/Xóa thử dữ liệu -> Bấm Khôi phục từ bản Backup Gzip
  const backupRunRes = await apiCall('/api/system/backup/run-now', {
    method: 'POST',
    role: 'admin',
  });
  assert.equal(backupRunRes.status, 201);
  const savedFileName = backupRunRes.json.data.fileName;
  assert.match(savedFileName, /\.json\.gz$/);

  const restoreRes = await apiCall(`/api/system/backup/restore-saved/${encodeURIComponent(savedFileName)}`, {
    method: 'POST',
    role: 'admin',
  });
  assert.equal(restoreRes.status, 200);
  assert.ok(restoreRes.json.data.totalRestoredRecords > 1000);

  // Xác nhận sau khi khôi phục CSDL, tài khoản Admin vẫn đăng nhập bình thường (không mất passwordHash)
  const adminStillWorks = await apiCall('/api/auth/me', { role: 'admin' });
  assert.equal(adminStillWorks.status, 200);
});

test('[Black-Box 11] Toàn vẹn Liên kết CSDL khi Xóa/Sửa/Khôi phục & Xử lý Ngoại lệ Đầu vào (Malformed ID, JSON hỏng, Chặn xóa Đề tài đã giải ngân / đã chốt giờ)', async () => {
  const unitsRes = await apiCall('/api/catalogs/units?all=true', { role: 'staff' });
  const cnttUnit = unitsRes.json.data.find((u) => u.code === 'CNTT');

  // 1. Ngoại lệ định danh ObjectId sai định dạng trên URL -> trả 400 sạch sẽ thay vì crash 500 CastError
  const invalidIdRes = await apiCall('/api/projects/id-khong-hop-le-123', {
    role: 'staff',
  });
  assert.equal(invalidIdRes.status, 400);
  assert.equal(invalidIdRes.json.success, false);

  // 2. Chặn xóa Đề tài đã nằm trong bảng chốt giờ quy đổi chính thức M11 (DT-CNTT-2026-001) -> 409 Conflict
  const finalizedProjs = await apiCall('/api/projects?keyword=DT-CNTT-2026-001', { role: 'staff' });
  const lockedM11Proj = finalizedProjs.json.data.find((p) => p.code === 'DT-CNTT-2026-001');
  if (lockedM11Proj) {
    const tryDelFinalized = await apiCall(`/api/projects/${lockedM11Proj._id}`, {
      method: 'DELETE',
      role: 'admin',
    });
    assert.equal(tryDelFinalized.status, 409);
  }

  // 3. Tạo đề tài mới -> Gắn link minh chứng Cloud + Tạo 1 đơn chi phí nháp (cho_duyet) + Đổi tên/Chủ nhiệm đề tài -> kiểm tra đồng bộ sang Đơn giải ngân
  const projCreate = await apiCall('/api/projects', {
    method: 'POST',
    role: 'staff',
    body: {
      code: 'DT-CNTT-2026-911',
      recordCategory: 'de_tai',
      titleVi: 'Đề tài kiểm thử toàn vẹn tham chiếu khóa ngoại CSDL',
      level: 'Cấp Trường',
      status: 'dang_thuc_hien',
      academicYear: '2026-2027',
      unitId: String(cnttUnit._id),
      budget: 30_000_000,
      members: [{ fullName: 'TS. Chủ nhiệm Ban Đầu', role: 'chu_nhiem' }],
    },
  });
  assert.equal(projCreate.status, 201);
  const testProj = projCreate.json.data;

  // Đính kèm 1 liên kết Cloud vào đề tài
  const attachRes = await apiCall('/api/attachments/links', {
    method: 'POST',
    role: 'staff',
    body: {
      refModule: 'M04',
      refId: String(testProj._id),
      category: 'thuyet_minh',
      links: [{ url: 'https://drive.google.com/file/d/1IntegrityCheck911/view', title: 'Thuyết minh gốc' }],
    },
  });
  assert.equal(attachRes.status, 201);

  // Lập 1 đơn chi phí nháp (dispatchImmediately: false -> trạng thái 'cho_duyet')
  const draftDisb = await apiCall('/api/disbursements', {
    method: 'POST',
    role: 'staff',
    body: {
      refModule: 'M04',
      projectId: String(testProj._id),
      installmentLabel: 'Đợt 1 – Nháp chờ duyệt',
      amount: 10_000_000,
      dispatchImmediately: false,
    },
  });
  assert.equal(draftDisb.status, 201);
  const draftDisbId = draftDisb.json.data._id;

  // Sửa Tên đề tài & Chủ nhiệm đề tài -> kiểm tra Đơn giải ngân tự động cập nhật theo (không bị lệch tên cũ)
  const updatedProj = await apiCall(`/api/projects/${testProj._id}`, {
    method: 'PATCH',
    role: 'staff',
    body: {
      code: testProj.code,
      recordCategory: 'de_tai',
      titleVi: 'Đề tài ĐÃ ĐỔI TÊN đồng bộ liên bảng',
      level: 'Cấp Trường',
      status: 'dang_thuc_hien',
      academicYear: '2026-2027',
      unitId: String(cnttUnit._id),
      budget: 30_000_000,
      members: [{ fullName: 'PGS.TS. Chủ nhiệm Mới Thay Thế', role: 'chu_nhiem' }],
      expectedUpdatedAt: testProj.updatedAt,
    },
  });
  assert.equal(updatedProj.status, 200);

  const disbListAfterSync = await apiCall(`/api/disbursements?projectId=${testProj._id}&refModule=M04`, {
    role: 'staff',
  });
  assert.equal(disbListAfterSync.json.data[0].projectTitle, 'Đề tài ĐÃ ĐỔI TÊN đồng bộ liên bảng');
  assert.equal(disbListAfterSync.json.data[0].recipientName, 'PGS.TS. Chủ nhiệm Mới Thay Thế');

  // 4. Xóa mềm đề tài khi chỉ có đơn nháp ('cho_duyet') & minh chứng -> Cascade xóa mềm cả đơn nháp & minh chứng (không để chứng từ mồ côi)
  const delProjRes = await apiCall(`/api/projects/${testProj._id}`, {
    method: 'DELETE',
    role: 'staff',
  });
  assert.equal(delProjRes.status, 200);

  const orphanDisbCheck = await apiCall(`/api/disbursements?projectId=${testProj._id}&refModule=M04`, {
    role: 'staff',
  });
  assert.equal(orphanDisbCheck.json.data.length, 0, 'Đơn chi phí nháp của đề tài đã xóa không được treo mồ côi');

  // Chặn hoàn tác riêng lẻ đơn giải ngân khi đề tài cha vẫn đang bị xóa mềm -> 409
  const undoChildWhileParentDeleted = await apiCall('/api/undo', {
    method: 'POST',
    role: 'staff',
    body: {
      entityKey: 'disbursement',
      targetId: String(draftDisbId),
      operation: 'delete',
    },
  });
  assert.equal(undoChildWhileParentDeleted.status, 409);

  // Khôi phục lại đề tài cha -> Tự động khôi phục dây chuyền cả minh chứng & đơn chi phí nháp!
  const restoreProjRes = await apiCall(`/api/projects/${testProj._id}/restore`, {
    method: 'POST',
    role: 'admin',
  });
  assert.equal(restoreProjRes.status, 200);

  const restoredDisbCheck = await apiCall(`/api/disbursements?projectId=${testProj._id}&refModule=M04`, {
    role: 'staff',
  });
  assert.equal(restoredDisbCheck.json.data.length, 1, 'Đơn nháp phải tự động khôi phục cùng đề tài gốc');

  const restoredAttCheck = await apiCall(`/api/attachments?refModule=M04&refId=${testProj._id}`, {
    role: 'staff',
  });
  assert.equal(restoredAttCheck.json.data.length, 1, 'Minh chứng phải tự động khôi phục cùng đề tài gốc');

  // 5. Khi đơn giải ngân chuyển sang đã phát hành tiền ('cho_xac_nhan') -> CHẶN xóa mềm đề tài (409 Conflict) để bảo vệ sổ sách tài chính
  const dispatchRes = await apiCall(`/api/disbursements/${draftDisbId}/disburse`, {
    method: 'PATCH',
    role: 'staff',
    body: { paymentMethod: 'chuyen_khoan', voucherNo: 'UNC-TEST-911' },
  });
  assert.equal(dispatchRes.status, 200);

  const blockedDeletePaidProj = await apiCall(`/api/projects/${testProj._id}`, {
    method: 'DELETE',
    role: 'admin',
  });
  assert.equal(blockedDeletePaidProj.status, 409);
});

test('[Black-Box 12] Nghiệp vụ Chuyên sâu Đề tài NCKH Giảng viên (M04): Đề xuất Trực tuyến 3 cấp, Kinh phí Đối ứng, Hợp đồng KH&CN, Thuyết minh, Đơn vị Đối tác & Gia hạn Tiến độ', async () => {
  const lecturerMe = await apiCall('/api/auth/me', { role: 'lecturer' });
  const lecUser = lecturerMe.json.data;

  // 1. Giảng viên gửi đề xuất trực tuyến Đề tài NCKH Giảng viên với kinh phí Trường + Đối ứng, Thuyết minh & Sản phẩm Loại I-II-III
  const proposeRes = await apiCall('/api/projects/propose', {
    method: 'POST',
    role: 'lecturer',
    body: {
      recordCategory: 'de_tai',
      level: 'Hợp tác Doanh nghiệp',
      durationMonths: 18,
      titleVi: 'Nghiên cứu nền tảng IoT & AI dự báo vi khí hậu nhà màng nông nghiệp công nghệ cao Hòa Bình',
      titleEn: 'IoT and AI Microclimate Forecasting for Smart Greenhouses in Hoa Binh',
      field: 'Khoa học kỹ thuật và công nghệ',
      researchTypes: ['ung_dung', 'trien_khai'],
      academicYear: '2026-2027',
      unitId: String(lecUser.unitId?._id || lecUser.unitId || ''),
      proposedBudget: 50_000_000,
      counterpartBudget: 20_000_000,
      counterpartSource: 'Công ty CP Nông nghiệp Công nghệ cao Tây Bắc tài trợ đối ứng',
      members: [
        {
          personId: lecUser.personId || null,
          fullName: lecUser.fullName,
          academicDegree: 'Tiến sĩ',
          unitName: 'Khoa Công nghệ Thông tin',
          role: 'chu_nhiem',
        },
      ],
      thesisDetails: {
        urgencyAndOverview:
          'Nhu cầu tự động hóa giám sát nhiệt ẩm nhà màng dưa lưới và cam công nghệ cao tại Hòa Bình.',
        objectives: 'Xây dựng bộ cảm biến biên LoRaWAN kết hợp mô hình dự báo chuỗi thời gian LSTM.',
        methodology: 'Thực nghiệm đối chứng tại 02 khu nhà màng diện tích 2.000m2 trong 18 tháng.',
      },
      summary:
        'Xây dựng bộ cảm biến biên LoRaWAN kết hợp mô hình dự báo chuỗi thời gian LSTM ứng dụng cho nông nghiệp công nghệ cao Hòa Bình.',
      outputs: {
        scientific: { enabled: true, description: '01 bài báo quốc tế Scopus Q3 & 01 bài báo tạp chí HĐGSNN' },
        training: { enabled: true, description: 'Hướng dẫn 01 nhóm Sinh viên NCKH & 01 đăng ký bản quyền phần mềm' },
        application: { enabled: true, description: 'Chuyển giao trọn bộ trạm điều khiển IoT cho doanh nghiệp đối tác' },
      },
    },
  });
  assert.equal(proposeRes.status, 201);
  const proposedProj = proposeRes.json.data;
  assert.equal(proposedProj.proposalWorkflow.proposedBudget, 50_000_000);
  assert.equal(proposedProj.counterpartBudget, 20_000_000);
  assert.equal(proposedProj.durationMonths, 18);
  assert.equal(proposedProj.proposalWorkflow.stage, 'faculty_review');

  // 2. Trưởng khoa CNTT sơ duyệt Đồng ý trình Trường
  const facultyReviewRes = await apiCall(`/api/projects/${proposedProj._id}/faculty-review`, {
    method: 'PATCH',
    role: 'faculty_leader',
    body: {
      decision: 'approved',
      comment: 'Đề tài có tính ứng dụng thực tiễn cao và đã có cam kết vốn đối ứng doanh nghiệp.',
    },
  });
  assert.equal(facultyReviewRes.status, 200);
  assert.equal(facultyReviewRes.json.data.proposalWorkflow.stage, 'office_review');

  // 3. Phòng QLKH&XB phê duyệt chính thức, cấp Số Hợp đồng KH&CN & Số QĐ giao nhiệm vụ
  const officeApproveRes = await apiCall(`/api/projects/${proposedProj._id}/office-approve`, {
    method: 'PATCH',
    role: 'staff',
    body: {
      decision: 'approved',
      approvedBudget: 45_000_000,
      officialDecisionNo: '268/QĐ-VHB',
      contractNumber: '39/2026/HĐ-KHCN-VHB',
      comment: 'Phê duyệt kinh phí Trường 45 triệu đồng + Đối ứng 20 triệu đồng, thời hạn 18 tháng.',
    },
  });
  assert.equal(officeApproveRes.status, 200);
  const approvedProj = officeApproveRes.json.data;
  assert.equal(approvedProj.status, 'dang_thuc_hien');
  assert.equal(approvedProj.contractNumber, '39/2026/HĐ-KHCN-VHB');
  assert.equal(approvedProj.assignmentDecisionNo, '268/QĐ-VHB');
  assert.equal(approvedProj.schoolBudget, 45_000_000);
  assert.equal(approvedProj.counterpartBudget, 20_000_000);
  assert.equal(approvedProj.budget, 65_000_000, 'Sau phê duyệt cấp Trường, tổng kinh phí phải bảo toàn phần vốn đối ứng');
  assert.ok(approvedProj.startDate && approvedProj.endDate);

  // 4. Cập nhật Đơn vị đối tác thụ hưởng, Báo cáo giữa kỳ & Lịch sử Gia hạn tiến độ lần 1
  const updateLecturerProj = await apiCall(`/api/projects/${approvedProj._id}`, {
    method: 'PATCH',
    role: 'staff',
    body: {
      code: approvedProj.code,
      recordCategory: approvedProj.recordCategory,
      titleVi: approvedProj.titleVi,
      titleEn: approvedProj.titleEn,
      level: approvedProj.level,
      status: approvedProj.status,
      field: approvedProj.field,
      researchTypes: approvedProj.researchTypes,
      academicYear: approvedProj.academicYear,
      durationMonths: approvedProj.durationMonths,
      startDate: approvedProj.startDate,
      endDate: '2028-09-30',
      contractNumber: approvedProj.contractNumber,
      contractSignedDate: approvedProj.contractSignedDate,
      assignmentDecisionNo: approvedProj.assignmentDecisionNo,
      assignmentDecisionDate: approvedProj.assignmentDecisionDate,
      midtermReportStatus: 'dat_yeu_cau',
      unitId: String(approvedProj.unitId?._id || approvedProj.unitId),
      schoolBudget: approvedProj.schoolBudget,
      counterpartBudget: approvedProj.counterpartBudget,
      counterpartSource: approvedProj.counterpartSource,
      partnerOrganization: {
        name: 'Công ty CP Nông nghiệp Công nghệ cao Tây Bắc',
        organizationType: 'Doanh nghiệp Nông nghiệp Công nghệ cao',
        contactPerson: 'KS. Trần Quốc Tuấn',
        phone: '0912888777',
        address: 'Huyện Cao Phong, Tỉnh Hòa Bình',
        transferContent: 'Lắp đặt và chuyển giao phần mềm dự báo vi khí hậu nhà màng thông minh.',
      },
      thesisDetails: {
        ...approvedProj.thesisDetails,
        expectedImpact: 'Tăng 18% năng suất canh tác nhà màng và tiết kiệm 25% lượng nước tưới nhỏ giọt.',
      },
      extensions: [
        {
          extensionNo: 1,
          decisionNo: '312/QĐ-GH-QLKH',
          decisionDate: '2028-05-15',
          extendedMonths: 3,
          previousEndDate: approvedProj.endDate,
          extendedEndDate: '2028-09-30',
          reason: 'Mở rộng thêm 01 vụ mùa thu hoạch để đối chứng độ chính xác mô hình AI.',
        },
      ],
      outputs: approvedProj.outputs,
      members: approvedProj.members,
      expectedUpdatedAt: approvedProj.updatedAt,
    },
  });
  assert.equal(updateLecturerProj.status, 200);
  assert.equal(updateLecturerProj.json.data.midtermReportStatus, 'dat_yeu_cau');
  assert.equal(
    updateLecturerProj.json.data.partnerOrganization.name,
    'Công ty CP Nông nghiệp Công nghệ cao Tây Bắc'
  );
  assert.equal(updateLecturerProj.json.data.extensions.length, 1);
  assert.equal(updateLecturerProj.json.data.extensions[0].decisionNo, '312/QĐ-GH-QLKH');

  // 5. Đính kèm Đa phương tiện (Video Demo YouTube + Thuyết minh PDF Google Drive) từ vai trò Trưởng khoa & Giảng viên -> Kiểm tra mediaSummary 1 chạm
  const attachByFacultyLeader = await apiCall('/api/attachments/links', {
    method: 'POST',
    role: 'faculty_leader',
    body: {
      refModule: 'M04',
      refId: String(approvedProj._id),
      links: [
        {
          url: 'https://www.youtube.com/watch?v=M7lc1UVf-VE',
          title: 'Video Demo Hệ thống IoT Nhà màng 16:9',
          evidenceType: 'khac',
        },
        {
          url: 'https://drive.google.com/file/d/1SmartGreenhouse2026/view',
          title: 'Thuyet_minh_IoT_NhaMang.pdf',
          evidenceType: 'thuyet_minh',
        },
      ],
    },
  });
  assert.equal(attachByFacultyLeader.status, 201);

  // 6. Tra cứu nhanh đề tài Giảng viên theo Số Hợp đồng KH&CN và xác minh mediaSummary trả về đầy đủ Video & PDF ưu tiên lên đầu
  const searchByContract = await apiCall(
    `/api/projects?actorGroup=lecturer&keyword=${encodeURIComponent('39/2026/HĐ-KHCN-VHB')}`,
    { role: 'staff' }
  );
  assert.equal(searchByContract.status, 200);
  const foundWithMedia = searchByContract.json.data.find((p) => p._id === approvedProj._id);
  assert.ok(foundWithMedia);
  assert.equal(foundWithMedia.mediaSummary.totalCount, 2);
  assert.equal(foundWithMedia.mediaSummary.videoCount, 1);
  assert.equal(foundWithMedia.mediaSummary.pdfCount, 1);
  assert.equal(foundWithMedia.mediaSummary.items[0].mediaKind, 'video');
});

test('[Black-Box 13] Ràng buộc Vòng đời Nghiệp vụ & Bảo mật HTTP Production (Chặn giải ngân Đề tài chưa duyệt, Tự đồng bộ Hiệu lực Văn bản, Security Headers)', async () => {
  const lecturerMe = await apiCall('/api/auth/me', { role: 'lecturer' });
  const lecUser = lecturerMe.json.data;

  // 1. Tạo 1 đề xuất mới đang ở trạng thái 'de_xuat' -> Chặn lập đơn giải ngân sớm trước khi được phê duyệt (400)
  const propRes = await apiCall('/api/projects/propose', {
    method: 'POST',
    role: 'lecturer',
    body: {
      recordCategory: 'de_tai',
      level: 'Cấp Trường',
      durationMonths: 12,
      titleVi: 'Đề tài kiểm thử chặn giải ngân khi chưa qua phê duyệt cấp Trường',
      academicYear: '2026-2027',
      proposedBudget: 25_000_000,
      summary: 'Mục tiêu kiểm thử nghiêm ngặt vòng đời đề tài và tài chính trước khi triển khai Production.',
      members: [{ fullName: lecUser.fullName, role: 'chu_nhiem' }],
    },
  });
  assert.equal(propRes.status, 201);
  const unapprovedProj = propRes.json.data;

  const prematureDisburse = await apiCall('/api/disbursements', {
    method: 'POST',
    role: 'staff',
    body: {
      refModule: 'M04',
      projectId: String(unapprovedProj._id),
      installmentLabel: 'Đợt 1 trái vòng đời',
      amount: 5_000_000,
    },
  });
  assert.equal(prematureDisburse.status, 400, 'Phải chặn giải ngân cho đề tài đang ở trạng thái Đề xuất');

  // 2. Tạo văn bản có ngày hiệu lực trong tương lai (năm 2029) -> Tự động gắn trạng thái 'chua_hieu_luc'
  const futureDocRes = await apiCall('/api/documents', {
    method: 'POST',
    role: 'staff',
    body: {
      code: 'VB-LIFECYCLE-2029',
      documentNumber: '999/QĐ-VHB-2029',
      title: 'Quy chế KHCN giai đoạn 2029–2035 kiểm thử tự động chuyển vòng đời hiệu lực',
      issuingLevel: 'truong',
      documentCategory: 'quy_che',
      issuedDate: '2026-12-30',
      effectiveDate: '2029-09-01',
      status: 'con_hieu_luc',
    },
  });
  assert.equal(futureDocRes.status, 201);
  assert.equal(futureDocRes.json.data.status, 'chua_hieu_luc');

  // 3. Kiểm tra HTTP Security Headers chuẩn Production
  const healthRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(healthRes.status, 200);
  assert.equal(
    healthRes.headers.get('permissions-policy'),
    'camera=(), microphone=(), geolocation=()'
  );
  assert.equal(
    healthRes.headers.get('referrer-policy'),
    'strict-origin-when-cross-origin'
  );
});

test('[Black-Box 14] Cấu hình Hệ thống Động trong CSDL, Giám sát Sức khỏe Hệ thống (Health Monitor) & Trung tâm Thông báo 3 lớp chống bỏ sót', async () => {
  // 1. Cấu hình công khai cho màn hình Đăng nhập
  const pubCfgRes = await apiCall('/api/public-config');
  assert.equal(pubCfgRes.status, 200);
  assert.equal(typeof pubCfgRes.json.data.schoolName, 'string');
  assert.equal(typeof pubCfgRes.json.data.showDemoAccountsOnLogin, 'boolean');

  // 2. Phân quyền Cấu hình Hệ thống Động: Chuyên viên bị chặn 403, Quản trị viên truy cập 200
  const staffGetCfg = await apiCall('/api/system/settings', { role: 'staff' });
  assert.equal(staffGetCfg.status, 403);

  const adminGetCfg = await apiCall('/api/system/settings', { role: 'admin' });
  assert.equal(adminGetCfg.status, 200);
  assert.equal(adminGetCfg.json.data.key, 'global');

  // 3. Cập nhật nóng Cấu hình Hệ thống trên CSDL (bao gồm bật Chế độ Bảo trì Hệ thống & Thông báo ghim toàn trường)
  const enableMaintRes = await apiCall('/api/system/settings', {
    method: 'PUT',
    role: 'admin',
    body: {
      deadlineWarningDays: 45,
      announcementEnabled: true,
      announcementTitle: 'Thông báo Đợt kiểm thử Trung tâm Cảnh báo Toàn trường VHB',
      announcementMessage: 'Đề nghị các đơn vị rà soát tiến độ nghiệm thu và đối soát giải ngân đúng hạn.',
      announcementVariant: 'urgent',
      maintenanceMode: true,
      maintenanceMessage: 'Hệ thống đang bảo trì nâng cấp định kỳ 5 phút.',
    },
  });
  assert.equal(enableMaintRes.status, 200);
  assert.equal(enableMaintRes.json.data.maintenanceMode, true);
  assert.equal(enableMaintRes.json.data.deadlineWarningDays, 45);

  try {
    // Khi đang bật Bảo trì: Tài khoản thường đăng nhập nhận 503, nhưng Admin vẫn đăng nhập điều hành 200
    const staffLoginDuringMaint = await apiCall('/api/auth/login', {
      method: 'POST',
      body: { username: 'chuyenvien', password: process.env.SEED_STAFF_PASSWORD || 'Vhb@12345' },
    });
    assert.equal(staffLoginDuringMaint.status, 503);

    const adminLoginDuringMaint = await apiCall('/api/auth/login', {
      method: 'POST',
      body: { username: 'admin', password: process.env.SEED_ADMIN_PASSWORD || '123456' },
    });
    assert.equal(adminLoginDuringMaint.status, 200);
  } finally {
    // Khôi phục lại chế độ vận hành bình thường
    const restoreCfgRes = await apiCall('/api/system/settings', {
      method: 'PUT',
      role: 'admin',
      body: {
        maintenanceMode: false,
        deadlineWarningDays: 30,
        announcementVariant: 'info',
      },
    });
    assert.equal(restoreCfgRes.status, 200);
    assert.equal(restoreCfgRes.json.data.maintenanceMode, false);
  }

  // Kiểm tra gửi Email chẩn đoán kết nối từ cấu hình CSDL
  const testMailRes = await apiCall('/api/system/settings/test-email', {
    method: 'POST',
    role: 'admin',
    body: { recipientEmail: 'admin@vhb.edu.vn' },
  });
  assert.equal(testMailRes.status, 200);

  // 4. Bảng Giám sát Sức khỏe Hệ thống (Health Monitor) cho Quản trị viên
  const staffHealth = await apiCall('/api/system/health-monitor', { role: 'staff' });
  assert.equal(staffHealth.status, 403);

  const adminHealth = await apiCall('/api/system/health-monitor', { role: 'admin' });
  assert.equal(adminHealth.status, 200);
  assert.ok(adminHealth.json.data.healthScore >= 80);
  assert.equal(adminHealth.json.data.database.connected, true);
  assert.equal(typeof adminHealth.json.data.database.pingMs, 'number');
  assert.equal(adminHealth.json.data.services.length, 5);
  assert.equal(adminHealth.json.data.storage.uploadDirWritable, true);
  assert.equal(adminHealth.json.data.storage.backupDirWritable, true);

  // 5. Trung tâm Thông báo & Cảnh báo đa kênh (Lưu vết Đã đọc / Chưa đọc & Xác nhận Thông báo ghim)
  const summaryBefore = await apiCall('/api/dashboard/summary', { role: 'staff' });
  assert.equal(summaryBefore.status, 200);
  const ncBefore = summaryBefore.json.data.notificationCenter;
  assert.ok(ncBefore, 'Phải trả về cấu trúc notificationCenter');
  assert.ok(Array.isArray(ncBefore.items));
  assert.ok(ncBefore.items.length > 0, 'Chuyên viên phải có thông báo nhắc việc / thông báo trường');
  assert.ok(ncBefore.announcement && ncBefore.announcement.key);

  const firstItemKey = ncBefore.items[0].alertKey;
  const markReadRes = await apiCall('/api/notifications/mark-read', {
    method: 'POST',
    role: 'staff',
    body: {
      keys: [firstItemKey],
      dismissAnnouncementKey: ncBefore.announcement.key,
    },
  });
  assert.equal(markReadRes.status, 200);

  const summaryAfter = await apiCall('/api/dashboard/summary', { role: 'staff' });
  assert.equal(summaryAfter.status, 200);
  const ncAfter = summaryAfter.json.data.notificationCenter;
  const markedItem = ncAfter.items.find((it) => it.alertKey === firstItemKey);
  assert.ok(markedItem);
  assert.equal(markedItem.isRead, true, 'Trạng thái Đã đọc phải được lưu bền vững vào CSDL');
  assert.equal(ncAfter.announcement.isDismissed, true, 'Thông báo ghim đã xác nhận phải ghi nhận isDismissed = true');
});

test('[Black-Box 15] Tự động Khởi tạo 02 Admin Mặc định (admin & subadmin / 123456), Đăng nhập Đa Định danh (Email / Mã GV / Mã SV) & Quên mật khẩu OTP Email', async () => {
  // 1. Giả lập kịch bản CSDL chưa có bất kỳ tài khoản Admin nào -> ensureDefaultAdminAccounts() tự động tạo đủ 2 tài khoản admin & subadmin
  await User.deleteMany({ role: 'admin' });
  assert.equal(await User.countDocuments({ role: 'admin', deletedAt: null }), 0);

  const bootResult = await ensureDefaultAdminAccounts();
  assert.equal(bootResult.bootstrapped, true);
  assert.equal(bootResult.count, 2);

  // Làm mới lại cookie phiên của admin sau khi tái khởi tạo
  const adminReLogin = await apiCall('/api/auth/login', {
    method: 'POST',
    body: { username: 'dovankhoa091@gmail.com', password: '123456' },
  });
  assert.equal(adminReLogin.status, 200);
  assert.equal(adminReLogin.json.data.username, 'admin');
  assert.equal(adminReLogin.json.data.email, 'dovankhoa091@gmail.com');
  cookiesByRole.admin = ((adminReLogin.setCookie || [])[0] || '').split(';')[0];

  // Đăng nhập bằng Email của tài khoản subadmin
  const subAdminEmailLogin = await apiCall('/api/auth/login', {
    method: 'POST',
    body: { username: 'vankhoa020214@gmail.com', password: '123456' },
  });
  assert.equal(subAdminEmailLogin.status, 200);
  assert.equal(subAdminEmailLogin.json.data.username, 'subadmin');
  assert.equal(subAdminEmailLogin.json.data.role, 'admin');

  // 2. Đăng nhập bằng Mã Giảng viên, Email Giảng viên, Mã Sinh viên và Email Sinh viên
  const loginByLecturerCode = await apiCall('/api/auth/login', {
    method: 'POST',
    body: { username: 'GV-CNTT-2026-001', password: 'Vhb@12345' },
  });
  assert.equal(loginByLecturerCode.status, 200);
  assert.equal(loginByLecturerCode.json.data.role, 'lecturer');

  const loginByLecturerEmail = await apiCall('/api/auth/login', {
    method: 'POST',
    body: { username: 'an.nv@vhb.edu.vn', password: 'Vhb@12345' },
  });
  assert.equal(loginByLecturerEmail.status, 200);
  assert.equal(loginByLecturerEmail.json.data.username, 'giangvien');

  const loginByStudentCode = await apiCall('/api/auth/login', {
    method: 'POST',
    body: { username: 'SV-CNTT-2026-001', password: 'Vhb@12345' },
  });
  assert.equal(loginByStudentCode.status, 200);
  assert.equal(loginByStudentCode.json.data.role, 'student');

  const loginByStudentEmail = await apiCall('/api/auth/login', {
    method: 'POST',
    body: { username: 'khoa.dv@sv.vhb.edu.vn', password: 'Vhb@12345' },
  });
  assert.equal(loginByStudentEmail.status, 200);
  assert.equal(loginByStudentEmail.json.data.username, 'sinhvien');

  // 3. Luồng Quên mật khẩu & Đặt lại mật khẩu qua mã xác thực OTP 6 chữ số
  const forgotRes = await apiCall('/api/auth/forgot-password', {
    method: 'POST',
    body: { identifier: 'vankhoa020214@gmail.com' },
  });
  assert.equal(forgotRes.status, 200);
  assert.equal(forgotRes.json.data.username, 'subadmin');
  assert.match(forgotRes.json.data.maskedEmail, /@gmail\.com$/);
  const otp = forgotRes.json.data.devOtpPreview;
  if (otp) {
    // Nhập sai mã OTP -> 400
    const badOtp = otp === '000000' ? '999999' : '000000';
    const wrongOtpRes = await apiCall('/api/auth/reset-password', {
      method: 'POST',
      body: {
        identifier: 'vankhoa020214@gmail.com',
        otp: badOtp,
        newPassword: 'SubAdminNew@2026',
      },
    });
    assert.equal(wrongOtpRes.status, 400);

    // Nhập đúng mã OTP -> Đặt lại mật khẩu thành công
    const okResetRes = await apiCall('/api/auth/reset-password', {
      method: 'POST',
      body: {
        identifier: 'vankhoa020214@gmail.com',
        otp,
        newPassword: 'SubAdminNew@2026',
      },
    });
    assert.equal(okResetRes.status, 200);

    // Mật khẩu cũ không còn hiệu lực
    const oldPwLogin = await apiCall('/api/auth/login', {
      method: 'POST',
      body: { username: 'subadmin', password: '123456' },
    });
    assert.equal(oldPwLogin.status, 401);

    // Đăng nhập thành công bằng mật khẩu mới
    const newPwLogin = await apiCall('/api/auth/login', {
      method: 'POST',
      body: { username: 'vankhoa020214@gmail.com', password: 'SubAdminNew@2026' },
    });
    assert.equal(newPwLogin.status, 200);
  }
});

test('[Black-Box 16] Kiểm thử Vòng đời Toàn diện các Phân hệ Nghiệp vụ (M07 Sách/Giáo trình, M08 SHTT & Sự kiện, M09 Nhóm NC, M10 Văn bản & Khóa lùi vòng đời Sổ giờ M11)', async () => {
  const unitsList = await apiCall('/api/catalogs/units?all=true', { role: 'admin' });
  const cnttUnit = unitsList.json.data.find((u) => u.code === 'CNTT');
  assert.ok(cnttUnit);

  // 1. VÒNG ĐỜI M07 (Tài liệu giảng dạy & Sách chuyên khảo):
  // Đang biên soạn -> Nghiệm thu HĐ -> Xuất bản (chặn thiếu ISBN/NXB 422) -> Đã xuất bản (200) -> Chặn lùi về Đang biên soạn (400)
  const createBookRes = await apiCall('/api/teaching-materials', {
    method: 'POST',
    role: 'staff',
    body: {
      materialType: 'chuyen_khao',
      code: 'CK-CNTT-2026-950',
      title: 'Sách chuyên khảo Kiến trúc Hệ thống Phân tán Tự phục hồi',
      unitId: cnttUnit._id,
      publishYear: 2026,
      status: 'dang_bien_soan',
      members: [{ fullName: 'TS. Nguyễn Văn An', role: 'chu_bien' }],
    },
  });
  assert.equal(createBookRes.status, 201);
  const bookDoc = createBookRes.json.data;

  // Thử chuyển sang Đã xuất bản khi chưa có ISBN hoặc Nhà xuất bản -> 422
  const publishMissingIsbn = await apiCall(`/api/teaching-materials/${bookDoc._id}`, {
    method: 'PATCH',
    role: 'staff',
    body: {
      materialType: 'chuyen_khao',
      code: bookDoc.code,
      title: bookDoc.title,
      unitId: cnttUnit._id,
      publishYear: 2026,
      status: 'da_xuat_ban',
      isbn: '',
      publisher: '',
      members: bookDoc.members,
    },
  });
  assert.equal(publishMissingIsbn.status, 422);

  // Cập nhật Hội đồng nghiệm thu 92 điểm + Nhà xuất bản & ISBN -> Chuyển Đã xuất bản thành công (200)
  const publishBookOk = await apiCall(`/api/teaching-materials/${bookDoc._id}`, {
    method: 'PATCH',
    role: 'staff',
    body: {
      materialType: 'chuyen_khao',
      code: bookDoc.code,
      title: bookDoc.title,
      unitId: cnttUnit._id,
      publishYear: 2026,
      status: 'da_xuat_ban',
      isbn: '978-604-80-8899-2',
      publisher: 'Nhà xuất bản Khoa học và Kỹ thuật',
      councilEvaluation: { decisionNumber: '310/QĐ-HĐGT', averageScore: 92 },
      members: bookDoc.members,
    },
  });
  assert.equal(publishBookOk.status, 200);
  assert.equal(publishBookOk.json.data.status, 'da_xuat_ban');

  // Chặn lùi ngược sách Đã xuất bản về Đang biên soạn -> 400
  const regressBookRes = await apiCall(`/api/teaching-materials/${bookDoc._id}`, {
    method: 'PATCH',
    role: 'staff',
    body: {
      materialType: 'chuyen_khao',
      code: bookDoc.code,
      title: bookDoc.title,
      unitId: cnttUnit._id,
      publishYear: 2026,
      status: 'dang_bien_soan',
      isbn: '978-604-80-8899-2',
      publisher: 'Nhà xuất bản Khoa học và Kỹ thuật',
      members: bookDoc.members,
    },
  });
  assert.equal(regressBookRes.status, 400);

  // 2. VÒNG ĐỜI M08 – SỞ HỮU TRÍ TUỆ (IpAsset):
  // Đã nộp đơn -> Thẩm định nội dung -> Chặn Đã cấp bằng thiếu Số văn bằng (422) -> Đã cấp bằng (200) -> Chặn lùi về Đã nộp đơn (400)
  const createIpRes = await apiCall('/api/ip-events/assets', {
    method: 'POST',
    role: 'staff',
    body: {
      code: 'SH-CNTT-2026-950',
      name: 'Giải pháp tự phục hồi kết nối máy chủ thời gian thực cho nền tảng KHCN đại học',
      ipType: 'giai_phap_huu_ich',
      applicationNumber: '2-2026-00950',
      filingDate: '2026-03-10',
      publishYear: 2026,
      unitId: cnttUnit._id,
      status: 'da_nop_don',
      authors: [{ fullName: 'TS. Nguyễn Văn An', role: 'tac_gia_chinh' }],
    },
  });
  assert.equal(createIpRes.status, 201);
  const ipDoc = createIpRes.json.data;

  const grantWithoutCert = await apiCall(`/api/ip-events/assets/${ipDoc._id}`, {
    method: 'PATCH',
    role: 'staff',
    body: {
      code: ipDoc.code,
      name: ipDoc.name,
      ipType: ipDoc.ipType,
      applicationNumber: ipDoc.applicationNumber,
      certificateNumber: '',
      publishYear: 2026,
      unitId: cnttUnit._id,
      status: 'da_cap_bang',
      authors: ipDoc.authors,
    },
  });
  assert.equal(grantWithoutCert.status, 422);

  const grantIpOk = await apiCall(`/api/ip-events/assets/${ipDoc._id}`, {
    method: 'PATCH',
    role: 'staff',
    body: {
      code: ipDoc.code,
      name: ipDoc.name,
      ipType: ipDoc.ipType,
      applicationNumber: ipDoc.applicationNumber,
      certificateNumber: 'VN-2-0056789',
      filingDate: '2026-03-10',
      grantDate: '2026-11-20',
      publishYear: 2026,
      unitId: cnttUnit._id,
      status: 'da_cap_bang',
      authors: ipDoc.authors,
    },
  });
  assert.equal(grantIpOk.status, 200);

  const regressIpRes = await apiCall(`/api/ip-events/assets/${ipDoc._id}`, {
    method: 'PATCH',
    role: 'staff',
    body: {
      code: ipDoc.code,
      name: ipDoc.name,
      ipType: ipDoc.ipType,
      applicationNumber: ipDoc.applicationNumber,
      certificateNumber: 'VN-2-0056789',
      publishYear: 2026,
      unitId: cnttUnit._id,
      status: 'da_nop_don',
      authors: ipDoc.authors,
    },
  });
  assert.equal(regressIpRes.status, 400);

  // 3. VÒNG ĐỜI M08 – SỰ KIỆN & HỘI THẢO (Event):
  // Chặn đặt Đã kết thúc cho sự kiện ở tương lai năm 2029 (422); Kế hoạch -> Đã kết thúc -> Chặn lùi về Kế hoạch (400)
  const futureFinishedEvent = await apiCall('/api/ip-events/events', {
    method: 'POST',
    role: 'staff',
    body: {
      code: 'SK-CNTT-2029-950',
      name: 'Hội nghị Trí tuệ Nhân tạo Quốc tế VHB 2029',
      eventType: 'hoi_nghi',
      level: 'Quốc tế',
      unitId: cnttUnit._id,
      eventYear: 2029,
      startDate: '2029-10-15',
      status: 'da_ket_thuc',
    },
  });
  assert.equal(futureFinishedEvent.status, 422);

  const planEventRes = await apiCall('/api/ip-events/events', {
    method: 'POST',
    role: 'staff',
    body: {
      code: 'SK-CNTT-2026-951',
      name: 'Tọa đàm Chuyển đổi số Quản trị KHCN VHB 2026',
      eventType: 'toa_dam',
      level: 'Cấp Trường',
      unitId: cnttUnit._id,
      eventYear: 2026,
      startDate: '2026-10-10',
      status: 'ke_hoach',
    },
  });
  assert.equal(planEventRes.status, 201);
  const evDoc = planEventRes.json.data;

  const finishEventRes = await apiCall(`/api/ip-events/events/${evDoc._id}`, {
    method: 'PATCH',
    role: 'staff',
    body: {
      code: evDoc.code,
      name: evDoc.name,
      eventType: evDoc.eventType,
      level: evDoc.level,
      unitId: cnttUnit._id,
      eventYear: 2026,
      startDate: '2026-10-10',
      status: 'da_ket_thuc',
    },
  });
  assert.equal(finishEventRes.status, 200);

  const regressEventRes = await apiCall(`/api/ip-events/events/${evDoc._id}`, {
    method: 'PATCH',
    role: 'staff',
    body: {
      code: evDoc.code,
      name: evDoc.name,
      eventType: evDoc.eventType,
      level: evDoc.level,
      unitId: cnttUnit._id,
      eventYear: 2026,
      startDate: '2026-10-10',
      status: 'ke_hoach',
    },
  });
  assert.equal(regressEventRes.status, 400);

  // 4. VÒNG ĐỜI M09 – NHÓM NGHIÊN CỨU:
  // Nhóm tiềm năng (2 người) -> Chặn nâng lên Nhóm mạnh khi < 3 thành viên (422) -> Đủ 3 thành viên nâng Nhóm mạnh (200)
  const createGroupRes = await apiCall('/api/research-groups', {
    method: 'POST',
    role: 'staff',
    body: {
      code: 'NC-CNTT-2026-950',
      name: 'Nhóm Nghiên cứu Bảo mật & Chịu lỗi Hệ thống Phân tán',
      groupType: 'nhom_tiem_nang',
      unitId: cnttUnit._id,
      establishedYear: 2026,
      researchDirections: 'Hệ thống phân tán chịu lỗi, An toàn thông tin và Điện toán đám mây.',
      status: 'dang_hoat_dong',
      members: [
        { fullName: 'TS. Nguyễn Văn An', role: 'truong_nhom' },
        { fullName: 'ThS. Lê Quang Khải', role: 'thanh_vien' },
      ],
    },
  });
  assert.equal(createGroupRes.status, 201);
  const grpDoc = createGroupRes.json.data;

  const upgradeUnderSize = await apiCall(`/api/research-groups/${grpDoc._id}`, {
    method: 'PATCH',
    role: 'staff',
    body: {
      code: grpDoc.code,
      name: grpDoc.name,
      groupType: 'nhom_manh',
      unitId: cnttUnit._id,
      establishedYear: 2026,
      researchDirections: grpDoc.researchDirections,
      status: 'dang_hoat_dong',
      members: grpDoc.members,
    },
  });
  assert.equal(upgradeUnderSize.status, 422);

  const upgradeGroupOk = await apiCall(`/api/research-groups/${grpDoc._id}`, {
    method: 'PATCH',
    role: 'staff',
    body: {
      code: grpDoc.code,
      name: grpDoc.name,
      groupType: 'nhom_manh',
      unitId: cnttUnit._id,
      establishedYear: 2026,
      researchDirections: grpDoc.researchDirections,
      status: 'dang_hoat_dong',
      members: [
        ...grpDoc.members,
        { fullName: 'TS. Vũ Đình Khoa', role: 'thanh_vien_chu_chot' },
      ],
    },
  });
  assert.equal(upgradeGroupOk.status, 200);
  assert.equal(upgradeGroupOk.json.data.groupType, 'nhom_manh');

  // 5. VÒNG ĐỜI M10 – VĂN BẢN QUẢN LÝ KHCN BỊ THAY THẾ:
  // Chặn chuyển sang 'bi_thay_the' khi không ghi rõ văn bản thay thế (422) -> Ghi rõ số hiệu thay thế (200)
  const docReplaceMissingNote = await apiCall('/api/documents', {
    method: 'POST',
    role: 'staff',
    body: {
      code: 'VB-REPLACE-2026-01',
      documentNumber: '101/QĐ-VHB-CU',
      title: 'Quy định tạm thời về định mức hỗ trợ công bố quốc tế (Bản cũ)',
      issuingLevel: 'truong',
      documentCategory: 'quyet_dinh',
      issuedDate: '2024-05-10',
      status: 'bi_thay_the',
      replacedByNote: '',
    },
  });
  assert.equal(docReplaceMissingNote.status, 422);

  const docReplaceOk = await apiCall('/api/documents', {
    method: 'POST',
    role: 'staff',
    body: {
      code: 'VB-REPLACE-2026-01',
      documentNumber: '101/QĐ-VHB-CU',
      title: 'Quy định tạm thời về định mức hỗ trợ công bố quốc tế (Bản cũ)',
      issuingLevel: 'truong',
      documentCategory: 'quyet_dinh',
      issuedDate: '2024-05-10',
      status: 'bi_thay_the',
      replacedByNote: 'Đã được thay thế bởi Quyết định số 288/QĐ-VHB ngày 15/09/2026',
    },
  });
  assert.equal(docReplaceOk.status, 201);
  assert.equal(docReplaceOk.json.data.status, 'bi_thay_the');

  // 6. KHÓA LÙI TRẠNG THÁI LIÊN PHÂN HỆ KHI ĐÃ CHỐT SỔ GIỜ CHUẨN NCKH (M11):
  // Lấy 1 đề tài Giảng viên đã nằm trong sổ chốt giờ chính thức (isLatestBatch: true) -> thử sửa lùi status về 'dang_thuc_hien' -> Chặn 409 Conflict
  const convRes = await apiCall(
    '/api/conversions/results?productCategory=project&page=1&limit=20',
    { role: 'admin' }
  );
  assert.equal(convRes.status, 200);
  const lockedProjRow = convRes.json.data.find((r) => r.sourceId);
  if (lockedProjRow) {
    const projDetail = await apiCall(`/api/projects/${lockedProjRow.sourceId}`, {
      role: 'admin',
    });
    if (projDetail.status === 200 && projDetail.json.data?.status === 'da_nghiem_thu') {
      const p = projDetail.json.data;
      const regressLockedProj = await apiCall(`/api/projects/${p._id}`, {
        method: 'PATCH',
        role: 'admin',
        body: {
          code: p.code,
          recordCategory: p.recordCategory || 'de_tai',
          titleVi: p.titleVi,
          level: p.level,
          status: 'dang_thuc_hien',
          academicYear: p.academicYear,
          unitId: String(p.unitId?._id || p.unitId || ''),
          budget: p.budget || 0,
          members: p.members,
        },
      });
      assert.equal(
        regressLockedProj.status,
        409,
        'Đề tài đang khóa trong sổ chốt giờ NCKH chính thức không được phép lùi trạng thái rời khỏi Đã nghiệm thu'
      );
    }
  }
});

test('[Black-Box 17] Cổng Xác thực Mã QR Công khai (/api/public-verify), Cảnh báo Trùng Đề tài 5 năm & Đợt Mở/Đóng Cổng Đăng ký theo Thời hạn', async () => {
  // 1. Tra cứu & Xác thực Mã QR Công khai (KHÔNG gửi Cookie đăng nhập):
  // Đối chiếu được Đề tài GV, Đề tài SV, Học liệu/Sách & Văn bằng SHTT nhưng ẩn tuyệt đối kinh phí & thông tin cá nhân nhạy cảm (NĐ 13/2023/NĐ-CP)
  const projList = await apiCall('/api/projects?page=1&limit=5', { role: 'admin' });
  const sampleProj = projList.json.data[0];
  assert.ok(sampleProj);

  const verifyProj = await apiCall(`/api/public-verify/${encodeURIComponent(sampleProj.code)}`);
  assert.equal(verifyProj.status, 200);
  assert.equal(verifyProj.json.data.found, true);
  assert.equal(verifyProj.json.data.code, sampleProj.code);
  assert.equal(verifyProj.json.data.budget, undefined, 'Tuyệt đối không lộ kinh phí trên cổng công khai');
  assert.equal(verifyProj.json.data.disbursedAmount, undefined);
  assert.equal(verifyProj.json.data.email, undefined);

  // Hỗ trợ cả khi máy quét cũ gửi chuỗi VHB-VERIFY|CODE|...
  const verifyLegacyQr = await apiCall(
    `/api/public-verify/${encodeURIComponent(`VHB-VERIFY|${sampleProj.code}|QD:123`)}`
  );
  assert.equal(verifyLegacyQr.status, 200);
  assert.equal(verifyLegacyQr.json.data.code, sampleProj.code);

  // Xác thực Sách chuyên khảo và Văn bằng SHTT vừa cấp ở Black-Box 16
  const verifyBook = await apiCall('/api/public-verify/CK-CNTT-2026-950');
  assert.equal(verifyBook.status, 200);
  assert.equal(verifyBook.json.data.categoryKey, 'teaching_material');

  const verifyIpByCert = await apiCall('/api/public-verify/VN-2-0056789');
  assert.equal(verifyIpByCert.status, 200);
  assert.equal(verifyIpByCert.json.data.categoryKey, 'ip_asset');
  assert.equal(verifyIpByCert.json.data.isOfficiallyVerified, true);

  // Mã giả mạo / không tồn tại -> 404 RECORD_NOT_FOUND
  const verifyFake = await apiCall('/api/public-verify/MA-GIA-MAO-999999');
  assert.equal(verifyFake.status, 404);
  assert.equal(verifyFake.json.code, 'RECORD_NOT_FOUND');

  // 2. Cảnh báo sớm Trùng lặp Đề tài trong Kho 5 năm gần nhất
  const simRes = await apiCall(
    `/api/proposals/check-similarity?title=${encodeURIComponent(sampleProj.titleVi)}`,
    { role: 'lecturer' }
  );
  assert.equal(simRes.status, 200);
  assert.ok(simRes.json.data.matches.length > 0, 'Phải phát hiện đề tài trùng lặp trong kho 5 năm');
  assert.equal(simRes.json.data.hasHighSimilarity, true);
  assert.ok(simRes.json.data.matches[0].similarityPct >= 80);

  // 3. Quản lý Đợt Mở / Đóng Cổng Đăng ký Đề tài Trực tuyến theo Thời hạn
  try {
    // 3a. Admin khóa cổng nhận đề xuất -> Giảng viên & Sinh viên bị chặn 403
    const closeWindowRes = await apiCall('/api/system/settings', {
      method: 'PUT',
      role: 'admin',
      body: {
        proposalWindowEnabled: false,
        proposalWindowName: 'Đợt 1 – Kiểm thử Đóng cổng nhận hồ sơ',
        proposalClosedNote: 'Đã hết thời gian nhận hồ sơ đợt 1.',
      },
    });
    assert.equal(closeWindowRes.status, 200);

    const blockedLecturerProposal = await apiCall('/api/projects/propose', {
      method: 'POST',
      role: 'lecturer',
      body: {
        recordCategory: 'de_tai',
        level: 'Cấp Trường',
        titleVi: 'Đề tài thử gửi khi cổng đăng ký đã đóng',
        summary: 'Kiểm thử hệ thống chặn nộp thuyết minh ngoài đợt mở cổng.',
      },
    });
    assert.equal(blockedLecturerProposal.status, 403);

    const blockedStudentProposal = await apiCall('/api/student-projects/propose', {
      method: 'POST',
      role: 'student',
      body: {
        projectType: 'de_tai_nckh',
        titleVi: 'Đề tài SV thử gửi khi cổng đăng ký đã đóng',
        summary: 'Kiểm thử hệ thống chặn sinh viên nộp đề xuất ngoài đợt mở cổng.',
      },
    });
    assert.equal(blockedStudentProposal.status, 403);

    // 3b. Admin bật chế độ cho phép nộp bổ sung sau hạn chót (proposalAllowLateSubmission = true) -> Nộp thành công & tự gắn cờ isLateSubmission = true
    const graceWindowRes = await apiCall('/api/system/settings', {
      method: 'PUT',
      role: 'admin',
      body: {
        proposalWindowEnabled: true,
        proposalWindowName: 'Đợt 1 – Gia hạn nộp bổ sung',
        proposalDeadlineAt: '2024-01-01T00:00:00.000Z',
        proposalAllowLateSubmission: true,
      },
    });
    assert.equal(graceWindowRes.status, 200);

    const lateProposalRes = await apiCall('/api/projects/propose', {
      method: 'POST',
      role: 'lecturer',
      body: {
        recordCategory: 'de_tai',
        level: 'Cấp Khoa',
        titleVi: 'Đề tài nộp bổ sung trong thời gian gia hạn có gắn nhãn nộp muộn',
        summary: 'Kiểm thử ghi nhận tự động cờ isLateSubmission trên hồ sơ đề xuất.',
      },
    });
    assert.equal(lateProposalRes.status, 201);
    assert.equal(lateProposalRes.json.data.proposalWorkflow.isLateSubmission, true);
    assert.equal(
      lateProposalRes.json.data.proposalWorkflow.batchName,
      'Đợt 1 – Gia hạn nộp bổ sung'
    );
  } finally {
    // Mở lại cổng nhận đề xuất bình thường
    await apiCall('/api/system/settings', {
      method: 'PUT',
      role: 'admin',
      body: {
        proposalWindowEnabled: true,
        proposalWindowName: 'Đợt 1 – Tiếp nhận Đề xuất Đề tài NCKH Năm học 2026–2027',
        proposalOpenAt: null,
        proposalDeadlineAt: null,
        proposalAllowLateSubmission: false,
      },
    });
  }
});

test('[Black-Box 18] Tra cứu Số hiệu Giấy khen hợp lệ chống giả mạo & Chuyên viên / Admin đặt lại mật khẩu cho Sinh viên và Nhân sự', async () => {
  // 1. Tra cứu hồ sơ lấy Số hiệu Giấy khen (GK-VHB/2026/...) -> Tra cứu ngược trực tiếp bằng Số hiệu Giấy khen -> Chặn mã bị sửa Checksum (404)
  const verifyByCode = await apiCall('/api/public-verify/DT-CNTT-2026-001');
  assert.equal(verifyByCode.status, 200);
  const serial = verifyByCode.json.data.certificateSerial;
  const bookNo = verifyByCode.json.data.registryBookNo;
  assert.match(serial, /^(GK-VHB|GCN-VHB)\/2026\/DTCNTT-001-[A-Z0-9]{2}$/);
  assert.ok(bookNo.includes('/2026/'));

  const verifyBySerial = await apiCall(`/api/public-verify/${encodeURIComponent(serial)}`);
  assert.equal(verifyBySerial.status, 200);
  assert.equal(verifyBySerial.json.data.code, 'DT-CNTT-2026-001');

  const forgedSuffix = serial.endsWith('-AA') ? '-BB' : '-AA';
  const forgedSerial = serial.replace(/-[A-Z0-9]{2}$/, forgedSuffix);
  const verifyForged = await apiCall(`/api/public-verify/${encodeURIComponent(forgedSerial)}`);
  assert.equal(verifyForged.status, 404, 'Số hiệu Giấy khen bị sửa Checksum phải bị từ chối 404');

  // 2. Chuyên viên (staff) & Admin hỗ trợ đặt lại / cấp mật khẩu cho Sinh viên và Nhân sự quên mật khẩu không tự lấy lại được
  const stuSearch = await apiCall('/api/people?personType=student&keyword=SV-CNTT-2026-001', {
    role: 'staff',
  });
  assert.equal(stuSearch.status, 200);
  const mainStudent = stuSearch.json.data.find((p) => p.code === 'SV-CNTT-2026-001');
  assert.ok(mainStudent);

  // Kiểm tra trạng thái tài khoản liên kết từ vai trò Chuyên viên
  const accStatus = await apiCall(`/api/people/${mainStudent._id}/account-status`, {
    role: 'staff',
  });
  assert.equal(accStatus.status, 200);
  assert.ok(accStatus.json.data.account);
  assert.equal(accStatus.json.data.canManagePassword, true);

  // Trưởng khoa / Giảng viên / Sinh viên KHÔNG được phép gọi API đặt lại mật khẩu nhân sự (403)
  const deanForbidden = await apiCall(`/api/people/${mainStudent._id}/reset-account-password`, {
    method: 'POST',
    role: 'faculty_leader',
    body: { newPassword: 'HackerPassword123' },
  });
  assert.equal(deanForbidden.status, 403);

  // Chuyên viên đặt lại mật khẩu mới cho Sinh viên -> Sinh viên đăng nhập ngay bằng Mã SV + mật khẩu mới
  const staffResetStu = await apiCall(`/api/people/${mainStudent._id}/reset-account-password`, {
    method: 'POST',
    role: 'staff',
    body: { newPassword: 'SvHoTro@2026' },
  });
  assert.equal(staffResetStu.status, 200);
  assert.equal(staffResetStu.json.data.createdNewAccount, false);

  const stuLoginNew = await apiCall('/api/auth/login', {
    method: 'POST',
    body: { username: 'SV-CNTT-2026-001', password: 'SvHoTro@2026' },
  });
  assert.equal(stuLoginNew.status, 200);

  // Khôi phục lại mật khẩu chuẩn Vhb@12345 và cập nhật cookie test cho sinhvien
  await apiCall(`/api/people/${mainStudent._id}/reset-account-password`, {
    method: 'POST',
    role: 'admin',
    body: { newPassword: 'Vhb@12345' },
  });
  const stuRelogin = await apiCall('/api/auth/login', {
    method: 'POST',
    body: { username: 'SV-CNTT-2026-001', password: 'Vhb@12345' },
  });
  assert.equal(stuRelogin.status, 200);
  cookiesByRole.student = ((stuRelogin.setCookie || [])[0] || '').split(';')[0];

  // 3. Với Sinh viên trong danh sách 1.364 SV chưa từng có tài khoản User -> Chuyên viên đặt mật khẩu sẽ tự kích hoạt tài khoản mới (201)
  const manyStudents = await apiCall('/api/people?personType=student&page=2&limit=20', {
    role: 'staff',
  });
  const unprovisionedStu = manyStudents.json.data.find((p) => p.code !== 'SV-CNTT-2026-001');
  if (unprovisionedStu) {
    const provisionAndSetPw = await apiCall(
      `/api/people/${unprovisionedStu._id}/reset-account-password`,
      {
        method: 'POST',
        role: 'staff',
        body: { newPassword: 'SvMoiCap@2026' },
      }
    );
    assert.ok([200, 201].includes(provisionAndSetPw.status));
    const loginNewlyActivated = await apiCall('/api/auth/login', {
      method: 'POST',
      body: { username: unprovisionedStu.code, password: 'SvMoiCap@2026' },
    });
    assert.equal(loginNewlyActivated.status, 200);
    assert.equal(loginNewlyActivated.json.data.role, 'student');
  }

  // 4. Bảo vệ chống leo thang đặc quyền: Nếu một hồ sơ Person gắn với tài khoản Admin, Chuyên viên (staff) bị chặn 403 không được đổi mật khẩu Admin!
  const adminUser = await User.findOne({ username: 'admin', deletedAt: null });
  const tempAdminPersonRes = await apiCall('/api/people', {
    method: 'POST',
    role: 'admin',
    body: {
      personType: 'lecturer',
      code: 'GV-ADMIN-GUARD-999',
      fullName: 'Hồ sơ Liên kết Quản trị viên',
      email: 'dovankhoa091@gmail.com',
      isInternal: true,
      isActive: true,
    },
  });
  assert.equal(tempAdminPersonRes.status, 201);
  const adminLinkedPersonId = tempAdminPersonRes.json.data._id;
  assert.ok(adminUser);

  const staffTryResetAdmin = await apiCall(
    `/api/people/${adminLinkedPersonId}/reset-account-password`,
    {
      method: 'POST',
      role: 'staff',
      body: { newPassword: 'StaffHijack@123' },
    }
  );
  assert.equal(
    staffTryResetAdmin.status,
    403,
    'Chuyên viên tuyệt đối không được phép đổi mật khẩu của hồ sơ gắn với tài khoản Admin'
  );
});

test('[Black-Box 19] Cấu hình Tên miền Chính thức vhbiris.io.vn, Định danh VHB IRIS & CORS HTTPS', async () => {
  const healthRes = await apiCall('/api/health', {
    headers: { Origin: 'https://vhbiris.io.vn' },
  });
  assert.equal(healthRes.status, 200);
  assert.equal(healthRes.json.data.systemName, 'VHB IRIS');
  assert.equal(healthRes.json.data.domain, 'vhbiris.io.vn');
  assert.equal(healthRes.headers.get('access-control-allow-origin'), 'https://vhbiris.io.vn');
  assert.equal(healthRes.headers.get('access-control-allow-credentials'), 'true');

  const wwwHealthRes = await apiCall('/api/health', {
    headers: { Origin: 'https://www.vhbiris.io.vn' },
  });
  assert.equal(wwwHealthRes.status, 200);
  assert.equal(
    wwwHealthRes.headers.get('access-control-allow-origin'),
    'https://www.vhbiris.io.vn'
  );

  const pubCfg = await apiCall('/api/public-config');
  assert.equal(pubCfg.status, 200);
  assert.equal(pubCfg.json.data.systemName, 'VHB IRIS');
  assert.equal(pubCfg.json.data.publicBaseUrl, 'https://vhbiris.io.vn');
  assert.equal(pubCfg.json.data.publicDomain, 'vhbiris.io.vn');

  // Kiểm tra validate định dạng URL tên miền trong PUT /api/system/settings (Zod trả 422)
  const badUrlRes = await apiCall('/api/system/settings', {
    method: 'PUT',
    role: 'admin',
    body: { publicBaseUrl: 'ftp://khong-hop-le' },
  });
  assert.equal(badUrlRes.status, 422);

  const validSaveRes = await apiCall('/api/system/settings', {
    method: 'PUT',
    role: 'admin',
    body: {
      systemName: 'VHB IRIS',
      publicBaseUrl: 'https://vhbiris.io.vn',
    },
  });
  assert.equal(validSaveRes.status, 200);
  assert.equal(validSaveRes.json.data.systemName, 'VHB IRIS');
  assert.equal(validSaveRes.json.data.publicBaseUrl, 'https://vhbiris.io.vn');
});

test('[Black-Box 20] Trung tâm Email & Mẫu thư VHB IRIS: Xem trước 13 Mẫu thư, Thanh trượt Giới hạn True/False, Gửi thử & Phát Thông báo Toàn trường', async () => {
  // 1. Phân quyền chặt chẽ: Chuyên viên / Giảng viên không được truy cập Trung tâm Điều phối Email Hệ thống -> 403
  const forbiddenStaff = await apiCall('/api/system/email-templates', { role: 'staff' });
  assert.equal(forbiddenStaff.status, 403);

  // 2. Admin lấy danh mục 13 mẫu Email chuẩn hóa kèm trạng thái 12 thanh trượt True/False
  const catalogRes = await apiCall('/api/system/email-templates', { role: 'admin' });
  assert.equal(catalogRes.status, 200);
  assert.equal(catalogRes.json.data.templates.length, 13);
  assert.equal(typeof catalogRes.json.data.emailMasterEnabled, 'boolean');
  assert.equal(Object.keys(catalogRes.json.data.emailTriggers).length, 12);

  // 3. Xem trước trực tiếp biến thể mẫu thư (Ví dụ: Đơn duyệt chi bị từ chối -> tone 'rose')
  const previewRes = await apiCall('/api/system/email-templates/preview', {
    method: 'POST',
    role: 'admin',
    body: {
      templateKey: 'disbursement_review_result',
      variant: 'rejected',
    },
  });
  assert.equal(previewRes.status, 200);
  assert.equal(previewRes.json.data.tone, 'rose');
  assert.match(previewRes.json.data.html, /VHB IRIS/);

  // 4. Tắt thanh trượt 'deadline_reminder' = false -> Gọi API nhắc hạn nghiệm thu sẽ chặn gửi thư để tiết kiệm quota
  const toggleOffRes = await apiCall('/api/system/email-templates/triggers', {
    method: 'PATCH',
    role: 'admin',
    body: {
      emailMasterEnabled: true,
      emailTriggers: {
        deadline_reminder: false,
      },
      emailSignatureTitle: 'Phòng Quản lý Khoa học & Xuất bản – VHB IRIS',
    },
  });
  assert.equal(toggleOffRes.status, 200);
  assert.equal(toggleOffRes.json.data.emailTriggers.deadline_reminder, false);

  // Ngay cả khi thanh trượt đang TẮT, Admin bấm Gửi thử mẫu thư thủ công (`force: true`) vẫn hoạt động bình thường
  const sendTestRes = await apiCall('/api/system/email-templates/send-test', {
    method: 'POST',
    role: 'admin',
    body: {
      templateKey: 'deadline_reminder',
      variant: 'upcoming',
      to: 'dovankhoa091@gmail.com',
    },
  });
  assert.equal(sendTestRes.status, 200);
  assert.notEqual(sendTestRes.json.data.status, 'skipped_trigger_off');

  // Khôi phục lại thanh trượt 'deadline_reminder' = true & 'campus_announcement' = true
  const toggleOnRes = await apiCall('/api/system/email-templates/triggers', {
    method: 'PATCH',
    role: 'admin',
    body: {
      emailMasterEnabled: true,
      emailTriggers: {
        deadline_reminder: true,
        campus_announcement: true,
      },
    },
  });
  assert.equal(toggleOnRes.status, 200);
  assert.equal(toggleOnRes.json.data.emailTriggers.deadline_reminder, true);

  // 5. Trình Soạn & Phát Thông báo Đợt NCKH Toàn trường (kiểm tra đối tượng dryRun trước khi gửi thật)
  const dryRunBroadcast = await apiCall('/api/system/email-templates/broadcast', {
    method: 'POST',
    role: 'admin',
    body: {
      targetRoles: ['admin', 'lecturer'],
      tone: 'indigo',
      badgeText: 'Thông báo Mở cổng NCKH',
      subjectTitle: 'Thông báo Mở đợt Đăng ký Đề tài NCKH Năm học 2026–2027',
      windowName: 'Đợt 1 – Năm học 2026–2027',
      deadlineText: '17:00 ngày 30/09/2026',
      messageBody: 'Đề nghị Quý Thầy/Cô hoàn tất nộp thuyết minh trực tuyến trên hệ thống VHB IRIS đúng thời hạn.',
      maxRecipients: 15,
      dryRun: true,
    },
  });
  assert.equal(dryRunBroadcast.status, 200);
  assert.equal(dryRunBroadcast.json.data.dryRun, true);
  assert.ok(dryRunBroadcast.json.data.validEmailCount >= 1);

  const realBroadcast = await apiCall('/api/system/email-templates/broadcast', {
    method: 'POST',
    role: 'admin',
    body: {
      targetRoles: ['admin'],
      tone: 'emerald',
      subjectTitle: 'Thông báo Vận hành Trung tâm Email VHB IRIS',
      messageBody: 'Hệ thống biểu mẫu Email VHB IRIS đã sẵn sàng phục vụ điều hành.',
      maxRecipients: 5,
      dryRun: false,
    },
  });
  assert.equal(realBroadcast.status, 200);
  assert.ok(realBroadcast.json.data.totalSentOrQueued >= 1);
});
