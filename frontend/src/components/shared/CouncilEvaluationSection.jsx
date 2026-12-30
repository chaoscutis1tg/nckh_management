import { useMemo } from 'react';
import { Award } from 'lucide-react';
import { Input } from '../ui/Input.jsx';
import { Badge } from '../ui/Badge.jsx';
import { Alert } from '../ui/Alert.jsx';
import { PersonSnapshotPicker } from './PersonSnapshotPicker.jsx';

const COUNCIL_ROLES = [
  { value: 'chu_tich', label: 'Chủ tịch Hội đồng' },
  { value: 'pho_chu_tich', label: 'Phó Chủ tịch HĐ' },
  { value: 'phan_bien_1', label: 'Ủy viên Phản biện 1' },
  { value: 'phan_bien_2', label: 'Ủy viên Phản biện 2' },
  { value: 'thu_ky', label: 'Ủy viên Thư ký' },
  { value: 'uy_vien', label: 'Ủy viên' },
];

/**
 * Tính xếp loại gợi ý ở client khớp 100% với quy tắc Mục 7 (ngưỡng dưới Math.floor).
 */
function computeSuggestedGrade(rawScore, category = 'project') {
  if (rawScore === '' || rawScore === null || rawScore === undefined) return null;
  const num = Number(rawScore);
  if (Number.isNaN(num) || num < 0 || num > 100) return null;
  const score = Math.floor(num);

  if (category === 'teaching_material') {
    if (score >= 90) return { code: 'dat_cao', label: 'Đạt yêu cầu cao', variant: 'success' };
    if (score >= 80) return { code: 'dat_chinh_sua', label: 'Đạt, cần chỉnh sửa', variant: 'indigo' };
    if (score >= 70) return { code: 'hop_lai', label: 'Chưa đạt, họp lại hội đồng', variant: 'warning' };
    return { code: 'khong_nghiem_thu', label: 'Không nghiệm thu', variant: 'danger' };
  }

  if (score >= 90) return { code: 'xuat_sac', label: 'Xuất sắc', variant: 'success' };
  if (score >= 80) return { code: 'gioi', label: 'Giỏi', variant: 'indigo' };
  if (score >= 70) return { code: 'kha', label: 'Khá', variant: 'indigo' };
  if (score >= 50) return { code: 'trung_binh', label: 'Trung bình', variant: 'warning' };
  return { code: 'khong_dat', label: 'Không đạt', variant: 'danger' };
}

/**
 * Phân khu Hội đồng đánh giá & Nghiệm thu (UC11) dùng chung cho M04, M05 và M07.
 */
