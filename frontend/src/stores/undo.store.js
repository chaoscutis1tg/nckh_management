import { create } from 'zustand';
import { queryClient } from '../lib/queryClient.js';
import { toast } from './toast.store.js';

const MAX_UNDO_HISTORY = 20;

const ENTITY_PATTERNS = [
  { regex: /^\/catalogs\/units(?:\/([a-f0-9]{24}))?$/i, entityKey: 'unit', label: 'Đơn vị' },
  { regex: /^\/catalogs\/items(?:\/([a-f0-9]{24}))?$/i, entityKey: 'catalog', label: 'Danh mục' },
  { regex: /^\/people(?:\/([a-f0-9]{24}))?$/i, entityKey: 'person', label: 'Hồ sơ Nhân sự' },
  { regex: /^\/projects\/propose$/i, entityKey: 'project', label: 'Đề xuất Đề tài KHCN', forceOp: 'create' },
  { regex: /^\/projects(?:\/([a-f0-9]{24}))?$/i, entityKey: 'project', label: 'Đề tài KHCN' },
  { regex: /^\/student-projects\/propose$/i, entityKey: 'studentProject', label: 'Đề xuất NCKH Sinh viên', forceOp: 'create' },
  { regex: /^\/student-projects(?:\/([a-f0-9]{24}))?$/i, entityKey: 'studentProject', label: 'Đề tài NCKH Sinh viên' },
  { regex: /^\/publications(?:\/([a-f0-9]{24}))?$/i, entityKey: 'publication', label: 'Công bố Khoa học' },
  { regex: /^\/teaching-materials(?:\/([a-f0-9]{24}))?$/i, entityKey: 'teachingMaterial', label: 'Tài liệu Giảng dạy' },
  { regex: /^\/ip-events\/assets(?:\/([a-f0-9]{24}))?$/i, entityKey: 'ipAsset', label: 'Hồ sơ SHTT' },
  { regex: /^\/ip-events\/events(?:\/([a-f0-9]{24}))?$/i, entityKey: 'event', label: 'Triển lãm & Hội thảo' },
  { regex: /^\/research-groups(?:\/([a-f0-9]{24}))?$/i, entityKey: 'researchGroup', label: 'Nhóm Nghiên cứu' },
  { regex: /^\/documents(?:\/([a-f0-9]{24}))?$/i, entityKey: 'document', label: 'Văn bản KHCN' },
  { regex: /^\/disbursements(?:\/([a-f0-9]{24}))?$/i, entityKey: 'disbursement', label: 'Đơn Giải ngân' },
  { regex: /^\/attachments(?:\/([a-f0-9]{24}))?$/i, entityKey: 'attachment', label: 'Tệp Minh chứng' },
  { regex: /^\/attachments\/links$/i, entityKey: 'attachment', label: 'Liên kết Cloud', forceOp: 'create' },
];

/**
 * Hàm thuần phân tích request/response API để trích xuất mục Hoàn tác (Ctrl + Z) nếu là thao tác Thêm / Sửa / Xóa dữ liệu.
 */
export function parseMutationForUndo({ method = '', url = '', responseBody = null }) {
  const upperMethod = String(method || '').toUpperCase();
  if (!['POST', 'PATCH', 'PUT', 'DELETE'].includes(upperMethod)) return null;

  const cleanPath = String(url || '')
    .replace(/^https?:\/\/[^/]+/i, '')
    .replace(/^\/api(?=\/)/i, '')
    .split('?')[0];

  if (cleanPath === '/undo' || cleanPath.startsWith('/auth/') || cleanPath.startsWith('/notifications/')) {
    return null;
  }

  for (const pat of ENTITY_PATTERNS) {
    const match = cleanPath.match(pat.regex);
    if (!match) continue;

    const urlId = match[1] || '';
    const rawData = responseBody?.data;
    const firstDoc = Array.isArray(rawData) ? rawData[0] : rawData?.item || rawData;
    const targetId = String(urlId || firstDoc?._id || '');
    if (!/^[a-f0-9]{24}$/i.test(targetId)) return null;

    let operation = pat.forceOp || '';
    if (!operation) {
      if (upperMethod === 'POST' && !urlId) {
        operation = 'create';
      } else if (upperMethod === 'DELETE' && urlId) {
        operation = rawData?.deactivatedInstead ? 'deactivate' : 'delete';
      } else if ((upperMethod === 'PATCH' || upperMethod === 'PUT') && urlId) {
        operation = 'update';
      }
    }
    if (!operation) return null;

    const recordDisplay =
      firstDoc?.code ||
      firstDoc?.requestCode ||
      firstDoc?.documentNumber ||
      firstDoc?.titleVi ||
      firstDoc?.title ||
      firstDoc?.name ||
      firstDoc?.fullName ||
      firstDoc?.originalName ||
      '';

    const opVerb =
      operation === 'delete'
        ? 'Xóa'
        : operation === 'deactivate'
          ? 'Ngừng sử dụng'
          : operation === 'create'
            ? 'Tạo mới'
            : 'Cập nhật';

    return {
      type: 'mutation',
      entityKey: pat.entityKey,
      entityLabel: pat.label,
      targetId,
      operation,
      recordDisplay,
      description: `${opVerb} ${pat.label}${recordDisplay ? ` (${recordDisplay})` : ''}`,
      timestamp: Date.now(),
    };
  }

  return null;
}

