import { ApiError } from '../utils/apiResponse.js';

const NON_DISBURSABLE_PROJECT_STATUSES = new Set(['de_xuat', 'huy_bo']);
const PRE_EXECUTION_STATUSES = new Set(['de_xuat', 'thuyet_minh']);
const PRE_PUBLISH_MATERIAL_STATUSES = new Set(['dang_bien_soan', 'cho_nghiem_thu', 'tam_dung']);
const NON_PUBLISHABLE_MATERIAL_GRADES = new Set(['khong_nghiem_thu', 'hop_lai']);
const BOOK_MATERIAL_TYPES = new Set(['chuyen_khao', 'tham_khao']);
const PRE_GRANT_IP_STATUSES = new Set(['da_nop_don', 'chap_nhan_hop_le', 'tham_dinh_noi_dung']);

/**
 * 1. Ràng buộc vòng đời Giải ngân (M04 & M05):
 * Chỉ các đề tài đã qua sơ duyệt / phê duyệt triển khai (không ở trạng thái Đề xuất mới hoặc Hủy bỏ) mới được lập/chi tiền.
 */
export function assertProjectEligibleForDisbursement(projectDoc) {
  if (!projectDoc) {
    throw new ApiError(404, 'Không tìm thấy hồ sơ đề tài liên kết.');
  }
  if (NON_DISBURSABLE_PROJECT_STATUSES.has(projectDoc.status)) {
    const label =
      projectDoc.status === 'huy_bo'
        ? 'đã Hủy bỏ'
        : 'đang ở bước Đề xuất (chưa phê duyệt)';
    throw new ApiError(
      400,
      `Không thể lập đơn hoặc giải ngân kinh phí cho đề tài ${projectDoc.code || ''} ${label}.`
    );
  }
  return true;
}

/**
 * 2. Ràng buộc vòng đời Xét duyệt Đề xuất 3 cấp (M04 & M05):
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
 * 3. Ràng buộc chuyển đổi trạng thái Đề tài & Gia hạn tiến độ (M04 & M05):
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
      throw new ApiError(
        422,
        'Theo quy chế quản lý KHCN, mỗi đề tài chỉ được phép gia hạn tối đa 02 lần.',
        {
          extensions: 'Số lần gia hạn tiến độ không được vượt quá 02 lần.',
        }
      );
    }
    for (const ext of nextPayload.extensions) {
      if (ext?.previousEndDate && ext?.extendedEndDate) {
        const prevDt = new Date(ext.previousEndDate);
        const nextDt = new Date(ext.extendedEndDate);
        if (
          !Number.isNaN(prevDt.getTime()) &&
          !Number.isNaN(nextDt.getTime()) &&
          nextDt < prevDt
        ) {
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
 * 4. Ràng buộc vòng đời Tài liệu Giảng dạy & Sách (M07):
 * - Giai đoạn: Đang biên soạn -> Chờ nghiệm thu -> Đã nghiệm thu -> Đã xuất bản (hoặc Tạm dừng trước khi xuất bản).
 * - Tài liệu đã "Đã xuất bản" không được phép lùi ngược về Đang biên soạn / Chờ nghiệm thu / Tạm dừng.
 * - Tài liệu có kết quả Hội đồng "Không nghiệm thu" (<70 điểm) hoặc "Yêu cầu họp lại HĐ" (70-79 điểm) không được chuyển sang "Đã xuất bản".
 * - Sách chuyên khảo / Sách tham khảo khi chuyển sang "Đã xuất bản" bắt buộc phải có Nhà xuất bản hoặc mã ISBN.
 */
