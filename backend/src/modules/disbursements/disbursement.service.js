import mongoose from 'mongoose';
import { ApiError } from '../../shared/utils/apiResponse.js';
import { normalizeVietnamese } from '../../shared/utils/vietnamese.js';
import { Unit } from '../catalogs/unit.model.js';
import { Project } from '../projects/project.model.js';
import { StudentProject } from '../student-projects/studentProject.model.js';
import { User } from '../system/user.model.js';
import { Disbursement } from './disbursement.model.js';

/**
 * Tính toán thuần (pure function) trạng thái giải ngân tổng hợp của một Đề tài dựa trên danh sách các đợt chi trả.
 */
export function computeDisbursementTotals(items = [], projectBudget = 0) {
  const safeBudget = Math.max(0, Number(projectBudget) || 0);
  let disbursedAmount = 0; // Đã xuất chi (cho_xac_nhan + da_chi_tra)
  let confirmedDisbursedAmount = 0; // Đã hoàn tất xác nhận 2 phía (da_chi_tra)
  let pendingDisbursementAmount = 0; // Đang chờ duyệt / đã duyệt chờ chi (cho_duyet + da_duyet)
  let disbursementCount = 0;
  let pendingConfirmCount = 0;
  let pendingApprovalCount = 0;

  for (const item of items) {
    if (!item || item.deletedAt || item.status === 'tu_choi') continue;
    const amt = Math.max(0, Number(item.amount) || 0);
    disbursementCount += 1;

    if (item.status === 'da_chi_tra') {
      disbursedAmount += amt;
      confirmedDisbursedAmount += amt;
    } else if (item.status === 'cho_xac_nhan') {
      disbursedAmount += amt;
      pendingConfirmCount += 1;
    } else if (item.status === 'cho_duyet' || item.status === 'da_duyet') {
      pendingDisbursementAmount += amt;
      pendingApprovalCount += 1;
    }
  }

  let paymentStatus = 'chua_chi';
  if (safeBudget <= 0 && disbursedAmount <= 0 && pendingDisbursementAmount <= 0) {
    paymentStatus = 'khong_kinh_phi';
  } else if (pendingConfirmCount > 0) {
    paymentStatus = 'cho_xac_nhan';
  } else if (safeBudget > 0 && confirmedDisbursedAmount >= safeBudget) {
    paymentStatus = 'da_chi_du';
  } else if (disbursedAmount > 0) {
    paymentStatus = 'dang_giai_ngan';
  } else if (pendingApprovalCount > 0) {
    paymentStatus = 'cho_duyet_chi';
  }

  const remainingToCommit = Math.max(0, safeBudget - disbursedAmount - pendingDisbursementAmount);
  const remainingUnpaid = Math.max(0, safeBudget - disbursedAmount);
  const disbursedPercent =
    safeBudget > 0 ? Math.min(100, Math.round((disbursedAmount / safeBudget) * 1000) / 10) : 0;

  return {
    disbursedAmount,
    confirmedDisbursedAmount,
    pendingDisbursementAmount,
    disbursementCount,
    pendingConfirmCount,
    paymentStatus,
    remainingToCommit,
    remainingUnpaid,
    disbursedPercent,
  };
}

/**
 * Kiểm tra không cho phép lập hoặc duyệt đơn vượt quá Tổng kinh phí được duyệt của đề tài.
 */
export function assertWithinProjectBudget({
  projectBudget = 0,
  committedAmount = 0,
  requestedAmount = 0,
}) {
  const budget = Math.max(0, Number(projectBudget) || 0);
  const committed = Math.max(0, Number(committedAmount) || 0);
  const reqAmt = Math.max(0, Number(requestedAmount) || 0);

  if (budget <= 0) {
    throw new ApiError(
      400,
      'Đề tài này hiện chưa được cấp kinh phí duyệt (0 VNĐ). Vui lòng cập nhật Kinh phí duyệt của đề tài trước khi lập đợt chi trả.'
    );
  }
  if (reqAmt <= 0) {
    throw new ApiError(400, 'Số tiền đề xuất chi trả phải lớn hơn 0 VNĐ.');
  }
  const available = Math.max(0, budget - committed);
  if (reqAmt > available) {
    throw new ApiError(
      400,
      `Số tiền đợt này (${reqAmt.toLocaleString('vi-VN')} đ) vượt quá hạn mức kinh phí còn lại của đề tài (${available.toLocaleString('vi-VN')} đ / Tổng duyệt ${budget.toLocaleString('vi-VN')} đ).`
    );
  }
  return {
    availableAfter: available - reqAmt,
    percentOfBudget: Math.round((reqAmt / budget) * 10000) / 100,
  };
}

