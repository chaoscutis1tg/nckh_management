import { ApiError } from '../utils/apiResponse.js';

const NON_DISBURSABLE_PROJECT_STATUSES = new Set(['de_xuat', 'huy_bo']);
const PRE_EXECUTION_STATUSES = new Set(['de_xuat', 'thuyet_minh']);

/**
 * 1. Ràng buộc vòng đời Giải ngân:
 * Chỉ các đề tài đã qua sơ duyệt / phê duyệt triển khai (không ở trạng thái Đề xuất mới hoặc Hủy bỏ) mới được lập/chi tiền.
 */
export function assertProjectEligibleForDisbursement(projectDoc) {
  if (!projectDoc) {
    throw new ApiError(404, 'Không tìm thấy hồ sơ đề tài liên kết.');
  }
  if (NON_DISBURSABLE_PROJECT_STATUSES.has(projectDoc.status)) {
    const label = projectDoc.status === 'huy_bo' ? 'đã Hủy bỏ' : 'đang ở bước Đề xuất (chưa phê duyệt)';
    throw new ApiError(
      400,
      `Không thể lập đơn hoặc giải ngân kinh phí cho đề tài ${projectDoc.code || ''} ${label}.`
    );
  }
  return true;
}

/**
 * 2. Ràng buộc vòng đời Xét duyệt Đề xuất 3 cấp:
 * Không cho phép sơ duyệt / phê duyệt lại đề xuất đối với đề tài đã Nghiệm thu hoặc đã Hủy bỏ.
 */
export function assertProposalReviewLifecycleAllowed(projectDoc, step = 'faculty') {
  if (!projectDoc) {
    throw new ApiError(404, 'Không tìm thấy hồ sơ đề tài.');
  }
  if (projectDoc.status === 'da_nghiem_thu' || projectDoc.status === 'huy_bo') {
    throw new ApiError(
      400,
      `Hồ sơ ${projectDoc.code || ''} đã ở trạng thái kết thúc (${projectDoc.status === 'da_nghiem_thu' ? 'Đã nghiệm thu' : 'Hủy bỏ'}), không thể thực hiện lại bước xét duyệt đề xuất.`
    );
  }
  if (step === 'faculty' && projectDoc.status === 'dang_thuc_hien') {
    throw new ApiError(
      400,
      `Đề tài ${projectDoc.code || ''} đã được Trường phê duyệt giao thực hiện, không thể quay lại bước sơ duyệt cấp Khoa.`
    );
  }
  return true;
}

/**
 * 3. Ràng buộc chuyển đổi trạng thái Đề tài & Gia hạn tiến độ:
 * - Đề tài đã phát sinh tiền giải ngân thực tế không được phép lùi ngược trạng thái về "Đề xuất" hoặc "Thuyết minh".
 * - Đề tài Giảng viên được phép gia hạn tối đa 02 lần theo quy chế KHCN đại học, ngày gia hạn mới không nhỏ hơn hạn cũ.
 */
export function assertValidProjectStatusTransition(currentDoc, nextPayload = {}) {
  if (!currentDoc) return true;

  const disbursed = Number(currentDoc.disbursedAmount || 0);
  const nextStatus = nextPayload.status || currentDoc.status;

  if (
    disbursed > 0 &&
    !PRE_EXECUTION_STATUSES.has(currentDoc.status) &&
    PRE_EXECUTION_STATUSES.has(nextStatus)
  ) {
    throw new ApiError(
      400,
      `Đề tài ${currentDoc.code || ''} đã phát sinh kinh phí giải ngân (${disbursed.toLocaleString('vi-VN')} VNĐ), không thể lùi ngược vòng đời về trạng thái Đề xuất hoặc Thuyết minh.`
    );
  }

  if (Array.isArray(nextPayload.extensions) && nextPayload.extensions.length > 0) {
    if (nextPayload.extensions.length > 2) {
      throw new ApiError(422, 'Theo quy chế quản lý KHCN, mỗi đề tài chỉ được phép gia hạn tối đa 02 lần.', {
        extensions: 'Số lần gia hạn tiến độ không được vượt quá 02 lần.',
      });
    }
    for (const ext of nextPayload.extensions) {
      if (ext?.previousEndDate && ext?.extendedEndDate) {
        const prevDt = new Date(ext.previousEndDate);
        const nextDt = new Date(ext.extendedEndDate);
        if (!Number.isNaN(prevDt.getTime()) && !Number.isNaN(nextDt.getTime()) && nextDt < prevDt) {
          throw new ApiError(
            422,
            'Thời hạn mới sau gia hạn không được nhỏ hơn thời hạn hoàn thành trước khi gia hạn.',
            { extensions: 'Ngày gia hạn mới phải lớn hơn hoặc bằng hạn cũ.' }
          );
        }
      }
    }
  }

  return true;
}

/**
 * 4. Đồng bộ tự động vòng đời hiệu lực Văn bản Quản lý KHCN theo ngày hiệu lực & ngày hết hiệu lực:
 * - Giữ nguyên nếu văn bản được đánh dấu 'bi_thay_the'.
 * - Nếu ngày hiệu lực ở tương lai -> 'chua_hieu_luc'.
 * - Nếu ngày hết hiệu lực đã qua -> 'het_hieu_luc'.
 */
export function resolveOfficialDocumentStatus(docInput = {}, referenceDate = new Date()) {
  if (docInput.status === 'bi_thay_the') {
    return 'bi_thay_the';
  }
  const nowTs = referenceDate.getTime();
  if (docInput.expirationDate) {
    const expTs = new Date(docInput.expirationDate).getTime();
    if (!Number.isNaN(expTs) && expTs < nowTs) {
      return 'het_hieu_luc';
    }
  }
  if (docInput.effectiveDate) {
    const effTs = new Date(docInput.effectiveDate).getTime();
    if (!Number.isNaN(effTs) && effTs > nowTs) {
      return 'chua_hieu_luc';
    }
  }
  return docInput.status || 'con_hieu_luc';
}
