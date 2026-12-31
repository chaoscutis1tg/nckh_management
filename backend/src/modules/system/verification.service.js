import {
  buildOfficialCertificateMeta,
  parseCertificateSerialLookup,
} from '../../shared/utils/certificateSerial.js';
import { formatPersonWithDegree } from '../../shared/utils/personFormat.js';
import { IpAsset } from '../ip-events/ipAsset.model.js';
import { OfficialDocument } from '../documents/document.model.js';
import { Project } from '../projects/project.model.js';
import { Publication } from '../publications/publication.model.js';
import { StudentProject } from '../student-projects/studentProject.model.js';
import { TeachingMaterial } from '../teaching-materials/teachingMaterial.model.js';
import { getRuntimeSettings } from './systemSetting.service.js';

const PROJECT_STATUS_LABELS = {
  de_xuat: 'Đang chờ xét duyệt đề xuất',
  thuyet_minh: 'Đã qua sơ duyệt cấp Khoa',
  dang_thuc_hien: 'Đang triển khai thực hiện',
  da_nghiem_thu: 'Đã nghiệm thu chính thức',
  tam_dung: 'Đang tạm dừng',
  huy_bo: 'Đã hủy bỏ',
};

const MATERIAL_TYPE_LABELS = {
  giao_trinh: 'Giáo trình đại học',
  bai_giang: 'Bài giảng học phần',
  chuyen_khao: 'Sách chuyên khảo',
  tham_khao: 'Sách tham khảo',
  hoc_lieu_so: 'Học liệu số / E-Learning',
  de_cuong_hoc_phan: 'Đề cương chi tiết học phần',
};

const MATERIAL_STATUS_LABELS = {
  dang_bien_soan: 'Đang biên soạn',
  cho_nghiem_thu: 'Đang chờ nghiệm thu',
  da_nghiem_thu: 'Đã nghiệm thu Hội đồng',
  da_xuat_ban: 'Đã xuất bản & lưu hành chính thức',
  tam_dung: 'Tạm dừng',
};

const IP_TYPE_LABELS = {
  sang_che: 'Bằng độc quyền sáng chế',
  giai_phap_huu_ich: 'Bằng độc quyền giải pháp hữu ích',
  kieu_dang_cong_nghiep: 'Kiểu dáng công nghiệp',
  nhan_hieu: 'Nhãn hiệu bảo hộ',
  quyen_tac_gia: 'Giấy chứng nhận Quyền tác giả / Phần mềm',
};

const IP_STATUS_LABELS = {
  da_nop_don: 'Đã nộp đơn đăng ký',
  chap_nhan_hop_le: 'Đã chấp nhận đơn hợp lệ',
  tham_dinh_noi_dung: 'Đang thẩm định nội dung',
  da_cap_bang: 'Đã cấp văn bằng / Giấy chứng nhận bảo hộ',
  tu_choi_huy: 'Đơn từ chối / Hủy',
};

const DOC_STATUS_LABELS = {
  con_hieu_luc: 'Đang còn hiệu lực thi hành',
  chua_hieu_luc: 'Chưa đến ngày bắt đầu hiệu lực',
  het_hieu_luc: 'Đã hết hiệu lực',
  bi_thay_the: 'Đã được thay thế bởi văn bản mới',
};

const AWARD_LABELS = {
  nhat: 'Giải Nhất',
  nhi: 'Giải Nhì',
  ba: 'Giải Ba',
  khuyen_khich: 'Giải Khuyến khích',
};