export const useUndoStore = create((set, get) => ({
  mutationStack: [],
  routeHistory: [],
  isUndoing: false,

  pushRoute: (fullPath) => {
    if (!fullPath || fullPath.startsWith('/dang-nhap')) return;
    set((state) => {
      const last = state.routeHistory[state.routeHistory.length - 1];
      if (last === fullPath) return state;
      return {
        routeHistory: [...state.routeHistory.slice(-24), fullPath],
      };
    });
  },

  pushMutation: (entry) => {
    if (!entry) return;
    const item = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      ...entry,
    };
    set((state) => ({
      mutationStack: [item, ...state.mutationStack].slice(0, MAX_UNDO_HISTORY),
    }));
    return item;
  },

  clearUndoAll: () => set({ mutationStack: [], routeHistory: [], isUndoing: false }),

  /**
   * Thực thi Hoàn tác (Ctrl + Z):
   * 1. Nếu có thao tác dữ liệu (Xóa / Sửa / Tạo mới) trong phiên -> gọi POST /api/undo để khôi phục dữ liệu & làm tươi bảng.
   * 2. Nếu chưa có thao tác dữ liệu nào nhưng đã chuyển qua nhiều trang -> quay lại trang trước đó (Back navigation).
   */
  undoLast: async ({ executeUndoRequest, navigate } = {}) => {
    const { mutationStack, routeHistory, isUndoing } = get();
    if (isUndoing) return false;

    if (mutationStack.length > 0 && typeof executeUndoRequest === 'function') {
      const [latest, ...rest] = mutationStack;
      set({ isUndoing: true });
      try {
        const res = await executeUndoRequest({
          entityKey: latest.entityKey,
          targetId: latest.targetId,
          operation: latest.operation,
          label: latest.recordDisplay,
        });
        set({ mutationStack: rest, isUndoing: false });
        await queryClient.invalidateQueries();
        toast.info(res?.message || `Đã hoàn tác: ${latest.description}`, {
          title: 'Đã hoàn tác (Ctrl + Z)',
        });
        return true;
      } catch (err) {
        // Nếu bản ghi không còn hoàn tác được nữa thì bỏ khỏi đỉnh ngăn xếp để không kẹt lần Ctrl+Z sau
        set({ mutationStack: rest, isUndoing: false });
        toast.error(err?.message || 'Không thể hoàn tác thao tác vừa rồi.', {
          title: 'Hoàn tác không thành công',
        });
        return false;
      }
    }

    if (routeHistory.length >= 2 && typeof navigate === 'function') {
      const nextHistory = routeHistory.slice(0, -1);
      const previousPath = nextHistory[nextHistory.length - 1];
      set({ routeHistory: nextHistory });
      navigate(previousPath);
      toast.info('Đã quay lại màn hình làm việc trước đó.', {
        title: 'Quay lại (Ctrl + Z)',
        duration: 2400,
      });
      return true;
    }

    toast.info('Chưa có thao tác dữ liệu hoặc trang trước đó để hoàn tác.', {
      title: 'Hoàn tác (Ctrl + Z)',
      duration: 2600,
    });
    return false;
  },
}));