export function assertValidTeachingMaterialLifecycle(currentDoc, nextPayload = {}) {
  const nextStatus = nextPayload.status || currentDoc?.status || 'dang_bien_soan';
  const materialType = nextPayload.materialType || currentDoc?.materialType || 'giao_trinh';
  const gradeCode =
    nextPayload.councilEvaluation?.gradeCode ??
    currentDoc?.councilEvaluation?.gradeCode ??
    '';

  if (currentDoc?.status === 'da_xuat_ban' && PRE_PUBLISH_MATERIAL_STATUSES.has(nextStatus)) {
    throw new ApiError(
      400,
      `Tài liệu "${currentDoc.code || ''}" đã ở trạng thái Đã xuất bản, không thể lùi ngược vòng đời về bước biên soạn hoặc tạm dừng.`
    );
  }

  if (nextStatus === 'da_xuat_ban' && NON_PUBLISHABLE_MATERIAL_GRADES.has(gradeCode)) {
    throw new ApiError(
      400,
      'Tài liệu có kết quả Hội đồng thẩm định chưa đạt yêu cầu nghiệm thu nên không thể chuyển sang trạng thái Đã xuất bản.'
    );
  }

  if (nextStatus === 'da_xuat_ban' && BOOK_MATERIAL_TYPES.has(materialType)) {
    const isbn = String(nextPayload.isbn ?? currentDoc?.isbn ?? '').trim();
    const publisher = String(nextPayload.publisher ?? currentDoc?.publisher ?? '').trim();
    if (!isbn && !publisher) {
      throw new ApiError(
        422,
        'Sách chuyên khảo / Sách tham khảo ở trạng thái Đã xuất bản bắt buộc phải khai báo Nhà xuất bản hoặc mã số ISBN.',
        {
          publisher: 'Vui lòng nhập Nhà xuất bản hoặc mã số ISBN trước khi xác nhận Đã xuất bản.',
        }
      );
    }
  }

  return true;
}

/**
 * 5. Ràng buộc vòng đời Sở hữu Trí tuệ (M08 - IpAsset):
 * - Giai đoạn: Đã nộp đơn -> Chấp nhận hợp lệ -> Thẩm định nội dung -> Đã cấp văn bằng | Từ chối / Hủy đơn.
 * - Khi chuyển sang "Đã cấp văn bằng" ('da_cap_bang'), bắt buộc phải có Số văn bằng / Giấy chứng nhận.
 * - Hồ sơ đã được cấp văn bằng không được lùi ngược về các bước xét đơn; hồ sơ đã Từ chối/Hủy không được nhảy cóc sang Đã cấp bằng.
 */
export function assertValidIpAssetLifecycle(currentDoc, nextPayload = {}) {
  const nextStatus = nextPayload.status || currentDoc?.status || 'da_nop_don';
  const certNo = String(
    nextPayload.certificateNumber ?? currentDoc?.certificateNumber ?? ''
  ).trim();

  if (currentDoc?.status === 'da_cap_bang' && PRE_GRANT_IP_STATUSES.has(nextStatus)) {
    throw new ApiError(
      400,
      `Hồ sơ SHTT "${currentDoc.code || ''}" đã được cấp văn bằng bảo hộ, không thể lùi ngược vòng đời về giai đoạn xét đơn.`
    );
  }

  if (currentDoc?.status === 'tu_choi_huy' && nextStatus === 'da_cap_bang') {
    throw new ApiError(
      400,
      `Hồ sơ SHTT "${currentDoc.code || ''}" đang ở trạng thái Từ chối / Hủy đơn, cần mở lại bước Thẩm định trước khi cấp văn bằng.`
    );
  }

  if (nextStatus === 'da_cap_bang' && !certNo) {
    throw new ApiError(
      422,
      'Hồ sơ Sở hữu trí tuệ ở trạng thái Đã cấp văn bằng bắt buộc phải có Số văn bằng / Giấy chứng nhận.',
      {
        certificateNumber: 'Vui lòng nhập Số văn bằng hoặc Số Giấy chứng nhận bảo hộ.',
      }
    );
  }

  return true;
}

/**
 * 6. Ràng buộc vòng đời Triển lãm & Hội thảo KHCN (M08 - Event):
 * - Giai đoạn: Kế hoạch ('ke_hoach') -> Đang diễn ra ('dang_dien_ra') -> Đã kết thúc ('da_ket_thuc') | Hủy bỏ ('huy_bo').
 * - Sự kiện đã kết thúc không được lùi ngược về trạng thái Kế hoạch.
 * - Sự kiện có ngày bắt đầu trong tương lai (> 24h so với hiện tại) không thể đánh dấu là Đã kết thúc.
 */
