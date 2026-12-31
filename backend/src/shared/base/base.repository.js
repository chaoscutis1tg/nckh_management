import mongoose from 'mongoose';
import { PAGINATION } from '../../config/constants.js';
import { invalidateDashboardCache } from '../../modules/system/dashboardCache.service.js';
import { ApiError } from '../utils/apiResponse.js';
import { buildRoleScopeFilter, maskListForUser, maskRecordForUser } from '../utils/scopeFilter.js';
import { normalizeVietnamese } from '../utils/vietnamese.js';

const MAX_KEYWORD_LEN = 120;
const QUERY_MAX_TIME_MS = 5000;

const SAFE_SORT_PRESETS = {
  updated_desc: { updatedAt: -1, createdAt: -1 },
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  code_asc: { code: 1, createdAt: -1 },
  code_desc: { code: -1, createdAt: -1 },
  title_asc: { titleNormalized: 1, nameNormalized: 1, fullNameNormalized: 1, createdAt: -1 },
  title_desc: { titleNormalized: -1, nameNormalized: -1, fullNameNormalized: -1, createdAt: -1 },
  budget_desc: { budget: -1, updatedAt: -1 },
  budget_asc: { budget: 1, updatedAt: -1 },
  disbursed_desc: { disbursedAmount: -1, budget: -1 },
  disbursed_asc: { disbursedAmount: 1, budget: -1 },
  deadline_asc: { endDate: 1, updatedAt: -1 },
  year_desc: { publishYear: -1, eventYear: -1, establishedYear: -1, issueYear: -1, academicYear: -1, createdAt: -1 },
  year_asc: { publishYear: 1, eventYear: 1, establishedYear: 1, issueYear: 1, academicYear: 1, createdAt: 1 },
  issued_desc: { issuedDate: -1, updatedAt: -1 },
  issued_asc: { issuedDate: 1, updatedAt: -1 },
  hours_desc: { convertedHours: -1, standardHours: -1, createdAt: -1 },
  hours_asc: { convertedHours: 1, standardHours: 1, createdAt: -1 },
  amount_desc: { amount: -1, createdAt: -1 },
  amount_asc: { amount: 1, createdAt: -1 },
  installment_asc: { installmentNo: 1, createdAt: -1 },
};

export function resolveSafeSort(sortBy, fallbackSort = { createdAt: -1 }) {
  if (!sortBy || typeof sortBy !== 'string') return fallbackSort;
  return SAFE_SORT_PRESETS[sortBy.trim()] || fallbackSort;
}

/**
 * Lớp truy xuất dữ liệu nền dùng chung cho toàn bộ 11 phân hệ (DRY & High-Scale Optimized):
 * - Phân trang server-side bắt buộc chuẩn 10–100 dòng (Mục 9)
 * - Tự động ẩn bản ghi xóa mềm (deletedAt: null) khớp chỉ mục đầu ESR
 * - Tìm kiếm không dấu tiếng Việt chống ReDoS, giới hạn độ dài từ khóa và thời gian thực thi (.maxTimeMS)
 * - Chỉ trả Plain Object (.lean()) cho luồng đọc để giảm 60–75% RAM & CPU serialize
 * - Kiểm tra xung đột cập nhật đồng thời (Optimistic Concurrency - UC06)
 */
export class BaseRepository {
  constructor(
    Model,
    {
      defaultSearchFields = ['nameNormalized', 'code'],
      defaultListSelect = '',
      scopeConfig = null,
    } = {}
  ) {
    this.Model = Model;
    this.defaultSearchFields = defaultSearchFields;
    this.defaultListSelect = defaultListSelect;
    this.scopeConfig = scopeConfig;
  }