export function CouncilEvaluationSection({
  value = {},
  onChange,
  category = 'project',
  recordMembers = [],
}) {
  const council = {
    decisionNumber: value?.decisionNumber || '',
    decisionDate: value?.decisionDate ? String(value.decisionDate).slice(0, 10) : '',
    members: value?.members || [],
    averageScore: value?.averageScore ?? '',
    gradeCode: value?.gradeCode || '',
    gradeLabel: value?.gradeLabel || '',
    notes: value?.notes || '',
  };

  const update = (patch) => onChange?.({ ...council, ...patch });

  // Cảnh báo UC11: Thành viên hội đồng trùng với thành viên thực hiện đề tài
  const conflictNames = useMemo(() => {
    const teamKeys = new Set(
      recordMembers
        .map((m) => (m.personId ? String(m.personId) : m.fullName?.trim().toLowerCase()))
        .filter(Boolean)
    );
    return (council.members || [])
      .filter((cm) => {
        const key = cm.personId ? String(cm.personId) : cm.fullName?.trim().toLowerCase();
        return key && teamKeys.has(key);
      })
      .map((cm) => cm.fullName);
  }, [recordMembers, council.members]);

  const handleScoreChange = (rawVal) => {
    if (rawVal === '') {
      update({ averageScore: '', gradeCode: '', gradeLabel: '' });
      return;
    }
    const suggested = computeSuggestedGrade(rawVal, category);
    update({
      averageScore: rawVal,
      gradeCode: suggested?.code || '',
      gradeLabel: suggested?.label || '',
    });
  };

  const handleMemberScoreOrCommentChange = (idx, patch) => {
    const nextMembers = (council.members || []).map((m, i) =>
      i === idx ? { ...m, ...patch } : m
    );
    const validScores = nextMembers
      .map((m) => (m.score === '' || m.score === null || m.score === undefined ? null : Number(m.score)))
      .filter((n) => typeof n === 'number' && !Number.isNaN(n) && n >= 0 && n <= 100);

    if (validScores.length > 0) {
      const avg =
        Math.round((validScores.reduce((acc, s) => acc + s, 0) / validScores.length) * 10) / 10;
      const suggested = computeSuggestedGrade(avg, category);
      update({
        members: nextMembers,
        averageScore: avg,
        gradeCode: suggested?.code || '',
        gradeLabel: suggested?.label || '',
      });
    } else {
      update({ members: nextMembers });
    }
  };

  const scoredCount = (council.members || []).filter(
    (m) => m?.score !== '' && m?.score !== null && m?.score !== undefined
  ).length;
  const activeGrade = computeSuggestedGrade(council.averageScore, category);

  return (
    <div className="p-4 rounded-2xl bg-surface-subtle border border-border space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Award className="w-4 h-4 text-primary" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-primary">
            Hội đồng đánh giá &amp; Kết quả nghiệm thu (UC11)
          </h3>
        </div>
        {activeGrade && (
          <Badge variant={activeGrade.variant}>
            Gợi ý xếp loại: {council.gradeLabel || activeGrade.label}
          </Badge>
        )}
      </div>

      {conflictNames.length > 0 && (
        <Alert variant="warning">
          Cảnh báo xung đột UC11: Thành viên hội đồng <strong>{conflictNames.join(', ')}</strong> đang trùng với nhân sự thực hiện/hướng dẫn đề tài này.
        </Alert>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <Input
          label="Số Quyết định HĐ"
          placeholder="VD: 142/QĐ-VHB"
          value={council.decisionNumber}
          onChange={(e) => update({ decisionNumber: e.target.value })}
        />
        <Input
          label="Ngày Quyết định"
          type="date"
          value={council.decisionDate}
          onChange={(e) => update({ decisionDate: e.target.value })}
        />
        <Input
          label="Điểm trung bình (0–100)"
          type="number"
          min="0"
          max="100"
          step="0.1"
          placeholder="VD: 89.5"
          value={council.averageScore}
          onChange={(e) => handleScoreChange(e.target.value)}
        />
        <Input
          label="Xếp loại nghiệm thu"
          placeholder="Tự động gợi ý từ điểm"
          value={council.gradeLabel}
          onChange={(e) => update({ gradeLabel: e.target.value })}
        />
      </div>

      <PersonSnapshotPicker
        label="Thành viên Hội đồng (mỗi người 1 vai trò)"
        items={council.members}
        onChange={(members) => update({ members })}
        roleOptions={COUNCIL_ROLES}
        defaultRole="uy_vien"
      />

      {(council.members || []).length > 0 && (
        <div className="space-y-2.5 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-heading">
              Phiếu chấm điểm chi tiết từng thành viên Hội đồng ({scoredCount}/
              {council.members.length} phiếu đã nhập)
            </span>
            <span className="text-muted-foreground">
              Nhập điểm thành viên để tự động cộng Điểm trung bình &amp; Xếp loại
            </span>
          </div>
          <div className="space-y-2">
            {council.members.map((cm, idx) => {
              const roleLabel =
                COUNCIL_ROLES.find((r) => r.value === cm.role)?.label || cm.role;
              return (
                <div
                  key={`${cm.personId || cm.fullName}-${idx}`}
                  className="p-2.5 rounded-xl bg-card border border-border grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
                >
                  <div className="sm:col-span-4 min-w-0">
                    <p className="text-xs font-bold text-heading truncate">{cm.fullName}</p>
                    <p className="text-[11px] text-primary font-semibold">{roleLabel}</p>
                  </div>
                  <div className="sm:col-span-3">
                    <Input
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      placeholder="Điểm (0–100)"
                      value={cm.score ?? ''}
                      onChange={(e) =>
                        handleMemberScoreOrCommentChange(idx, {
                          score: e.target.value === '' ? null : Number(e.target.value),
                        })
                      }
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <Input
                      placeholder="Nhận xét / Ý kiến phản biện..."
                      value={cm.comment || ''}
                      onChange={(e) =>
                        handleMemberScoreOrCommentChange(idx, { comment: e.target.value })
                      }
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <Input
        label="Kết luận chung của Hội đồng"
        placeholder="Nhập kết luận tại biên bản họp Hội đồng nghiệm thu..."
        value={council.notes}
        onChange={(e) => update({ notes: e.target.value })}
      />
    </div>
  );
}