export function assertValidEventLifecycle(
  currentDoc,
  nextPayload = {},
  referenceDate = new Date()
) {
  const nextStatus = nextPayload.status || currentDoc?.status || 'da_ket_thuc';

  if (currentDoc?.status === 'da_ket_thuc' && nextStatus === 'ke_hoach') {
    throw new ApiError(
      400,
      `Sự kiện "${currentDoc.code || ''}" đã kết thúc, không thể lùi ngược vòng đời về trạng thái Kế hoạch.`
    );
  }

  const rawStart = nextPayload.startDate ?? currentDoc?.startDate ?? null;
  if (nextStatus === 'da_ket_thuc' && rawStart) {
    const startTs = new Date(rawStart).getTime();
    const futureThreshold = referenceDate.getTime() + 24 * 60 * 60 * 1000;
    if (!Number.isNaN(startTs) && startTs > futureThreshold) {
      throw new ApiError(
        422,
        'Sự kiện có ngày bắt đầu ở tương lai chưa diễn ra nên không thể đặt trạng thái Đã kết thúc.',
        {
          status: 'Vui lòng chọn trạng thái Kế hoạch cho sự kiện sắp diễn ra.',
        }
      );
    }
  }

  return true;
}

/**
 * 7. Ràng buộc vòng đời Nhóm Nghiên cứu (M09 - ResearchGroup):
 * - Phân hạng: Nhóm tiềm năng ('nhom_tiem_nang') <-> Nhóm nghiên cứu mạnh ('nhom_manh').
 * - Trạng thái: Đang hoạt động ('dang_hoat_dong') -> Tạm dừng ('tam_dung') -> Ngừng hoạt động ('ngung_hoat_dong').
 * - Nhóm nghiên cứu mạnh bắt buộc phải có tối thiểu 03 thành viên (01 Trưởng nhóm + >= 02 thành viên).
 * - Nhóm đang ở trạng thái Ngừng hoạt động / Giải thể không được phép nâng hạng lên Nhóm nghiên cứu mạnh.
 */
export function assertValidResearchGroupLifecycle(currentDoc, nextPayload = {}) {
  const nextType = nextPayload.groupType || currentDoc?.groupType || 'nhom_tiem_nang';
  const nextStatus = nextPayload.status || currentDoc?.status || 'dang_hoat_dong';
  const members = Array.isArray(nextPayload.members)
    ? nextPayload.members
    : currentDoc?.members || [];

  if (
    currentDoc?.status === 'ngung_hoat_dong' &&
    nextStatus === 'ngung_hoat_dong' &&
    currentDoc?.groupType === 'nhom_tiem_nang' &&
    nextType === 'nhom_manh'
  ) {
    throw new ApiError(
      400,
      `Nhóm nghiên cứu "${currentDoc.code || ''}" đang ở trạng thái Ngừng hoạt động, cần kích hoạt hoạt động trở lại trước khi nâng hạng lên Nhóm nghiên cứu mạnh.`
    );
  }

  if (nextType === 'nhom_manh' && members.length < 3) {
    throw new ApiError(
      422,
      'Theo quy chế KHCN, Nhóm nghiên cứu mạnh bắt buộc phải có tối thiểu 03 thành viên (01 Trưởng nhóm và ít nhất 02 thành viên).',
      {
        members: 'Nhóm nghiên cứu mạnh cần tối thiểu 03 thành viên.',
      }
    );
  }

  return true;
}

/**
 * 8. Đồng bộ tự động & Ràng buộc vòng đời Văn bản Quản lý KHCN (M10 - OfficialDocument):
 * - Tự động suy diễn 'chua_hieu_luc' / 'con_hieu_luc' / 'het_hieu_luc' theo mốc ngày hiệu lực & ngày hết hạn.
 * - Khi đánh dấu văn bản 'bi_thay_the' (Đã bị thay thế), bắt buộc ghi rõ số hiệu / nội dung văn bản thay thế.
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

export function assertValidOfficialDocumentLifecycle(_currentDoc, nextPayload = {}) {
  if (nextPayload.status === 'bi_thay_the') {
    const note = String(nextPayload.replacedByNote || '').trim();
    if (!note) {
      throw new ApiError(
        422,
        'Khi chuyển văn bản sang trạng thái Đã bị thay thế, bắt buộc phải ghi rõ Số hiệu văn bản thay thế để đảm bảo tính truy vết pháp lý.',
        {
          replacedByNote: 'Vui lòng nhập số hiệu hoặc trích yếu văn bản thay thế.',
        }
      );
    }
  }
  return true;
}