function sanitizeLookupToken(rawInput = '') {
  let text = String(rawInput || '').trim();
  if (!text) return '';
  if (text.toUpperCase().startsWith('VHB-VERIFY|')) {
    const parts = text.split('|');
    if (parts[1]) text = parts[1].trim();
  }
  const urlMatch = text.match(/\/xac-thuc\/([^?#\s]+)/i);
  if (urlMatch?.[1]) {
    try {
      text = decodeURIComponent(urlMatch[1]).trim();
    } catch {
      text = urlMatch[1].trim();
    }
  }
  return text.slice(0, 80);
}

function attachCertificateFields(baseRecord, extra = {}) {
  const certMeta = buildOfficialCertificateMeta({
    code: baseRecord.code,
    academicYear: baseRecord.academicYear,
    gradeCode: extra.gradeCode || '',
    gradeLabel: baseRecord.gradeLabel || '',
    awardsText: baseRecord.awardsText || '',
    awards: extra.awards || null,
    categoryKey: baseRecord.categoryKey,
  });
  return {
    ...baseRecord,
    certificateSerial: certMeta.certificateSerial,
    registryBookNo: certMeta.registryBookNo,
    certificateMeta: certMeta,
  };
}

function matchesSerialConstraint(resultRecord, parsedSerial) {
  if (!parsedSerial) return true;
  if (!parsedSerial.checksumValid) return false;
  // Đảm bảo tiền tố GK-VHB / GCN-VHB khớp đúng loại văn bằng thực tế của hồ sơ
  const actualSerial = resultRecord?.certificateMeta?.certificateSerial || '';
  if (parsedSerial.providedChecksum) {
    const normalizedInputSerial = `${parsedSerial.docPrefix}/${parsedSerial.year}/${parsedSerial.recPrefix}${parsedSerial.unitSegment}-${parsedSerial.seq}-${parsedSerial.providedChecksum}`;
    return actualSerial === normalizedInputSerial;
  }
  return actualSerial.startsWith(
    `${parsedSerial.docPrefix}/${parsedSerial.year}/${parsedSerial.recPrefix}${parsedSerial.unitSegment}-${parsedSerial.seq}`
  );
}

/**
 * Tra cứu & Xác thực Công khai Hồ sơ KHCN qua Số hiệu Giấy khen (`GK-VHB/...`), Số hiệu GCN (`GCN-VHB/...`),
 * Mã Hồ sơ, Số Quyết định, Số Hợp đồng, Số Văn bằng, DOI hoặc ISBN.
 * Tuân thủ nghiêm Nghị định 13/2023/NĐ-CP: ẩn tuyệt đối kinh phí, số tiền giải ngân, SĐT, Email và STK ngân hàng.
 */
export async function verifyPublicRecordByCode(rawCode = '') {
  let token = sanitizeLookupToken(rawCode);
  if (!token || token.length < 3) {
    return null;
  }

  const parsedSerial = parseCertificateSerialLookup(token);
  if (parsedSerial) {
    if (!parsedSerial.checksumValid) {
      return null;
    }
    token = parsedSerial.candidateRecordCode;
  }

  const upper = token.toUpperCase();
  const lower = token.toLowerCase();
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const exactCi = { $regex: `^${escaped}$`, $options: 'i' };

  const settings = await getRuntimeSettings();
  const issuer = {
    schoolName: settings.schoolName || 'Trường Đại học Victoria Hòa Bình',
    departmentName: settings.departmentName || 'Phòng Quản lý Khoa học và Xuất bản',
    verifiedAt: new Date().toISOString(),
  };

  // 1. Đề tài & Nhiệm vụ KHCN Giảng viên (M04)
  const proj = await Project.findOne({
    deletedAt: null,
    $or: [
      { code: upper },
      { contractNumber: exactCi },
      { assignmentDecisionNo: exactCi },
      { 'councilEvaluation.decisionNumber': exactCi },
    ],
  })
    .populate('unitId', 'code name')
    .select(
      'code recordCategory titleVi titleEn level field academicYear status unitId members contractNumber assignmentDecisionNo councilEvaluation proposalWorkflow'
    )
    .lean();

  if (proj) {
    const leader =
      (proj.members || []).find((m) => m.role === 'chu_nhiem') || proj.members?.[0] || {};
    const coMembers = (proj.members || [])
      .filter((m) => m !== leader)
      .map((m) => formatPersonWithDegree(m.academicDegree, m.fullName));
    const decisionNo =
      proj.councilEvaluation?.decisionNumber ||
      proj.assignmentDecisionNo ||
      proj.proposalWorkflow?.officialDecisionNo ||
      '';

    const built = attachCertificateFields(
      {
        found: true,
        categoryKey: 'lecturer_project',
        recordTypeLabel:
          proj.recordCategory === 'nhiem_vu'
            ? 'Nhiệm vụ KH&CN Đặt hàng (Giảng viên)'
            : 'Đề tài Nghiên cứu Khoa học Giảng viên',
        code: proj.code,
        title: proj.titleVi,
        titleEn: proj.titleEn || '',
        unitName: proj.unitId?.name || leader.unitName || issuer.schoolName,
        academicYear: proj.academicYear || '—',
        levelOrVenue: proj.level || 'Cấp Trường',
        field: proj.field || '',
        status: proj.status,
        statusLabel: PROJECT_STATUS_LABELS[proj.status] || proj.status,
        isOfficiallyVerified:
          proj.status === 'da_nghiem_thu' || proj.status === 'dang_thuc_hien',
        leaderLabel: 'Chủ nhiệm đề tài',
        leaderName: formatPersonWithDegree(leader.academicDegree, leader.fullName) || '—',
        coContributors: coMembers,
        supervisors: [],
        decisionNumber: decisionNo,
        contractNumber: proj.contractNumber || '',
        gradeLabel: proj.councilEvaluation?.gradeLabel || '',
        averageScore: proj.councilEvaluation?.averageScore ?? null,
        awardsText: '',
        identifierExtra: '',
        issuer,
      },
      { gradeCode: proj.councilEvaluation?.gradeCode || '' }
    );
    return matchesSerialConstraint(built, parsedSerial) ? built : null;
  }

  // 2. Đề tài NCKH & Khởi nghiệp Sinh viên (M05)
  const stuProj = await StudentProject.findOne({
    deletedAt: null,
    $or: [
      { code: upper },
      { 'councilEvaluation.decisionNumber': exactCi },
      { 'proposalWorkflow.officialDecisionNo': exactCi },
    ],
  })
    .populate('unitId', 'code name')
    .select(
      'code projectType titleVi titleEn field academicYear status unitId members supervisors awards councilEvaluation proposalWorkflow'
    )
    .lean();

  if (stuProj) {
    const leader =
      (stuProj.members || []).find((m) => m.role === 'chu_nhiem') ||
      stuProj.members?.[0] ||
      {};
    const coMembers = (stuProj.members || [])
      .filter((m) => m !== leader)
      .map((m) => m.fullName)
      .filter(Boolean);
    const gvhds = (stuProj.supervisors || [])
      .map((s) => formatPersonWithDegree(s.academicDegree, s.fullName))
      .filter(Boolean);
    const awards = [
      stuProj.awards?.schoolAward && AWARD_LABELS[stuProj.awards.schoolAward]
        ? `${AWARD_LABELS[stuProj.awards.schoolAward]} Cấp Trường`
        : '',
      stuProj.awards?.ministryAward && AWARD_LABELS[stuProj.awards.ministryAward]
        ? `${AWARD_LABELS[stuProj.awards.ministryAward]} Cấp Bộ`
        : '',
      stuProj.awards?.otherAward || '',
    ]
      .filter(Boolean)
      .join(' · ');

    const built = attachCertificateFields(
      {
        found: true,
        categoryKey: 'student_project',
        recordTypeLabel:
          stuProj.projectType === 'khoi_nghiep'
            ? 'Dự án Khởi nghiệp Sinh viên'
            : 'Đề tài Nghiên cứu Khoa học Sinh viên',
        code: stuProj.code,
        title: stuProj.titleVi,
        titleEn: stuProj.titleEn || '',
        unitName: stuProj.unitId?.name || issuer.schoolName,
        academicYear: stuProj.academicYear || '—',
        levelOrVenue:
          stuProj.projectType === 'khoi_nghiep'
            ? 'Khởi nghiệp Đổi mới sáng tạo SV'
            : 'NCKH Sinh viên',
        field: stuProj.field || '',
        status: stuProj.status,
        statusLabel: PROJECT_STATUS_LABELS[stuProj.status] || stuProj.status,
        isOfficiallyVerified:
          stuProj.status === 'da_nghiem_thu' || stuProj.status === 'dang_thuc_hien',
        leaderLabel: 'Sinh viên chủ nhiệm đề tài',
        leaderName: leader.fullName || '—',
        coContributors: coMembers,
        supervisors: gvhds,
        decisionNumber:
          stuProj.councilEvaluation?.decisionNumber ||
          stuProj.proposalWorkflow?.officialDecisionNo ||
          '',
        contractNumber: '',
        gradeLabel: stuProj.councilEvaluation?.gradeLabel || '',
        averageScore: stuProj.councilEvaluation?.averageScore ?? null,
        awardsText: awards,
        identifierExtra: leader.studentClass ? `Lớp: ${leader.studentClass}` : '',
        issuer,
      },
      {
        gradeCode: stuProj.councilEvaluation?.gradeCode || '',
        awards: stuProj.awards || null,
      }
    );
    return matchesSerialConstraint(built, parsedSerial) ? built : null;
  }

  // 3. Công bố Khoa học (M06)
  const pub = await Publication.findOne({
    deletedAt: null,
    $or: [{ code: upper }, { doi: lower }],
  })
    .populate('unitId', 'code name')
    .select(
      'code publicationType title publishYear unitId authors doi journalName issn conferenceName isbn'
    )
    .lean();

  if (pub) {
    const leadAuthor =
      (pub.authors || []).find((a) => (a.roles || []).includes('tac_gia_chinh')) ||
      pub.authors?.[0] ||
      {};
    const coAuthors = (pub.authors || [])
      .filter((a) => a !== leadAuthor)
      .map((a) => formatPersonWithDegree(a.academicDegree, a.fullName));

    const built = attachCertificateFields({
      found: true,
      categoryKey: 'publication',
      recordTypeLabel:
        pub.publicationType === 'proceeding'
          ? 'Báo cáo Kỷ yếu Hội thảo Khoa học'
          : 'Bài báo Tạp chí Khoa học',
      code: pub.code,
      title: pub.title,
      titleEn: '',
      unitName: pub.unitId?.name || leadAuthor.unitName || issuer.schoolName,
      academicYear: String(pub.publishYear || '—'),
      levelOrVenue: pub.journalName || pub.conferenceName || 'Ấn phẩm khoa học',
      field: '',
      status: 'da_cong_bo',
      statusLabel: 'Đã công bố chính thức',
      isOfficiallyVerified: true,
      leaderLabel: 'Tác giả chính',
      leaderName: formatPersonWithDegree(leadAuthor.academicDegree, leadAuthor.fullName) || '—',
      coContributors: coAuthors,
      supervisors: [],
      decisionNumber: '',
      contractNumber: '',
      gradeLabel: '',
      averageScore: null,
      awardsText: '',
      identifierExtra: [
        pub.doi ? `DOI: ${pub.doi}` : '',
        pub.issn ? `ISSN: ${pub.issn}` : '',
        pub.isbn ? `ISBN: ${pub.isbn}` : '',
      ]
        .filter(Boolean)
        .join(' · '),
      issuer,
    });
    return matchesSerialConstraint(built, parsedSerial) ? built : null;
  }

  // 4. Tài liệu Giảng dạy & Sách (M07)
  const mat = await TeachingMaterial.findOne({
    deletedAt: null,
    $or: [{ code: upper }, { isbn: exactCi }],
  })
    .populate('unitId', 'code name')
    .select(
      'code materialType title publishYear status unitId members isbn publisher councilEvaluation'
    )
    .lean();

  if (mat) {
    const chief =
      (mat.members || []).find((m) => m.role === 'chu_bien') || mat.members?.[0] || {};
    const coEditors = (mat.members || [])
      .filter((m) => m !== chief)
      .map((m) => formatPersonWithDegree(m.academicDegree, m.fullName));

    const built = attachCertificateFields(
      {
        found: true,
        categoryKey: 'teaching_material',
        recordTypeLabel: MATERIAL_TYPE_LABELS[mat.materialType] || 'Tài liệu Giảng dạy & Sách',
        code: mat.code,
        title: mat.title,
        titleEn: '',
        unitName: mat.unitId?.name || chief.unitName || issuer.schoolName,
        academicYear: String(mat.publishYear || '—'),
        levelOrVenue: mat.publisher || 'Trường Đại học Victoria Hòa Bình',
        field: '',
        status: mat.status,
        statusLabel: MATERIAL_STATUS_LABELS[mat.status] || mat.status,
        isOfficiallyVerified:
          mat.status === 'da_nghiem_thu' || mat.status === 'da_xuat_ban',
        leaderLabel: 'Chủ biên',
        leaderName: formatPersonWithDegree(chief.academicDegree, chief.fullName) || '—',
        coContributors: coEditors,
        supervisors: [],
        decisionNumber: mat.councilEvaluation?.decisionNumber || '',
        contractNumber: '',
        gradeLabel: mat.councilEvaluation?.gradeLabel || '',
        averageScore: mat.councilEvaluation?.averageScore ?? null,
        awardsText: '',
        identifierExtra: mat.isbn ? `ISBN: ${mat.isbn}` : '',
        issuer,
      },
      { gradeCode: mat.councilEvaluation?.gradeCode || '' }
    );
    return matchesSerialConstraint(built, parsedSerial) ? built : null;
  }

  // 5. Văn bằng Sở hữu Trí tuệ (M08)
  const ip = await IpAsset.findOne({
    deletedAt: null,
    $or: [
      { code: upper },
      { certificateNumber: exactCi },
      { applicationNumber: exactCi },
    ],
  })
    .populate('unitId', 'code name')
    .select(
      'code name ipType applicationNumber certificateNumber publishYear ownerName unitId authors status'
    )
    .lean();

  if (ip) {
    const mainAuthor = ip.authors?.[0] || {};
    const coAuthors = (ip.authors || [])
      .slice(1)
      .map((a) => formatPersonWithDegree(a.academicDegree, a.fullName));

    const built = attachCertificateFields({
      found: true,
      categoryKey: 'ip_asset',
      recordTypeLabel: IP_TYPE_LABELS[ip.ipType] || 'Hồ sơ Sở hữu Trí tuệ',
      code: ip.code,
      title: ip.name,
      titleEn: '',
      unitName: ip.unitId?.name || ip.ownerName || issuer.schoolName,
      academicYear: String(ip.publishYear || '—'),
      levelOrVenue: ip.ownerName || issuer.schoolName,
      field: '',
      status: ip.status,
      statusLabel: IP_STATUS_LABELS[ip.status] || ip.status,
      isOfficiallyVerified: ip.status === 'da_cap_bang',
      leaderLabel: 'Tác giả chính',
      leaderName: formatPersonWithDegree(mainAuthor.academicDegree, mainAuthor.fullName) || '—',
      coContributors: coAuthors,
      supervisors: [],
      decisionNumber: ip.certificateNumber || '',
      contractNumber: '',
      gradeLabel: '',
      averageScore: null,
      awardsText: '',
      identifierExtra: [
        ip.certificateNumber ? `Số văn bằng/GCN: ${ip.certificateNumber}` : '',
        ip.applicationNumber ? `Số đơn: ${ip.applicationNumber}` : '',
      ]
        .filter(Boolean)
        .join(' · '),
      issuer,
    });
    return matchesSerialConstraint(built, parsedSerial) ? built : null;
  }

  // 6. Văn bản Quản lý KHCN (M10)
  const doc = await OfficialDocument.findOne({
    deletedAt: null,
    $or: [{ code: upper }, { documentNumber: exactCi }],
  })
    .select('code documentNumber title issuingAgency signerName issuedDate status replacedByNote')
    .lean();

  if (doc) {
    const built = attachCertificateFields({
      found: true,
      categoryKey: 'official_document',
      recordTypeLabel: 'Văn bản Quản lý Khoa học & Công nghệ',
      code: doc.code,
      title: doc.title,
      titleEn: '',
      unitName: doc.issuingAgency || issuer.schoolName,
      academicYear: doc.issuedDate
        ? String(new Date(doc.issuedDate).getFullYear())
        : '—',
      levelOrVenue: doc.issuingAgency || issuer.schoolName,
      field: '',
      status: doc.status,
      statusLabel: DOC_STATUS_LABELS[doc.status] || doc.status,
      isOfficiallyVerified: doc.status === 'con_hieu_luc',
      leaderLabel: 'Người ký ban hành',
      leaderName: doc.signerName || 'Lãnh đạo có thẩm quyền',
      coContributors: [],
      supervisors: [],
      decisionNumber: doc.documentNumber || '',
      contractNumber: '',
      gradeLabel: '',
      averageScore: null,
      awardsText: '',
      identifierExtra: doc.replacedByNote ? `Ghi chú hiệu lực: ${doc.replacedByNote}` : '',
      issuer,
    });
    return matchesSerialConstraint(built, parsedSerial) ? built : null;
  }

  return null;
}
