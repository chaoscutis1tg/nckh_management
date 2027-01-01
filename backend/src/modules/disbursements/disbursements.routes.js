import mongoose from 'mongoose';
import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS, ROLES } from '../../config/permissions.js';
import { BaseRepository } from '../../shared/base/base.repository.js';
import { requireAuth, requirePermission } from '../../shared/middlewares/auth.middleware.js';
import { assertProjectEligibleForDisbursement } from '../../shared/services/lifecycle.service.js';
import { validate } from '../../shared/middlewares/validate.middleware.js';
import { ApiError, sendSuccess } from '../../shared/utils/apiResponse.js';
import { asyncHandler } from '../../shared/utils/asyncHandler.js';
import { buildExcelBuffer } from '../../shared/utils/excel.service.js';
import { isUserParticipantOnRecord } from '../../shared/utils/scopeFilter.js';
import { Unit } from '../catalogs/unit.model.js';
import { recordAudit } from '../system/auditLog.service.js';
import {
  notifyDisbursementDisbursedPhase1,
  notifyDisbursementDiscrepancy,
  notifyDisbursementReviewResult,
} from '../system/emailWorkflowNotifications.js';
import {
  Disbursement,
  DISBURSEMENT_MODULES,
  DISBURSEMENT_STATUSES,
  PAYMENT_METHODS,
} from './disbursement.model.js';
import {
  assertWithinProjectBudget,
  computeDisbursementTotals,
  extractProjectParticipants,
  getTargetProjectModel,
  syncProjectDisbursementSummary,
} from './disbursement.service.js';

const router = Router();

const disbursementRepo = new BaseRepository(Disbursement, {
  defaultSearchFields: [
    'requestCode',
    'projectCode',
    'projectTitleNormalized',
    'recipientNameNormalized',
    'voucherNo',
  ],
  scopeConfig: {
    unitField: 'unitId',
    personIdFields: ['participantPersonIds', 'recipientPersonId'],
    normalizedNameFields: ['recipientNameNormalized'],
  },
});

const createBodySchema = z.object({
  refModule: z.enum(DISBURSEMENT_MODULES).default('M04'),
  projectId: z.string().trim().min(1, 'Vui lòng chọn đề tài cần lập đợt chi trả'),
  installmentNo: z.coerce.number().int().min(1).max(20).optional(),
  installmentLabel: z.string().trim().min(3, 'Vui lòng nhập tên đợt chi trả (VD: Đợt 1 – Tạm ứng 20%)'),
  amount: z.coerce.number().min(1000, 'Số tiền đề xuất tối thiểu 1.000 VNĐ'),
  proposalNote: z.string().trim().optional().default(''),
  paymentMethod: z.enum(PAYMENT_METHODS).optional().default('chuyen_khoan'),
  voucherNo: z.string().trim().optional().default(''),
  evidenceUrl: z.string().trim().optional().default(''),
  // Dành cho Chuyên viên / Admin: có thể duyệt & phát lệnh giải ngân ngay để GV/SV lên xác nhận
  dispatchImmediately: z.boolean().optional().default(false),
});

const disburseActionSchema = z.object({
  paymentMethod: z.enum(PAYMENT_METHODS).optional(),
  voucherNo: z.string().trim().optional().default(''),
  evidenceUrl: z.string().trim().optional().default(''),
  proposalNote: z.string().trim().optional(),
});

const confirmReceiptSchema = z.object({
  confirmedAmount: z.coerce.number().min(0, 'Số tiền xác nhận không hợp lệ'),
  recipientNote: z.string().trim().optional().default(''),
});

const reportIssueSchema = z.object({
  issueNote: z
    .string()
    .trim()
    .min(5, 'Vui lòng mô tả rõ lý do chưa nhận được hoặc số tiền chênh lệch'),
});

const rejectSchema = z.object({
  rejectionReason: z.string().trim().min(4, 'Vui lòng nhập lý do từ chối / yêu cầu bổ sung'),
});

const DISBURSEMENT_STATUS_LABELS = {
  cho_duyet: 'Chờ duyệt đơn',
  da_duyet: 'Đã duyệt – Chờ chi',
  cho_xac_nhan: 'Đã chi – Chờ GV/SV xác nhận',
  da_chi_tra: 'Đã chi trả (Xác nhận 2 phía)',
  tu_choi: 'Từ chối / Bổ sung',
};

