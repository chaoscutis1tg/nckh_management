import { normalizeVietnamese } from '../../shared/utils/vietnamese.js';

export const PRODUCT_CATEGORY_LABELS = {
  project: 'Đề tài & Nhiệm vụ KHCN (M04)',
  student_project: 'Hướng dẫn NCKH Sinh viên (M05)',
  journal: 'Bài báo Tạp chí Khoa học (M06)',
  proceeding: 'Bài báo Kỷ yếu Hội thảo (M06)',
  teaching_material: 'Tài liệu Giảng dạy & Sách (M07)',
  ip_asset: 'Văn bằng Sở hữu Trí tuệ (M08)',
};

const LEAD_ROLES = new Set([
  'chu_nhiem',
  'chu_bien',
  'tac_gia_chinh',
  'tac_gia_lien_he',
  'gvhd_1',
]);

const round2 = (num) => Math.round((Number(num) + Number.EPSILON) * 100) / 100;
const round4 = (num) => Math.round((Number(num) + Number.EPSILON) * 10000) / 10000;

/**
 * Tách năm bắt đầu từ chuỗi năm học (VD: '2026-2027' -> 2026).
 */
export const parseStartYearFromAcademicYear = (academicYear = '') => {
  const m = String(academicYear).match(/\d{4}/);
  return m ? Number(m[0]) : new Date().getFullYear();
};

/**
 * Chia tỷ lệ điểm & giờ chuẩn cho danh sách thành viên đóng góp trên 1 sản phẩm (UC12):
 * - Đảm bảo tổng tỷ lệ của toàn bộ thành viên <= 1.0 (100%), tuyệt đối KHÔNG vượt trần sản phẩm.
 * - Hỗ trợ chế độ thưởng vai trò chính (lead_bonus) hoặc chia đều (equal_split).
 */
export function distributeProductCredits(contributors = [], rule) {
  if (!Array.isArray(contributors) || contributors.length === 0) {
    return [];
  }

  const totalCount = contributors.length;
  const stdHours = Math.max(0, Number(rule.standardHours) || 0);
  const stdPoints = Math.max(0, Number(rule.standardPoints) || 0);
  const mode = rule.distributionMode || 'lead_bonus';
  const leadBonusRatio = Math.min(1, Math.max(0, (Number(rule.leadBonusPercent) ?? 30) / 100));

  const enriched = contributors.map((c) => {
    const roles = Array.isArray(c.roles) ? c.roles : [c.role || 'thanh_vien'];
    const primaryRole = roles[0] || 'thanh_vien';
    const isLead = roles.some((r) => LEAD_ROLES.has(r));
    return { ...c, primaryRole, isLead };
  });

  const leadCount = enriched.filter((c) => c.isLead).length;
  const hasDistinctLeadAndCo =
    mode === 'lead_bonus' && totalCount > 1 && leadCount > 0 && leadCount < totalCount;

  const rawShares = enriched.map((c) => {
    if (totalCount === 1) return 1;
    if (!hasDistinctLeadAndCo) return 1 / totalCount;
    const basePart = (1 - leadBonusRatio) / totalCount;
    const leadPart = c.isLead ? leadBonusRatio / leadCount : 0;
    return leadPart + basePart;
  });

  let remainingHours = stdHours;
  let remainingPoints = stdPoints;

  return enriched.map((c, idx) => {
    const isLast = idx === totalCount - 1;
    const ratio = round4(rawShares[idx]);

    // Dòng cuối nhận phần dư (kẹp không vượt trần sản phẩm do làm tròn số thập phân)
    const hours = isLast
      ? round2(Math.max(0, remainingHours))
      : round2(Math.min(remainingHours, stdHours * rawShares[idx]));
    const points = isLast
      ? round2(Math.max(0, remainingPoints))
      : round2(Math.min(remainingPoints, stdPoints * rawShares[idx]));

    remainingHours = round2(remainingHours - hours);
    remainingPoints = round2(remainingPoints - points);

    return {
      ...c,
      shareRatio: ratio,
      convertedHours: hours,
      convertedPoints: points,
    };
  });
}