  async paginate({
    page = PAGINATION.DEFAULT_PAGE,
    limit = PAGINATION.DEFAULT_LIMIT,
    keyword = '',
    searchFields = this.defaultSearchFields,
    filters = {},
    extraClauses = [],
    sort = { createdAt: -1 },
    sortBy = '',
    select = this.defaultListSelect,
    populate = null,
    includeDeleted = false,
    user = null,
    viewScope = '',
  } = {}) {
    const safePage = Math.max(1, Number(page) || PAGINATION.DEFAULT_PAGE);
    const safeLimit = Math.min(
      PAGINATION.MAX_LIMIT,
      Math.max(PAGINATION.MIN_LIMIT, Number(limit) || PAGINATION.DEFAULT_LIMIT)
    );
    const resolvedSort = resolveSafeSort(sortBy, sort);

    // Đặt deletedAt đứng đầu filter để tận dụng tối đa chỉ mục kép ESR { deletedAt: 1, ... }
    const query = this.buildScopedQuery({
      filters,
      extraClauses,
      keyword,
      searchFields,
      includeDeleted,
      user,
      viewScope,
    });

    const skip = (safePage - 1) * safeLimit;
    let findQuery = this.Model.find(query)
      .sort(resolvedSort)
      .skip(skip)
      .limit(safeLimit)
      .maxTimeMS(QUERY_MAX_TIME_MS);

    if (select) findQuery = findQuery.select(select);
    if (populate) findQuery = findQuery.populate(populate);

    const [items, total] = await Promise.all([
      findQuery.lean(),
      this.Model.countDocuments(query).maxTimeMS(QUERY_MAX_TIME_MS),
    ]);

    return {
      items: user ? maskListForUser(items, user) : items,
      meta: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.max(1, Math.ceil(total / safeLimit)),
      },
    };
  }

  buildScopedQuery({
    filters = {},
    extraClauses = [],
    keyword = '',
    searchFields = this.defaultSearchFields,
    includeDeleted = false,
    user = null,
    viewScope = '',
  } = {}) {
    const query = {};
    if (!includeDeleted) {
      query.deletedAt = null;
    }
    Object.assign(query, filters);

    const trimmedKw = String(keyword || '').trim().slice(0, MAX_KEYWORD_LEN);
    const andClauses = [];

    if (trimmedKw) {
      const normalized = normalizeVietnamese(trimmedKw);
      const escapedRaw = trimmedKw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const escapedNorm = normalized.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

      andClauses.push({
        $or: searchFields.map((field) => ({
          [field]: {
            $regex: field.endsWith('Normalized') ? escapedNorm : escapedRaw,
            $options: 'i',
          },
        })),
      });
    }

    if (user && this.scopeConfig) {
      const scopeFilter = buildRoleScopeFilter(user, {
        ...this.scopeConfig,
        viewScope,
      });
      const { $or: scopeOr, ...restScope } = scopeFilter;
      Object.assign(query, restScope);
      if (scopeOr) {
        andClauses.push({ $or: scopeOr });
      }
    }

    if (Array.isArray(extraClauses)) {
      for (const clause of extraClauses) {
        if (clause && Object.keys(clause).length > 0) {
          andClauses.push(clause);
        }
      }
    }

    if (andClauses.length === 1 && andClauses[0].$or && !query.$and) {
      query.$or = andClauses[0].$or;
    } else if (andClauses.length >= 1) {
      query.$and = [...(query.$and || []), ...andClauses];
    }

    return query;
  }

  async findByIdOrFail(id, { includeDeleted = false, populate = null, lean = false, user = null } = {}) {
    if (!id || !mongoose.Types.ObjectId.isValid(String(id))) {
      throw new ApiError(400, 'Mã định danh hồ sơ không đúng định dạng hợp lệ.');
    }

    const filter = this.buildScopedQuery({
      filters: { _id: id },
      includeDeleted,
      user,
    });

    let q = this.Model.findOne(filter);
    if (populate) q = q.populate(populate);
    if (lean) q = q.lean();
    const doc = await q;

    if (!doc) {
      throw new ApiError(404, 'Không tìm thấy hồ sơ yêu cầu hoặc bạn không có quyền truy cập hồ sơ này.');
    }
    if (user) {
      return lean ? maskRecordForUser(doc, user) : maskRecordForUser(doc.toObject(), user);
    }
    return doc;
  }

  async create(payload, actorId = null) {
    const created = await this.Model.create({
      ...payload,
      createdBy: actorId,
      updatedBy: actorId,
    });
    invalidateDashboardCache();
    return created;
  }

  async updateById(id, payload, { actorId = null, expectedUpdatedAt = null } = {}) {
    const doc = await this.findByIdOrFail(id);
    const beforeSnapshot = doc.toObject ? doc.toObject() : { ...doc };

    // UC06: Phát hiện người khác vừa sửa hồ sơ
    if (
      expectedUpdatedAt &&
      doc.updatedAt &&
      new Date(expectedUpdatedAt).getTime() !== new Date(doc.updatedAt).getTime()
    ) {
      throw new ApiError(
        409,
        'Hồ sơ vừa được người dùng khác cập nhật. Vui lòng tải lại dữ liệu mới nhất trước khi lưu.'
      );
    }

    Object.assign(doc, payload, { updatedBy: actorId });
    const saved = await doc.save();
    invalidateDashboardCache();
    // Đính kèm bản chụp trước khi sửa (non-enumerable, không làm thay đổi JSON trả về client) để phục vụ Hoàn tác Ctrl+Z
    Object.defineProperty(saved, '__beforeSnapshot', {
      value: beforeSnapshot,
      enumerable: false,
    });
    return saved;
  }

  async softDelete(id, actorId = null) {
    const doc = await this.findByIdOrFail(id);
    doc.deletedAt = new Date();
    doc.deletedBy = actorId;
    const saved = await doc.save();
    invalidateDashboardCache();
    return saved;
  }

  async restore(id, actorId = null) {
    const doc = await this.findByIdOrFail(id, { includeDeleted: true });
    doc.deletedAt = null;
    doc.deletedBy = null;
    doc.updatedBy = actorId;
    const saved = await doc.save();
    invalidateDashboardCache();
    return saved;
  }
}