const PAYMENT_METHOD_LABELS = {
  chuyen_khoan: 'Chuyển khoản',
  tien_mat: 'Tiền mặt',
  kho_bac: 'Kho bạc Nhà nước',
};

function buildDisbursementFacultyGuard(user) {
  if (!user || user.role === ROLES.ADMIN || user.role === ROLES.STAFF || user.role === ROLES.FACULTY_LEADER) {
    return [];
  }
  // Giảng viên & Sinh viên: khóa cứng chỉ thấy đơn giải ngân thuộc Khoa của mình VÀ mình trực tiếp tham gia
  if (user.unitId && mongoose.Types.ObjectId.isValid(user.unitId)) {
    return [{ unitId: new mongoose.Types.ObjectId(user.unitId) }];
  }
  return [{ _id: null }];
}

// ==================== 0. XUẤT SỔ EXCEL GIẢI NGÂN CHUẨN NĐ 30/2020 (UC10) ====================

router.get(
  '/excel/export',
  requireAuth,
  requirePermission(PERMISSIONS.REPORTS_EXPORT),
  asyncHandler(async (req, res) => {
    const { keyword, refModule, status, unitId, academicYear } = req.query;
    const filters = {};
    if (refModule && DISBURSEMENT_MODULES.includes(refModule)) filters.refModule = refModule;
    if (status && DISBURSEMENT_STATUSES.includes(status)) filters.status = status;
    if (unitId && mongoose.Types.ObjectId.isValid(unitId)) {
      filters.unitId = new mongoose.Types.ObjectId(unitId);
    }
    if (academicYear) filters.academicYear = academicYear;

    const query = disbursementRepo.buildScopedQuery({
      filters,
      keyword,
      user: req.user,
      extraClauses: buildDisbursementFacultyGuard(req.user),
    });

    const docs = await Disbursement.find(query)
      .sort({ createdAt: -1, installmentNo: 1 })
      .lean();

    const columns = [
      { key: 'requestCode', header: 'Mã phiếu giải ngân', width: 22 },
      { key: 'projectCode', header: 'Mã đề tài', width: 20 },
      { key: 'projectTitle', header: 'Tên đề tài KHCN / NCKH SV', width: 42 },
      { key: 'unitName', header: 'Đơn vị / Khoa', width: 26 },
      { key: 'installmentLabel', header: 'Đợt chi trả', width: 28 },
      { key: 'recipientName', header: 'Người thụ hưởng', width: 24 },
      { key: 'paymentMethod', header: 'Hình thức chi', width: 18 },
      { key: 'voucherNo', header: 'Số chứng từ / UNC', width: 20 },
      { key: 'statusLabel', header: 'Trạng thái đối soát', width: 28 },
      { key: 'amount', header: 'Kinh phí đợt chi (VNĐ)', width: 22 },
    ];

    const rows = docs.map((d) => ({
      requestCode: d.requestCode,
      projectCode: d.projectCode,
      projectTitle: d.projectTitle,
      unitName: d.unitName || '—',
      installmentLabel: d.installmentLabel,
      recipientName: d.recipientName || '—',
      paymentMethod: PAYMENT_METHOD_LABELS[d.paymentMethod] || d.paymentMethod,
      voucherNo: d.voucherNo || '—',
      statusLabel: DISBURSEMENT_STATUS_LABELS[d.status] || d.status,
      amount: Number(d.amount) || 0,
    }));

    const modTitle =
      refModule === 'M05'
        ? 'BÁO CÁO TỔNG HỢP ĐƠN DUYỆT CHI VÀ GIẢI NGÂN KINH PHÍ NCKH SINH VIÊN'
        : 'BÁO CÁO TỔNG HỢP ĐƠN DUYỆT CHI VÀ GIẢI NGÂN KINH PHÍ ĐỀ TÀI KHCN';

    const buffer = await buildExcelBuffer({
      sheetName: 'SoGiaiNgan_NCKH_VHB',
      reportTitle: modTitle,
      reporterName: req.user?.fullName || '',
      columns,
      rows,
    });

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="So_Giai_Ngan_${refModule || 'NCKH'}_VHB.xlsx"`
    );
    return res.send(buffer);
  })
);

// ==================== 1. DANH SÁCH & THỐNG KÊ ĐƠN DUYỆT CHI PHÍ ====================

router.get(
  '/',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_VIEW),
  asyncHandler(async (req, res) => {
    const {
      page,
      limit,
      keyword,
      refModule,
      projectId,
      status,
      unitId,
      academicYear,
      sortBy,
      includeDeleted,
    } = req.query;

    const filters = {};
    if (refModule && DISBURSEMENT_MODULES.includes(refModule)) filters.refModule = refModule;
    if (projectId && mongoose.Types.ObjectId.isValid(projectId)) {
      filters.projectId = new mongoose.Types.ObjectId(projectId);
    }
    if (status && DISBURSEMENT_STATUSES.includes(status)) filters.status = status;
    if (unitId && mongoose.Types.ObjectId.isValid(unitId)) {
      filters.unitId = new mongoose.Types.ObjectId(unitId);
    }
    if (academicYear) filters.academicYear = academicYear;

    const extraClauses = buildDisbursementFacultyGuard(req.user);
    const scopedMatch = disbursementRepo.buildScopedQuery({
      filters,
      keyword,
      includeDeleted: includeDeleted === 'true',
      user: req.user,
      extraClauses,
    });

    const [result, [overviewAgg]] = await Promise.all([
      disbursementRepo.paginate({
        page,
        limit,
        keyword,
        filters,
        sort: { createdAt: -1, installmentNo: -1 },
        sortBy,
        includeDeleted: includeDeleted === 'true',
        user: req.user,
        extraClauses,
      }),
      Disbursement.aggregate([
        { $match: { ...scopedMatch, deletedAt: null } },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            sumAmount: { $sum: '$amount' },
          },
        },
      ]),
    ]);

    // Tổng hợp nhanh toàn bộ các trạng thái theo đúng bộ lọc phạm vi hiện tại (trừ filter status để luôn thấy badge từng nhóm)
    const baseScopeWithoutStatus = disbursementRepo.buildScopedQuery({
      filters: {
        ...(filters.refModule ? { refModule: filters.refModule } : {}),
        ...(filters.projectId ? { projectId: filters.projectId } : {}),
        ...(filters.unitId ? { unitId: filters.unitId } : {}),
        ...(filters.academicYear ? { academicYear: filters.academicYear } : {}),
      },
      user: req.user,
      extraClauses,
    });

    const statusBuckets = await Disbursement.aggregate([
      { $match: { ...baseScopeWithoutStatus, deletedAt: null } },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalAmount: { $sum: '$amount' },
        },
      },
    ]);

    const overview = {
      choDuyetCount: 0,
      choDuyetAmount: 0,
      daDuyetCount: 0,
      daDuyetAmount: 0,
      choXacNhanCount: 0,
      choXacNhanAmount: 0,
      daChiTraCount: 0,
      daChiTraAmount: 0,
      tuChoiCount: 0,
    };

    for (const b of statusBuckets) {
      if (b._id === 'cho_duyet') {
        overview.choDuyetCount = b.count;
        overview.choDuyetAmount = b.totalAmount;
      } else if (b._id === 'da_duyet') {
        overview.daDuyetCount = b.count;
        overview.daDuyetAmount = b.totalAmount;
      } else if (b._id === 'cho_xac_nhan') {
        overview.choXacNhanCount = b.count;
        overview.choXacNhanAmount = b.totalAmount;
      } else if (b._id === 'da_chi_tra') {
        overview.daChiTraCount = b.count;
        overview.daChiTraAmount = b.totalAmount;
      } else if (b._id === 'tu_choi') {
        overview.tuChoiCount = b.count;
      }
    }

    // Ẩn maskRecordForUser không ảnh hưởng Disbursement vì người dùng chỉ thấy đơn trong phạm vi cho phép
    void overviewAgg;

    sendSuccess(res, {
      data: result.items,
      meta: {
        ...result.meta,
        overview,
      },
    });
  })
);

// ==================== 2. LẬP ĐƠN / ĐỀ XUẤT ĐỢT CHI TRẢ MỚI ====================

router.post(
  '/',
  requireAuth,
  validate({ body: createBodySchema }),
  asyncHandler(async (req, res) => {
    const {
      refModule,
      projectId,
      installmentNo,
      installmentLabel,
      amount,
      proposalNote,
      paymentMethod,
      voucherNo,
      evidenceUrl,
      dispatchImmediately,
    } = req.body;

    if (!mongoose.Types.ObjectId.isValid(projectId)) {
      throw new ApiError(400, 'Mã định danh đề tài không hợp lệ.');
    }

    const TargetModel = getTargetProjectModel(refModule);
    const projectDoc = await TargetModel.findOne({ _id: projectId, deletedAt: null }).lean();
    if (!projectDoc) {
      throw new ApiError(404, 'Không tìm thấy hồ sơ đề tài cần lập đơn chi trả.');
    }
    assertProjectEligibleForDisbursement(projectDoc);

    const isStaffOrAdmin =
      req.user.role === ROLES.ADMIN || req.user.role === ROLES.STAFF;
    const isProjectParticipant = isUserParticipantOnRecord(projectDoc, req.user);

    if (!isStaffOrAdmin && !isProjectParticipant) {
      throw new ApiError(
        403,
        'Bạn chỉ được phép lập đơn đề nghị giải ngân cho đề tài mà bạn trực tiếp tham gia.'
      );
    }

    const existingRows = await Disbursement.find({
      deletedAt: null,
      refModule,
      projectId: projectDoc._id,
    }).lean();

    const currentSummary = computeDisbursementTotals(existingRows, projectDoc.budget);
    const committedSoFar =
      currentSummary.disbursedAmount + currentSummary.pendingDisbursementAmount;

    const { percentOfBudget } = assertWithinProjectBudget({
      projectBudget: projectDoc.budget,
      committedAmount: committedSoFar,
      requestedAmount: amount,
    });

    const activeCount = existingRows.filter((r) => r.status !== 'tu_choi').length;
    const nextInstallmentNo = installmentNo || activeCount + 1;

    // Sinh mã phiếu giải ngân duy nhất: GN-<PROJECT_CODE>-D<N> (thêm hậu tố nếu đợt cũ từng bị từ chối/xóa)
    let candidateCode = `GN-${projectDoc.code}-D${nextInstallmentNo}`;
    const collision = await Disbursement.exists({ requestCode: candidateCode });
    if (collision) {
      const totalEver = await Disbursement.countDocuments({
        refModule,
        projectId: projectDoc._id,
      });
      candidateCode = `GN-${projectDoc.code}-D${nextInstallmentNo}-${totalEver + 1}`;
    }

    const unitDoc = projectDoc.unitId
      ? await Unit.findById(projectDoc.unitId).select('code name').lean()
      : null;
    const part = extractProjectParticipants(projectDoc, refModule);

    const canDispatchNow = isStaffOrAdmin && Boolean(dispatchImmediately);
    const now = new Date();

    const created = await Disbursement.create({
      requestCode: candidateCode,
      refModule,
      projectId: projectDoc._id,
      projectCode: projectDoc.code,
      projectTitle: projectDoc.titleVi,
      projectBudgetSnapshot: projectDoc.budget,
      academicYear: projectDoc.academicYear || '2026-2027',
      unitId: projectDoc.unitId || null,
      unitCode: unitDoc?.code || '',
      unitName: unitDoc?.name || '',
      participantPersonIds: part.participantPersonIds,
      installmentNo: nextInstallmentNo,
      installmentLabel,
      percentOfBudget,
      amount,
      proposalNote,
      paymentMethod,
      voucherNo: canDispatchNow ? voucherNo : '',
      evidenceUrl,
      recipientPersonId: part.recipientPersonId,
      recipientName: part.recipientName,
      recipientRoleLabel: part.recipientRoleLabel,
      status: canDispatchNow ? 'cho_xac_nhan' : 'cho_duyet',
      proposedByName: req.user.fullName || req.user.username,
      proposedByRole: req.user.role,
      ...(canDispatchNow
        ? {
            approvedBy: req.user.sub,
            approvedByName: req.user.fullName || req.user.username,
            approvedAt: now,
            staffDisbursedBy: req.user.sub,
            staffDisbursedByName: req.user.fullName || req.user.username,
            staffDisbursedAt: now,
          }
        : {}),
      createdBy: req.user.sub,
      updatedBy: req.user.sub,
    });

    const projectSummary = await syncProjectDisbursementSummary(refModule, projectDoc._id);

    await recordAudit(req, {
      action: canDispatchNow ? 'DISBURSE_PAYMENT' : 'CREATE_DISBURSEMENT',
      module: refModule,
      targetId: created._id,
      targetCode: created.requestCode,
      summary: canDispatchNow
        ? `Phát hành & báo giải ngân ${created.installmentLabel} (${amount.toLocaleString('vi-VN')} đ – ${percentOfBudget}%) cho đề tài ${projectDoc.code}, chờ ${part.recipientName} xác nhận`
        : `Lập đơn đề xuất chi trả ${created.installmentLabel} (${amount.toLocaleString('vi-VN')} đ – ${percentOfBudget}%) cho đề tài ${projectDoc.code}`,
    });

    if (canDispatchNow) {
      notifyDisbursementDisbursedPhase1({ disbursementDoc: created, projectDoc });
    }

    sendSuccess(res, {
      statusCode: 201,
      message: canDispatchNow
        ? `Đã phát hành giải ngân ${created.installmentLabel} (${amount.toLocaleString('vi-VN')} VNĐ). Đang chờ Chủ nhiệm (${part.recipientName}) xác nhận đã nhận tiền trên hệ thống.`
        : `Đã tạo đơn đề xuất chi trả ${created.installmentLabel} (${amount.toLocaleString('vi-VN')} VNĐ – trạng thái Chờ duyệt).`,
      data: created,
      meta: { projectSummary },
    });
  })
);

// ==================== 3. DUYỆT ĐƠN CHI PHÍ (cho_duyet -> da_duyet) ====================

router.patch(
  '/:id/approve',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  asyncHandler(async (req, res) => {
    const doc = await Disbursement.findOne({ _id: req.params.id, deletedAt: null });
    if (!doc) throw new ApiError(404, 'Không tìm thấy đơn đề nghị chi phí.');
    if (doc.status !== 'cho_duyet') {
      throw new ApiError(400, 'Chỉ có thể phê duyệt các đơn đang ở trạng thái "Chờ duyệt".');
    }

    const TargetModel = getTargetProjectModel(doc.refModule);
    const projectDoc = await TargetModel.findOne({ _id: doc.projectId, deletedAt: null }).lean();
    if (!projectDoc) throw new ApiError(404, 'Không tìm thấy đề tài gốc của đơn này.');
    assertProjectEligibleForDisbursement(projectDoc);

    // Kiểm tra lại tổng các đơn khác (ngoại trừ chính đơn này) không vượt trần kinh phí đề tài
    const otherRows = await Disbursement.find({
      deletedAt: null,
      refModule: doc.refModule,
      projectId: doc.projectId,
      _id: { $ne: doc._id },
    }).lean();
    const otherSummary = computeDisbursementTotals(otherRows, projectDoc.budget);
    assertWithinProjectBudget({
      projectBudget: projectDoc.budget,
      committedAmount: otherSummary.disbursedAmount + otherSummary.pendingDisbursementAmount,
      requestedAmount: doc.amount,
    });

    doc.status = 'da_duyet';
    doc.approvedBy = req.user.sub;
    doc.approvedByName = req.user.fullName || req.user.username;
    doc.approvedAt = new Date();
    doc.updatedBy = req.user.sub;
    await doc.save();

    const projectSummary = await syncProjectDisbursementSummary(doc.refModule, doc.projectId);

    await recordAudit(req, {
      action: 'APPROVE_DISBURSEMENT',
      module: doc.refModule,
      targetId: doc._id,
      targetCode: doc.requestCode,
      summary: `Phê duyệt đơn chi phí ${doc.requestCode} (${doc.amount.toLocaleString('vi-VN')} đ) của đề tài ${doc.projectCode}`,
    });

    notifyDisbursementReviewResult({
      disbursementDoc: doc,
      projectDoc,
      decision: 'approved',
      note: 'Đơn đề nghị chi trả đã được phê duyệt và chờ thực hiện lệnh chuyển khoản.',
    });

    sendSuccess(res, {
      message: `Đã phê duyệt đơn ${doc.requestCode}. Bạn có thể bấm "Xác nhận Giải ngân (Phía 1)" sau khi chuyển tiền.`,
      data: doc,
      meta: { projectSummary },
    });
  })
);

// ==================== 4. XÁC NHẬN ĐÃ CHUYỂN TIỀN / GIẢI NGÂN – PHÍA 1 (da_duyet/cho_duyet -> cho_xac_nhan) ====================

router.patch(
  '/:id/disburse',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  validate({ body: disburseActionSchema }),
  asyncHandler(async (req, res) => {
    const doc = await Disbursement.findOne({ _id: req.params.id, deletedAt: null });
    if (!doc) throw new ApiError(404, 'Không tìm thấy đơn chi phí.');
    if (!['cho_duyet', 'da_duyet', 'cho_xac_nhan'].includes(doc.status)) {
      throw new ApiError(400, 'Trạng thái đơn hiện tại không thể thực hiện lệnh giải ngân.');
    }

    const TargetModel = getTargetProjectModel(doc.refModule);
    const projectDoc = await TargetModel.findOne({ _id: doc.projectId, deletedAt: null }).lean();
    if (!projectDoc) throw new ApiError(404, 'Không tìm thấy đề tài gốc.');
    assertProjectEligibleForDisbursement(projectDoc);

    const otherRows = await Disbursement.find({
      deletedAt: null,
      refModule: doc.refModule,
      projectId: doc.projectId,
      _id: { $ne: doc._id },
    }).lean();
    const otherSummary = computeDisbursementTotals(otherRows, projectDoc.budget);
    assertWithinProjectBudget({
      projectBudget: projectDoc.budget,
      committedAmount: otherSummary.disbursedAmount + otherSummary.pendingDisbursementAmount,
      requestedAmount: doc.amount,
    });

    const now = new Date();
    if (!doc.approvedAt) {
      doc.approvedBy = req.user.sub;
      doc.approvedByName = req.user.fullName || req.user.username;
      doc.approvedAt = now;
    }
    if (req.body.paymentMethod) doc.paymentMethod = req.body.paymentMethod;
    if (req.body.voucherNo !== undefined) doc.voucherNo = req.body.voucherNo;
    if (req.body.evidenceUrl !== undefined) doc.evidenceUrl = req.body.evidenceUrl;
    if (req.body.proposalNote !== undefined) doc.proposalNote = req.body.proposalNote;

    doc.status = 'cho_xac_nhan';
    doc.hasRecipientIssue = false;
    doc.recipientIssueNote = '';
    doc.staffDisbursedBy = req.user.sub;
    doc.staffDisbursedByName = req.user.fullName || req.user.username;
    doc.staffDisbursedAt = now;
    doc.updatedBy = req.user.sub;
    await doc.save();

    const projectSummary = await syncProjectDisbursementSummary(doc.refModule, doc.projectId);

    await recordAudit(req, {
      action: 'DISBURSE_PAYMENT',
      module: doc.refModule,
      targetId: doc._id,
      targetCode: doc.requestCode,
      summary: `Phía 1 (QLKH&XB) xác nhận đã giải ngân ${doc.requestCode} (${doc.amount.toLocaleString('vi-VN')} đ) cho đề tài ${doc.projectCode} – chờ ${doc.recipientName} xác nhận nhận tiền`,
    });

    notifyDisbursementDisbursedPhase1({ disbursementDoc: doc, projectDoc });

    sendSuccess(res, {
      message: `Đã xác nhận giải ngân Phía 1 (${doc.amount.toLocaleString('vi-VN')} VNĐ). Hệ thống đã chuyển sang chờ ${doc.recipientName} xác nhận đã nhận tiền (Phía 2).`,
      data: doc,
      meta: { projectSummary },
    });
  })
);

// ==================== 5. GIẢNG VIÊN / SINH VIÊN XÁC NHẬN ĐÃ NHẬN TIỀN – PHÍA 2 (cho_xac_nhan -> da_chi_tra) ====================

router.patch(
  '/:id/confirm-receipt',
  requireAuth,
  validate({ body: confirmReceiptSchema }),
  asyncHandler(async (req, res) => {
    const doc = await Disbursement.findOne({ _id: req.params.id, deletedAt: null });
    if (!doc) throw new ApiError(404, 'Không tìm thấy đợt giải ngân cần xác nhận.');
    if (doc.status !== 'cho_xac_nhan') {
      throw new ApiError(
        400,
        'Đợt giải ngân này chưa ở bước chờ người nhận xác nhận hoặc đã hoàn tất trước đó.'
      );
    }

    const TargetModel = getTargetProjectModel(doc.refModule);
    const projectDoc = await TargetModel.findOne({ _id: doc.projectId, deletedAt: null }).lean();
    if (!projectDoc) throw new ApiError(404, 'Không tìm thấy hồ sơ đề tài gốc.');

    const isParticipant = isUserParticipantOnRecord(projectDoc, req.user);
    const isAdmin = req.user.role === ROLES.ADMIN;

    if (!isParticipant && !isAdmin) {
      throw new ApiError(
        403,
        'Chỉ Chủ nhiệm / thành viên đề tài (Giảng viên hoặc Sinh viên nhận kinh phí) hoặc Quản trị viên đối soát mới được xác nhận đã nhận tiền.'
      );
    }

    const confirmedAmt = Number(req.body.confirmedAmount);
    if (confirmedAmt !== doc.amount) {
      throw new ApiError(
        400,
        `Số tiền xác nhận (${confirmedAmt.toLocaleString('vi-VN')} đ) chưa khớp với số tiền giải ngân trên đơn (${doc.amount.toLocaleString('vi-VN')} đ). Nếu nhận thiếu hoặc sai lệch, vui lòng bấm "Phản hồi sai lệch" để Chuyên viên kiểm tra.`
      );
    }

    doc.status = 'da_chi_tra';
    doc.recipientConfirmedBy = req.user.sub;
    doc.recipientConfirmedByName = req.user.fullName || doc.recipientName;
    doc.recipientConfirmedAt = new Date();
    doc.recipientConfirmedAmount = confirmedAmt;
    doc.recipientNote =
      req.body.recipientNote ||
      (isAdmin && !isParticipant
        ? 'Quản trị viên đối soát xác nhận hoàn tất theo chứng từ ký nhận.'
        : 'Đã xác nhận nhận đủ kinh phí đợt giải ngân trên hệ thống.');
    doc.hasRecipientIssue = false;
    doc.recipientIssueNote = '';
    doc.updatedBy = req.user.sub;
    await doc.save();

    const projectSummary = await syncProjectDisbursementSummary(doc.refModule, doc.projectId);

    await recordAudit(req, {
      action: 'CONFIRM_RECEIPT',
      module: doc.refModule,
      targetId: doc._id,
      targetCode: doc.requestCode,
      summary: `Phía 2 (${doc.recipientConfirmedByName}) xác nhận đã nhận đủ ${confirmedAmt.toLocaleString('vi-VN')} đ (${doc.installmentLabel}) của đề tài ${doc.projectCode}`,
    });

    sendSuccess(res, {
      message: `Xác nhận 2 phía thành công! Đã hoàn tất chi trả ${doc.installmentLabel} (${confirmedAmt.toLocaleString('vi-VN')} VNĐ).`,
      data: doc,
      meta: { projectSummary },
    });
  })
);

// ==================== 6. GV / SV PHẢN HỒI CHƯA NHẬN ĐỦ HOẶC SAI LỆCH ====================

router.patch(
  '/:id/report-issue',
  requireAuth,
  validate({ body: reportIssueSchema }),
  asyncHandler(async (req, res) => {
    const doc = await Disbursement.findOne({ _id: req.params.id, deletedAt: null });
    if (!doc) throw new ApiError(404, 'Không tìm thấy đợt giải ngân.');
    if (doc.status !== 'cho_xac_nhan') {
      throw new ApiError(400, 'Chỉ có thể gửi phản hồi trên đợt đang chờ xác nhận nhận tiền.');
    }

    const TargetModel = getTargetProjectModel(doc.refModule);
    const projectDoc = await TargetModel.findOne({ _id: doc.projectId, deletedAt: null }).lean();
    const isParticipant = isUserParticipantOnRecord(projectDoc, req.user);
    if (!isParticipant && req.user.role !== ROLES.ADMIN) {
      throw new ApiError(403, 'Bạn không thuộc nhóm thực hiện đề tài này.');
    }

    doc.hasRecipientIssue = true;
    doc.recipientIssueNote = req.body.issueNote;
    doc.updatedBy = req.user.sub;
    await doc.save();

    await recordAudit(req, {
      action: 'UPDATE',
      module: doc.refModule,
      targetId: doc._id,
      targetCode: doc.requestCode,
      summary: `${req.user.fullName} gửi phản hồi kiểm tra lại đợt giải ngân ${doc.requestCode}: "${req.body.issueNote}"`,
    });

    notifyDisbursementDiscrepancy({
      disbursementDoc: doc,
      reporterName: req.user.fullName || doc.recipientName,
      issueNote: req.body.issueNote,
    });

    sendSuccess(res, {
      message: 'Đã gửi phản hồi tới Chuyên viên Phòng QLKH&XB để đối soát lại đợt giải ngân.',
      data: doc,
    });
  })
);

// ==================== 7. TỪ CHỐI ĐƠN & XÓA MỀM ĐƠN ====================

router.patch(
  '/:id/reject',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  validate({ body: rejectSchema }),
  asyncHandler(async (req, res) => {
    const doc = await Disbursement.findOne({ _id: req.params.id, deletedAt: null });
    if (!doc) throw new ApiError(404, 'Không tìm thấy đơn chi phí.');
    if (doc.status === 'da_chi_tra') {
      throw new ApiError(400, 'Đơn đã hoàn tất chi trả & xác nhận 2 phía, không thể từ chối.');
    }

    doc.status = 'tu_choi';
    doc.rejectionReason = req.body.rejectionReason;
    doc.updatedBy = req.user.sub;
    await doc.save();

    const projectSummary = await syncProjectDisbursementSummary(doc.refModule, doc.projectId);

    await recordAudit(req, {
      action: 'REJECT_DISBURSEMENT',
      module: doc.refModule,
      targetId: doc._id,
      targetCode: doc.requestCode,
      summary: `Từ chối đơn chi phí ${doc.requestCode} (${doc.projectCode}): ${req.body.rejectionReason}`,
    });

    const TargetModel = getTargetProjectModel(doc.refModule);
    const projectDoc = await TargetModel.findOne({ _id: doc.projectId, deletedAt: null }).lean();
    notifyDisbursementReviewResult({
      disbursementDoc: doc,
      projectDoc,
      decision: 'rejected',
      note: req.body.rejectionReason,
    });

    sendSuccess(res, {
      message: `Đã chuyển đơn ${doc.requestCode} sang trạng thái "Từ chối" và hoàn lại hạn mức dự toán cho đề tài.`,
      data: doc,
      meta: { projectSummary },
    });
  })
);

router.delete(
  '/:id',
  requireAuth,
  requirePermission(PERMISSIONS.RECORDS_WRITE),
  asyncHandler(async (req, res) => {
    const doc = await Disbursement.findOne({ _id: req.params.id, deletedAt: null });
    if (!doc) throw new ApiError(404, 'Không tìm thấy đơn chi phí.');
    if (doc.status === 'da_chi_tra' && req.user.role !== ROLES.ADMIN) {
      throw new ApiError(
        403,
        'Đơn đã hoàn tất xác nhận 2 phía chỉ Quản trị viên mới được phép xóa mềm.'
      );
    }

    doc.deletedAt = new Date();
    doc.deletedBy = req.user.sub;
    await doc.save();

    const projectSummary = await syncProjectDisbursementSummary(doc.refModule, doc.projectId);

    await recordAudit(req, {
      action: 'SOFT_DELETE',
      module: doc.refModule,
      targetId: doc._id,
      targetCode: doc.requestCode,
      summary: `Xóa mềm đơn chi phí ${doc.requestCode} của đề tài ${doc.projectCode}`,
    });

    sendSuccess(res, {
      message: 'Đã xóa mềm đơn chi phí và cập nhật lại số dư kinh phí đề tài.',
      meta: { projectSummary },
    });
  })
);

export default router;