/**
 * Chọn quy tắc khớp có mức giờ chuẩn cao nhất (UC12: "khớp nhiều quy tắc thì lấy mức cao nhất").
 * Nếu không khớp quy tắc nào -> trả null để đưa vào danh sách cảnh báo (UC13: "không tự gán bằng 0").
 */
export function selectBestMatchingRule(product, activeRules = [], academicYear = '') {
  const candidates = activeRules.filter((rule) => {
    if (!rule.isActive) return false;
    if (rule.productCategory !== product.productCategory) return false;
    if (rule.academicYear && rule.academicYear !== 'ALL' && rule.academicYear !== academicYear) {
      return false;
    }

    const target = normalizeVietnamese(rule.subTypeMatch || 'ALL');
    if (!target || target === 'all') return true;

    return (product.matchTokens || []).some((tok) => normalizeVietnamese(tok) === target);
  });

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    if (b.standardHours !== a.standardHours) return b.standardHours - a.standardHours;
    if (b.standardPoints !== a.standardPoints) return b.standardPoints - a.standardPoints;
    // Ưu tiên quy tắc chuyên biệt hơn quy tắc 'ALL' khi bằng giờ
    const aIsAll = String(a.subTypeMatch).toUpperCase() === 'ALL' ? 0 : 1;
    const bIsAll = String(b.subTypeMatch).toUpperCase() === 'ALL' ? 0 : 1;
    return bIsAll - aIsAll;
  });

  return candidates[0];
}

/**
 * Chuẩn hóa hồ sơ sản phẩm từ các phân hệ M04 -> M08 thành định dạng thống nhất để quét quy đổi.
 */