export function getTargetProjectModel(refModule) {
  return refModule === 'M05' ? StudentProject : Project;
}

export function extractProjectParticipants(projectDoc, refModule = 'M04') {
  const members = Array.isArray(projectDoc?.members) ? projectDoc.members : [];
  const supervisors =
    refModule === 'M05' && Array.isArray(projectDoc?.supervisors) ? projectDoc.supervisors : [];
  const leader = members.find((m) => m.role === 'chu_nhiem') || members[0] || supervisors[0] || null;

  const participantPersonIds = [];
  const seen = new Set();
  for (const person of [...members, ...supervisors]) {
    if (person?.personId && mongoose.Types.ObjectId.isValid(person.personId)) {
      const s = String(person.personId);
      if (!seen.has(s)) {
        seen.add(s);
        participantPersonIds.push(new mongoose.Types.ObjectId(s));
      }
    }
  }

  return {
    leader,
    participantPersonIds,
    recipientPersonId:
      leader?.personId && mongoose.Types.ObjectId.isValid(leader.personId)
        ? new mongoose.Types.ObjectId(leader.personId)
        : null,
    recipientName: leader?.fullName || 'Chủ nhiệm đề tài',
    recipientRoleLabel:
      refModule === 'M05' ? 'Sinh viên Chủ nhiệm đề tài' : 'Chủ nhiệm đề tài KHCN',
  };
}

/**
 * Đồng bộ lại số tiền Đã chi trả, Đã xác nhận 2 phía, Đang chờ duyệt và Trạng thái giải ngân lên bản ghi Đề tài gốc.
 */
export async function syncProjectDisbursementSummary(refModule, projectId) {
  if (!projectId || !mongoose.Types.ObjectId.isValid(projectId)) return null;
  const TargetModel = getTargetProjectModel(refModule);
  const pid = new mongoose.Types.ObjectId(projectId);

  const [projectDoc, rows] = await Promise.all([
    TargetModel.findById(pid).select('budget').lean(),
    Disbursement.find({ deletedAt: null, refModule, projectId: pid })
      .select('amount status deletedAt')
      .lean(),
  ]);

  if (!projectDoc) return null;

  const summary = computeDisbursementTotals(rows, projectDoc.budget);
  // Dùng collection.updateOne để cập nhật các trường tổng hợp tài chính dẫn xuất mà KHÔNG làm thay đổi mốc `updatedAt` nghiệp vụ của hồ sơ Đề tài (tránh gây lỗi 409 Conflict giả tạo khi người dùng đang mở song song form chỉnh sửa Đề tài)
  await TargetModel.collection.updateOne(
    { _id: pid },
    {
      $set: {
        disbursedAmount: summary.disbursedAmount,
        confirmedDisbursedAmount: summary.confirmedDisbursedAmount,
        pendingDisbursementAmount: summary.pendingDisbursementAmount,
        disbursementCount: summary.disbursementCount,
        pendingConfirmCount: summary.pendingConfirmCount,
        paymentStatus: summary.paymentStatus,
      },
    }
  );

  return summary;
}

/**
 * Khởi tạo dữ liệu mẫu Giải ngân theo Đợt (Confirm 2 phía) cho các đề tài có sẵn & đồng bộ trạng thái giải ngân.
 */
