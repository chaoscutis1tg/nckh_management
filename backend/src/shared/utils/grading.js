/**
 * Quy tắc nghiệp vụ Mục 7: Tự động gợi ý xếp loại từ điểm trung bình hội đồng (0 - 100).
 * Điểm lẻ xét theo ngưỡng dưới (Math.floor, ví dụ 89.5 thuộc nhóm 80 - 89).
 */
export const suggestEvaluationGrade = (rawScore, category = 'project') => {
  const num = Number(rawScore);
  if (Number.isNaN(num) || num < 0 || num > 100) {
    return null;
  }

  const score = Math.floor(num);

  if (category === 'teaching_material') {
    if (score >= 90) return { code: 'dat_cao', label: 'Đạt yêu cầu cao' };
    if (score >= 80) return { code: 'dat_chinh_sua', label: 'Đạt, cần chỉnh sửa' };
    if (score >= 70) return { code: 'hop_lai', label: 'Chưa đạt, họp lại hội đồng' };
    return { code: 'khong_nghiem_thu', label: 'Không nghiệm thu' };
  }

  // Mặc định cho Đề tài KHCN (M04) & Đề tài NCKH Sinh viên (M05)
  if (score >= 90) return { code: 'xuat_sac', label: 'Xuất sắc' };
  if (score >= 80) return { code: 'gioi', label: 'Giỏi' };
  if (score >= 70) return { code: 'kha', label: 'Khá' };
  if (score >= 50) return { code: 'trung_binh', label: 'Trung bình' };
  return { code: 'khong_dat', label: 'Không đạt' };
};