export function normalizeEligibleProducts({
  projects = [],
  studentProjects = [],
  publications = [],
  teachingMaterials = [],
  ipAssets = [],
  unitMap = new Map(),
  personById = new Map(),
  personByName = new Map(),
}) {
  const vhbUnitNamesNorm = new Set(
    Array.from(unitMap.values()).map((u) => normalizeVietnamese(u.name || ''))
  );

  const resolvePersonUnit = (member, fallbackUnitId) => {
    const linked =
      (member.personId && personById.get(String(member.personId))) ||
      personByName.get(normalizeVietnamese(member.fullName || ''));

    const resolvedUnitId = linked?.unitId || fallbackUnitId || null;
    const unitDoc = resolvedUnitId ? unitMap.get(String(resolvedUnitId)) : null;

    // Xác định nhân sự thuộc Trường ĐH Victoria Hòa Bình hay chuyên gia / đồng tác giả ngoài trường
    let isInternalVhb = true;
    if (linked) {
      isInternalVhb = linked.isInternal !== false && !(linked.personType === 'expert' && linked.isInternal === false);
    } else if (member.unitName && String(member.unitName).trim()) {
      const memberUnitNorm = normalizeVietnamese(member.unitName);
      const looksLikeVhb =
        memberUnitNorm.includes('victoria hoa binh') ||
        memberUnitNorm.includes('vhb') ||
        vhbUnitNamesNorm.has(memberUnitNorm);
      if (!looksLikeVhb) {
        isInternalVhb = false;
      }
    }

    return {
      personId: linked?._id || member.personId || null,
      personCode: member.code || linked?.code || '',
      personName: member.fullName || linked?.fullName || 'Chưa rõ họ tên',
      academicDegree: member.academicDegree || linked?.academicDegree || '',
      unitId: isInternalVhb ? unitDoc?._id || resolvedUnitId || null : null,
      unitCode: isInternalVhb ? unitDoc?.code || '' : 'NGOAI_TRUONG',
      unitName: isInternalVhb ? unitDoc?.name || member.unitName || '' : member.unitName || 'Ngoài trường',
      isInternalVhb,
    };
  };

  const list = [];

  for (const p of projects) {
    list.push({
      productCategory: 'project',
      sourceId: p._id,
      sourceCode: p.code,
      sourceTitle: p.titleVi,
      sourceSubType: p.level || 'Cấp Trường',
      matchTokens: [p.level, p.recordCategory].filter(Boolean),
      unitId: p.unitId,
      contributors: (p.members || []).map((m) => ({
        ...resolvePersonUnit(m, p.unitId),
        role: m.role || 'thanh_vien',
      })),
    });
  }

  // NCKH Sinh viên: Tính giờ hướng dẫn cho Giảng viên hướng dẫn (supervisors)
  for (const sp of studentProjects) {
    list.push({
      productCategory: 'student_project',
      sourceId: sp._id,
      sourceCode: sp.code,
      sourceTitle: sp.titleVi,
      sourceSubType: sp.projectType || 'de_tai_nckh',
      matchTokens: [sp.projectType, sp.awards?.school ? `school_${sp.awards.school}` : ''].filter(
        Boolean
      ),
      unitId: sp.unitId,
      contributors: (sp.supervisors || []).map((m) => ({
        ...resolvePersonUnit(m, sp.unitId),
        role: m.role || 'gvhd_1',
      })),
    });
  }

  for (const pub of publications) {
    const isJournal = pub.publicationType === 'journal';
    const tokens = isJournal
      ? [...(pub.journalClassifications || [])]
      : [pub.proceedingLevel].filter(Boolean);
    const subLabel = isJournal
      ? (pub.journalClassifications || []).join(', ') || 'Tạp chí khoa học'
      : pub.proceedingLevel || 'Kỷ yếu hội thảo';

    list.push({
      productCategory: isJournal ? 'journal' : 'proceeding',
      sourceId: pub._id,
      sourceCode: pub.code,
      sourceTitle: pub.title,
      sourceSubType: subLabel,
      matchTokens: tokens,
      unitId: pub.unitId,
      contributors: (pub.authors || []).map((a) => ({
        ...resolvePersonUnit(a, pub.unitId),
        roles: a.roles?.length ? a.roles : ['dong_tac_gia'],
      })),
    });
  }

  for (const tm of teachingMaterials) {
    list.push({
      productCategory: 'teaching_material',
      sourceId: tm._id,
      sourceCode: tm.code,
      sourceTitle: tm.title,
      sourceSubType: tm.materialType,
      matchTokens: [tm.materialType, tm.editionType].filter(Boolean),
      unitId: tm.unitId,
      contributors: (tm.members || []).map((m) => ({
        ...resolvePersonUnit(m, tm.unitId),
        role: m.role || 'thanh_vien',
      })),
    });
  }

  for (const ip of ipAssets) {
    list.push({
      productCategory: 'ip_asset',
      sourceId: ip._id,
      sourceCode: ip.code,
      sourceTitle: ip.name,
      sourceSubType: ip.ipType,
      matchTokens: [ip.ipType].filter(Boolean),
      unitId: ip.unitId,
      contributors: (ip.authors || []).map((a) => ({
        ...resolvePersonUnit(a, ip.unitId),
        role: a.role || 'dong_tac_gia',
      })),
    });
  }

  return list;
}

/**
 * Chạy thuật toán quy đổi tổng thể cho cả Tính thử (Dry-run) và Chốt chính thức (Finalize - UC13).
 */