export async function ensureInitialDisbursementsSeeded() {
  const existingCount = await Disbursement.countDocuments();
  if (existingCount === 0) {
    const [adminUser, staffUser, units, projects, studentProjects] = await Promise.all([
      User.findOne({ username: 'admin', deletedAt: null }).lean(),
      User.findOne({ username: 'chuyenvien', deletedAt: null }).lean(),
      Unit.find({ deletedAt: null }).select('_id code name').lean(),
      Project.find({ deletedAt: null, budget: { $gt: 0 } }).sort({ createdAt: 1 }).lean(),
      StudentProject.find({ deletedAt: null, budget: { $gt: 0 } }).sort({ createdAt: 1 }).lean(),
    ]);

    const unitMap = new Map(units.map((u) => [String(u._id), u]));
    const staffActor = staffUser || adminUser;
    const adminActor = adminUser || staffUser;
    const seedDocs = [];

    // 1. Đề tài đã nghiệm thu (VD: DT-CNTT-2026-001 – 65.000.000đ): Đã giải ngân & xác nhận đủ 2 phía 2 đợt (100%)
    const completedProj = projects.find((p) => p.status === 'da_nghiem_thu') || projects[0];
    if (completedProj && completedProj.budget > 0) {
      const unit = completedProj.unitId ? unitMap.get(String(completedProj.unitId)) : null;
      const part = extractProjectParticipants(completedProj, 'M04');
      const d1Amt = Math.round(completedProj.budget * 0.4);
      const d2Amt = completedProj.budget - d1Amt;

      seedDocs.push(
        {
          requestCode: `GN-${completedProj.code}-D1`,
          refModule: 'M04',
          projectId: completedProj._id,
          projectCode: completedProj.code,
          projectTitle: completedProj.titleVi,
          projectTitleNormalized: normalizeVietnamese(completedProj.titleVi),
          projectBudgetSnapshot: completedProj.budget,
          academicYear: completedProj.academicYear || '2026-2027',
          unitId: completedProj.unitId || null,
          unitCode: unit?.code || '',
          unitName: unit?.name || '',
          participantPersonIds: part.participantPersonIds,
          installmentNo: 1,
          installmentLabel: 'Đợt 1 – Tạm ứng triển khai đề tài (40%)',
          percentOfBudget: 40,
          amount: d1Amt,
          proposalNote: 'Giải ngân đợt 1 (40% kinh phí) sau khi phê duyệt thuyết minh đề tài.',
          paymentMethod: 'chuyen_khoan',
          voucherNo: 'UNC-VHB-2026-041',
          recipientPersonId: part.recipientPersonId,
          recipientName: part.recipientName,
          recipientNameNormalized: normalizeVietnamese(part.recipientName),
          recipientRoleLabel: part.recipientRoleLabel,
          status: 'da_chi_tra',
          proposedByName: staffActor?.fullName || 'Chuyên viên QLKH&XB',
          proposedByRole: 'staff',
          approvedBy: adminActor?._id || null,
          approvedByName: adminActor?.fullName || 'Quản trị viên Hệ thống VHB',
          approvedAt: new Date('2026-03-15T09:00:00Z'),
          staffDisbursedBy: staffActor?._id || null,
          staffDisbursedByName: staffActor?.fullName || 'Chuyên viên QLKH&XB',
          staffDisbursedAt: new Date('2026-03-16T10:15:00Z'),
          recipientConfirmedAt: new Date('2026-03-17T08:30:00Z'),
          recipientConfirmedByName: part.recipientName,
          recipientConfirmedAmount: d1Amt,
          recipientNote: 'Đã nhận đủ kinh phí tạm ứng Đợt 1 qua chuyển khoản ngân hàng.',
          createdBy: staffActor?._id || null,
          updatedBy: adminActor?._id || null,
        },
        {
          requestCode: `GN-${completedProj.code}-D2`,
          refModule: 'M04',
          projectId: completedProj._id,
          projectCode: completedProj.code,
          projectTitle: completedProj.titleVi,
          projectTitleNormalized: normalizeVietnamese(completedProj.titleVi),
          projectBudgetSnapshot: completedProj.budget,
          academicYear: completedProj.academicYear || '2026-2027',
          unitId: completedProj.unitId || null,
          unitCode: unit?.code || '',
          unitName: unit?.name || '',
          participantPersonIds: part.participantPersonIds,
          installmentNo: 2,
          installmentLabel: 'Đợt 2 – Quyết toán nghiệm thu đề tài (60%)',
          percentOfBudget: 60,
          amount: d2Amt,
          proposalNote: 'Tất toán 60% kinh phí còn lại sau biên bản Hội đồng nghiệm thu Xuất sắc.',
          paymentMethod: 'chuyen_khoan',
          voucherNo: 'UNC-VHB-2026-189',
          recipientPersonId: part.recipientPersonId,
          recipientName: part.recipientName,
          recipientNameNormalized: normalizeVietnamese(part.recipientName),
          recipientRoleLabel: part.recipientRoleLabel,
          status: 'da_chi_tra',
          proposedByName: staffActor?.fullName || 'Chuyên viên QLKH&XB',
          proposedByRole: 'staff',
          approvedBy: adminActor?._id || null,
          approvedByName: adminActor?.fullName || 'Quản trị viên Hệ thống VHB',
          approvedAt: new Date('2026-12-21T09:00:00Z'),
          staffDisbursedBy: staffActor?._id || null,
          staffDisbursedByName: staffActor?.fullName || 'Chuyên viên QLKH&XB',
          staffDisbursedAt: new Date('2026-12-22T14:00:00Z'),
          recipientConfirmedAt: new Date('2026-12-23T09:20:00Z'),
          recipientConfirmedByName: part.recipientName,
          recipientConfirmedAmount: d2Amt,
          recipientNote: 'Đã nhận đủ kinh phí quyết toán nghiệm thu Đợt 2.',
          createdBy: staffActor?._id || null,
          updatedBy: adminActor?._id || null,
        }
      );
    }

    // 2. Đề tài đang thực hiện (VD: DT-KTQT-2026-002 – 35.000.000đ): Đợt 1 (20% = 7.000.000đ) đã giải ngân chờ GV xác nhận + Đợt 2 (30% = 10.500.000đ) đang chờ duyệt
    const activeProj = projects.find((p) => p._id && String(p._id) !== String(completedProj?._id));
    if (activeProj && activeProj.budget > 0) {
      const unit = activeProj.unitId ? unitMap.get(String(activeProj.unitId)) : null;
      const part = extractProjectParticipants(activeProj, 'M04');
      const d1Amt = Math.round(activeProj.budget * 0.2);
      const d2Amt = Math.round(activeProj.budget * 0.3);

      seedDocs.push(
        {
          requestCode: `GN-${activeProj.code}-D1`,
          refModule: 'M04',
          projectId: activeProj._id,
          projectCode: activeProj.code,
          projectTitle: activeProj.titleVi,
          projectTitleNormalized: normalizeVietnamese(activeProj.titleVi),
          projectBudgetSnapshot: activeProj.budget,
          academicYear: activeProj.academicYear || '2026-2027',
          unitId: activeProj.unitId || null,
          unitCode: unit?.code || '',
          unitName: unit?.name || '',
          participantPersonIds: part.participantPersonIds,
          installmentNo: 1,
          installmentLabel: 'Đợt 1 – Giải ngân mở đề tài (20%)',
          percentOfBudget: 20,
          amount: d1Amt,
          proposalNote:
            'Phòng QLKH&XB đề xuất giải ngân Đợt 1 (20% tổng kinh phí duyệt) để nhóm nghiên cứu triển khai khảo sát thực địa.',
          paymentMethod: 'chuyen_khoan',
          voucherNo: 'UNC-VHB-2026-204',
          recipientPersonId: part.recipientPersonId,
          recipientName: part.recipientName,
          recipientNameNormalized: normalizeVietnamese(part.recipientName),
          recipientRoleLabel: part.recipientRoleLabel,
          status: 'cho_xac_nhan',
          proposedByName: staffActor?.fullName || 'Chuyên viên QLKH&XB',
          proposedByRole: 'staff',
          approvedBy: adminActor?._id || null,
          approvedByName: adminActor?.fullName || 'Quản trị viên Hệ thống VHB',
          approvedAt: new Date('2026-12-26T08:30:00Z'),
          staffDisbursedBy: staffActor?._id || null,
          staffDisbursedByName: staffActor?.fullName || 'Chuyên viên QLKH&XB',
          staffDisbursedAt: new Date('2026-12-27T10:00:00Z'),
          createdBy: staffActor?._id || null,
          updatedBy: staffActor?._id || null,
        },
        {
          requestCode: `GN-${activeProj.code}-D2`,
          refModule: 'M04',
          projectId: activeProj._id,
          projectCode: activeProj.code,
          projectTitle: activeProj.titleVi,
          projectTitleNormalized: normalizeVietnamese(activeProj.titleVi),
          projectBudgetSnapshot: activeProj.budget,
          academicYear: activeProj.academicYear || '2026-2027',
          unitId: activeProj.unitId || null,
          unitCode: unit?.code || '',
          unitName: unit?.name || '',
          participantPersonIds: part.participantPersonIds,
          installmentNo: 2,
          installmentLabel: 'Đợt 2 – Kinh phí báo cáo giữa kỳ (30%)',
          percentOfBudget: 30,
          amount: d2Amt,
          proposalNote: 'Đề xuất tạm ứng Đợt 2 (30%) phục vụ hội thảo chuyên đề và xử lý số liệu.',
          paymentMethod: 'chuyen_khoan',
          recipientPersonId: part.recipientPersonId,
          recipientName: part.recipientName,
          recipientNameNormalized: normalizeVietnamese(part.recipientName),
          recipientRoleLabel: part.recipientRoleLabel,
          status: 'cho_duyet',
          proposedByName: staffActor?.fullName || 'Chuyên viên QLKH&XB',
          proposedByRole: 'staff',
          createdBy: staffActor?._id || null,
          updatedBy: staffActor?._id || null,
        }
      );
    }

    // 3. Đề tài NCKH Sinh viên (M05): Đợt 1 (30%) đã chuyển tiền chờ Sinh viên xác nhận 2 phía
    const stuProj = studentProjects[0];
    if (stuProj && stuProj.budget > 0) {
      const unit = stuProj.unitId ? unitMap.get(String(stuProj.unitId)) : null;
      const part = extractProjectParticipants(stuProj, 'M05');
      const d1Amt = Math.round(stuProj.budget * 0.3);

      seedDocs.push({
        requestCode: `GN-${stuProj.code}-D1`,
        refModule: 'M05',
        projectId: stuProj._id,
        projectCode: stuProj.code,
        projectTitle: stuProj.titleVi,
        projectTitleNormalized: normalizeVietnamese(stuProj.titleVi),
        projectBudgetSnapshot: stuProj.budget,
        academicYear: stuProj.academicYear || '2026-2027',
        unitId: stuProj.unitId || null,
        unitCode: unit?.code || '',
        unitName: unit?.name || '',
        participantPersonIds: part.participantPersonIds,
        installmentNo: 1,
        installmentLabel: 'Đợt 1 – Hỗ trợ kinh phí nghiên cứu SV (30%)',
        percentOfBudget: 30,
        amount: d1Amt,
        proposalNote:
          'Giải ngân Đợt 1 (30% kinh phí hỗ trợ NCKH Sinh viên) cho nhóm sinh viên chủ nhiệm đề tài.',
        paymentMethod: 'chuyen_khoan',
        voucherNo: 'UNC-SV-2026-018',
        recipientPersonId: part.recipientPersonId,
        recipientName: part.recipientName,
        recipientNameNormalized: normalizeVietnamese(part.recipientName),
        recipientRoleLabel: part.recipientRoleLabel,
        status: 'cho_xac_nhan',
        proposedByName: staffActor?.fullName || 'Chuyên viên QLKH&XB',
        proposedByRole: 'staff',
        approvedBy: adminActor?._id || null,
        approvedByName: adminActor?.fullName || 'Quản trị viên Hệ thống VHB',
        approvedAt: new Date('2026-12-28T09:00:00Z'),
        staffDisbursedBy: staffActor?._id || null,
        staffDisbursedByName: staffActor?.fullName || 'Chuyên viên QLKH&XB',
        staffDisbursedAt: new Date('2026-12-28T14:30:00Z'),
        createdBy: staffActor?._id || null,
        updatedBy: staffActor?._id || null,
      });
    }

    if (seedDocs.length > 0) {
      await Disbursement.insertMany(seedDocs);
    }
  }

  // Đồng bộ toàn bộ trạng thái paymentStatus & disbursedAmount trên tất cả đề tài M04, M05
  const [allM04, allM05] = await Promise.all([
    Project.find({ deletedAt: null }).select('_id').lean(),
    StudentProject.find({ deletedAt: null }).select('_id').lean(),
  ]);

  await Promise.all([
    ...allM04.map((p) => syncProjectDisbursementSummary('M04', p._id)),
    ...allM05.map((sp) => syncProjectDisbursementSummary('M05', sp._id)),
  ]);
}