export function executeConversionCalculation({ products = [], rules = [], academicYear = '' }) {
  const allocations = [];
  const unmatchedProducts = [];
  let matchedProductCount = 0;

  for (const product of products) {
    if (!product.contributors || product.contributors.length === 0) {
      unmatchedProducts.push({
        productCategory: product.productCategory,
        categoryLabel: PRODUCT_CATEGORY_LABELS[product.productCategory] || product.productCategory,
        sourceId: product.sourceId,
        sourceCode: product.sourceCode,
        sourceTitle: product.sourceTitle,
        sourceSubType: product.sourceSubType,
        reason: 'Hồ sơ chưa khai báo thành viên / tác giả / giảng viên hướng dẫn thụ hưởng.',
      });
      continue;
    }

    const matchedRule = selectBestMatchingRule(product, rules, academicYear);
    if (!matchedRule) {
      unmatchedProducts.push({
        productCategory: product.productCategory,
        categoryLabel: PRODUCT_CATEGORY_LABELS[product.productCategory] || product.productCategory,
        sourceId: product.sourceId,
        sourceCode: product.sourceCode,
        sourceTitle: product.sourceTitle,
        sourceSubType: product.sourceSubType,
        reason: `Chưa có quy tắc quy đổi khớp loại "${product.sourceSubType || 'Chưa phân loại'}".`,
      });
      continue;
    }

    matchedProductCount += 1;
    const shares = distributeProductCredits(product.contributors, matchedRule);

    for (const share of shares) {
      // Quy chế VHB: Chia giờ theo tổng N tác giả thực tế trên công trình, nhưng chỉ lưu giờ cho nhân sự nội bộ VHB
      if (share.isInternalVhb === false) {
        continue;
      }
      allocations.push({
        academicYear,
        personId: share.personId,
        personCode: share.personCode,
        personName: share.personName,
        personNameNormalized: normalizeVietnamese(share.personName),
        academicDegree: share.academicDegree,
        unitId: share.unitId,
        unitCode: share.unitCode,
        unitName: share.unitName,
        contributorRole: share.primaryRole,
        isLeadContributor: share.isLead,
        productCategory: product.productCategory,
        sourceId: product.sourceId,
        sourceCode: product.sourceCode,
        sourceTitle: product.sourceTitle,
        sourceTitleNormalized: normalizeVietnamese(product.sourceTitle),
        sourceSubType: product.sourceSubType,
        ruleId: matchedRule._id,
        ruleGroupCode: matchedRule.ruleGroupCode,
        ruleVersion: matchedRule.version,
        ruleName: matchedRule.name,
        productStandardPoints: matchedRule.standardPoints,
        productStandardHours: matchedRule.standardHours,
        shareRatio: share.shareRatio,
        convertedPoints: share.convertedPoints,
        convertedHours: share.convertedHours,
      });
    }
  }

  // Gom nhóm tổng hợp theo từng nhân sự để xem trước trên Dry-run
  const lecturerMap = new Map();
  for (const row of allocations) {
    const key = row.personId ? String(row.personId) : row.personNameNormalized;
    const existing = lecturerMap.get(key) || {
      key,
      personId: row.personId,
      personCode: row.personCode,
      personName: row.personName,
      academicDegree: row.academicDegree,
      unitCode: row.unitCode,
      unitName: row.unitName,
      productCount: 0,
      totalPoints: 0,
      totalHours: 0,
    };
    existing.productCount += 1;
    existing.totalPoints = round2(existing.totalPoints + row.convertedPoints);
    existing.totalHours = round2(existing.totalHours + row.convertedHours);
    lecturerMap.set(key, existing);
  }

  const lecturerSummary = Array.from(lecturerMap.values()).sort(
    (a, b) => b.totalHours - a.totalHours
  );

  const totalHours = round2(allocations.reduce((s, r) => s + r.convertedHours, 0));
  const totalPoints = round2(allocations.reduce((s, r) => s + r.convertedPoints, 0));

  return {
    summary: {
      academicYear,
      totalEligibleProducts: products.length,
      matchedProductCount,
      unmatchedProductCount: unmatchedProducts.length,
      totalAllocations: allocations.length,
      totalLecturers: lecturerSummary.length,
      totalHours,
      totalPoints,
    },
    lecturerSummary,
    allocations,
    unmatchedProducts,
  };
}
