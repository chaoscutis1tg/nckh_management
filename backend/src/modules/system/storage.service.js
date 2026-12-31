import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import mongoose from 'mongoose';
import { ApiError } from '../../shared/utils/apiResponse.js';
import { UPLOAD_ROOT_DIR } from '../../shared/middlewares/upload.middleware.js';
import { Attachment } from '../attachments/attachment.model.js';
import { Catalog } from '../catalogs/catalog.model.js';
import { Unit } from '../catalogs/unit.model.js';
import { ConversionResult } from '../conversions/conversionResult.model.js';
import { ConversionRule } from '../conversions/conversionRule.model.js';
import { Disbursement } from '../disbursements/disbursement.model.js';
import { OfficialDocument } from '../documents/document.model.js';
import { Event } from '../ip-events/event.model.js';
import { IpAsset } from '../ip-events/ipAsset.model.js';
import { Person } from '../people/person.model.js';
import { Project } from '../projects/project.model.js';
import { Publication } from '../publications/publication.model.js';
import { ResearchGroup } from '../research-groups/researchGroup.model.js';
import { StudentProject } from '../student-projects/studentProject.model.js';
import { TeachingMaterial } from '../teaching-materials/teachingMaterial.model.js';
import { AuditLog } from './auditLog.model.js';
import { SystemSetting } from './systemSetting.model.js';
import { User } from './user.model.js';

const COLLECTION_REGISTRY = [
  { key: 'systemsettings', module: 'M01', label: 'Cấu hình vận hành hệ thống', Model: SystemSetting, softDelete: false },
  { key: 'users', module: 'M01', label: 'Tài khoản người dùng', Model: User, softDelete: true },
  { key: 'auditlogs', module: 'M01', label: 'Nhật ký hoạt động hệ thống', Model: AuditLog, softDelete: false },
  { key: 'units', module: 'M02', label: 'Đơn vị (Khoa / Viện / Phòng)', Model: Unit, softDelete: true },
  { key: 'catalogs', module: 'M02', label: 'Danh mục dùng chung & Định mức', Model: Catalog, softDelete: true },
  { key: 'people', module: 'M03', label: 'Hồ sơ Giảng viên, Chuyên gia & SV', Model: Person, softDelete: true },
  { key: 'projects', module: 'M04', label: 'Đề tài & Nhiệm vụ KHCN', Model: Project, softDelete: true },
  { key: 'studentprojects', module: 'M05', label: 'Đề tài NCKH Sinh viên', Model: StudentProject, softDelete: true },
  { key: 'publications', module: 'M06', label: 'Công bố Khoa học (Tạp chí & Kỷ yếu)', Model: Publication, softDelete: true },
  { key: 'teachingmaterials', module: 'M07', label: 'Giáo trình, Học liệu & Sách', Model: TeachingMaterial, softDelete: true },
  { key: 'ipassets', module: 'M08', label: 'Văn bằng Sở hữu Trí tuệ', Model: IpAsset, softDelete: true },
  { key: 'events', module: 'M08', label: 'Sự kiện Triển lãm & Hội thảo', Model: Event, softDelete: true },
  { key: 'researchgroups', module: 'M09', label: 'Nhóm Nghiên cứu', Model: ResearchGroup, softDelete: true },
  { key: 'officialdocuments', module: 'M10', label: 'Văn bản Quản lý KHCN', Model: OfficialDocument, softDelete: true },
  { key: 'conversionrules', module: 'M11', label: 'Quy tắc Quy đổi (Phiên bản)', Model: ConversionRule, softDelete: true },
  { key: 'conversionresults', module: 'M11', label: 'Kết quả Chốt giờ NCKH', Model: ConversionResult, softDelete: true },
  { key: 'disbursements', module: 'M04/M05', label: 'Đơn duyệt chi & Giải ngân 2 phía', Model: Disbursement, softDelete: true },
  { key: 'attachments', module: 'UC08', label: 'Tệp Minh chứng & Link Đám mây', Model: Attachment, softDelete: true },
];

/**
 * Quét đệ quy thư mục uploads/ (bao gồm cả cấu trúc uploads/YYYY/MM và tệp phẳng cũ).
 */
export function scanUploadDirectory(rootDir = UPLOAD_ROOT_DIR) {
  const files = [];
  if (!fs.existsSync(rootDir)) return files;

  const walk = (dir) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        const stat = fs.statSync(fullPath);
        const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/');
        files.push({
          relPath,
          fullPath,
          sizeBytes: stat.size,
          mtime: stat.mtime,
        });
      }
    }
  };

  walk(rootDir);
  return files;
}

export async function getSystemStorageOverview() {
  let dbStats = {
    dataSize: 0,
    storageSize: 0,
    indexSize: 0,
    objects: 0,
  };

  if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
    try {
      const raw = await mongoose.connection.db.stats();
      dbStats = {
        dataSize: raw.dataSize || 0,
        storageSize: raw.storageSize || 0,
        indexSize: raw.indexSize || 0,
        objects: raw.objects || 0,
      };
    } catch {
      // ignore if restricted
    }
  }

  const [collectionStats, attachmentBreakdown, allStoredDocs, allAvatarUsers] = await Promise.all([
    Promise.all(
      COLLECTION_REGISTRY.map(async (entry) => {
        if (!entry.softDelete) {
          const total = await entry.Model.countDocuments({});
          return {
            key: entry.key,
            module: entry.module,
            label: entry.label,
            activeCount: total,
            deletedCount: 0,
            totalCount: total,
          };
        }
        const [activeCount, deletedCount] = await Promise.all([
          entry.Model.countDocuments({ deletedAt: null }),
          entry.Model.countDocuments({ deletedAt: { $ne: null } }),
        ]);
        return {
          key: entry.key,
          module: entry.module,
          label: entry.label,
          activeCount,
          deletedCount,
          totalCount: activeCount + deletedCount,
        };
      })
    ),
    Attachment.aggregate([
      { $match: { deletedAt: null } },
      {
        $group: {
          _id: { $ifNull: ['$storageType', 'local'] },
          count: { $sum: 1 },
          totalBytes: { $sum: { $ifNull: ['$sizeBytes', 0] } },
        },
      },
    ]),
    Attachment.find({ storedName: { $ne: '' } }).select('storedName').lean(),
    User.find({ avatarStoredPath: { $ne: '' } }).select('avatarStoredPath').lean(),
  ]);

  const referencedSet = new Set([
    ...allStoredDocs.map((d) => String(d.storedName || '').replace(/\\/g, '/')),
    ...allAvatarUsers.map((u) => String(u.avatarStoredPath || '').replace(/\\/g, '/')),
  ].filter(Boolean));

  const diskFiles = scanUploadDirectory();
  let diskTotalBytes = 0;
  let orphanFilesCount = 0;
  let orphanBytes = 0;
  const folderMap = new Map();

  for (const f of diskFiles) {
    diskTotalBytes += f.sizeBytes;
    if (!referencedSet.has(f.relPath)) {
      orphanFilesCount += 1;
      orphanBytes += f.sizeBytes;
    }
    const parts = f.relPath.split('/');
    const bucket = parts.length >= 3 ? `${parts[0]}/${parts[1]}` : 'root';
    const cur = folderMap.get(bucket) || { folder: bucket, fileCount: 0, sizeBytes: 0 };
    cur.fileCount += 1;
    cur.sizeBytes += f.sizeBytes;
    folderMap.set(bucket, cur);
  }

  const byType = new Map(attachmentBreakdown.map((r) => [r._id, r]));
  const localAtt = byType.get('local') || { count: 0, totalBytes: 0 };
  const cloudAtt = byType.get('link') || { count: 0, totalBytes: 0 };

  const totalActiveRecords = collectionStats.reduce((s, c) => s + c.activeCount, 0);
  const totalSoftDeletedRecords = collectionStats.reduce((s, c) => s + c.deletedCount, 0);

  return {
    database: {
      name: mongoose.connection.name || 'nckh_vhb',
      dataSizeBytes: dbStats.dataSize,
      storageSizeBytes: dbStats.storageSize,
      indexSizeBytes: dbStats.indexSize,
      totalActiveRecords,
      totalSoftDeletedRecords,
    },
    evidenceStorage: {
      uploadDirectory: 'uploads/YYYY/MM',
      localActiveCount: localAtt.count,
      localActiveBytes: localAtt.totalBytes,
      cloudLinksCount: cloudAtt.count,
      diskFilesCount: diskFiles.length,
      diskTotalBytes,
      orphanFilesCount,
      orphanBytes,
      partitions: Array.from(folderMap.values()).sort((a, b) => b.folder.localeCompare(a.folder)),
    },
    collections: collectionStats,
  };
}

/**
 * Chỉ dọn dẹp các tệp rác/mồ côi trên ổ đĩa không được tham chiếu bởi bất kỳ bản ghi Attachment nào
 * (tuyệt đối bảo toàn cả các tệp của hồ sơ xóa mềm theo quy tắc UC07).
 */
export async function cleanupOrphanUploadFiles() {
  const [allStoredDocs, allAvatarUsers] = await Promise.all([
    Attachment.find({ storedName: { $ne: '' } }).select('storedName').lean(),
    User.find({ avatarStoredPath: { $ne: '' } }).select('avatarStoredPath').lean(),
  ]);
  const referencedSet = new Set([
    ...allStoredDocs.map((d) => String(d.storedName || '').replace(/\\/g, '/')),
    ...allAvatarUsers.map((u) => String(u.avatarStoredPath || '').replace(/\\/g, '/')),
  ].filter(Boolean));

  const diskFiles = scanUploadDirectory();
  let removedCount = 0;
  let freedBytes = 0;

  for (const f of diskFiles) {
    if (!referencedSet.has(f.relPath)) {
      try {
        fs.unlinkSync(f.fullPath);
        removedCount += 1;
        freedBytes += f.sizeBytes;
      } catch {
        // ignore locked file
      }
    }
  }

  return { removedCount, freedBytes };
}

/**
 * Dọn gọn nhật ký đăng nhập/đăng xuất thường nhật quá hạn lưu trữ (mặc định > 365 ngày)
 * nhưng giữ nguyên 100% lịch sử tạo/sửa/xóa/chốt giờ nghiệp vụ KHCN.
 */
export async function trimOldRoutineAuthLogs(retentionDays = 365) {
  const safeDays = Math.max(30, Number(retentionDays) || 365);
  const cutoff = new Date(Date.now() - safeDays * 24 * 60 * 60 * 1000);
  const result = await AuditLog.deleteMany({
    action: { $in: ['LOGIN', 'LOGOUT', 'LOGIN_FAILED'] },
    createdAt: { $lt: cutoff },
  });
  return { deletedCount: result.deletedCount || 0, retentionDays: safeDays };
}

/**
 * Kết xuất bản sao lưu JSON toàn diện toàn bộ CSDL (ẩn passwordHash) để lưu trữ dài hạn dễ dàng.
 */
export async function buildFullDatabaseBackupPayload() {
  const collectionsData = {};
  for (const entry of COLLECTION_REGISTRY) {
    const query = entry.Model.find({});
    if (entry.key === 'users') {
      query.select('-passwordHash');
    }
    collectionsData[entry.key] = await query.lean();
  }

  return {
    backupMeta: {
      system: 'Phần mềm Quản lý NCKH – Trường Đại học Victoria Hòa Bình',
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      collectionCount: COLLECTION_REGISTRY.length,
    },
    collections: collectionsData,
  };
}

/**
 * Giải mã Buffer tệp sao lưu (.json hoặc .json.gz) và kiểm tra tính hợp lệ của cấu trúc bản sao lưu VHB.
 */
export function parseBackupBuffer(rawBuffer) {
  if (!Buffer.isBuffer(rawBuffer) || rawBuffer.length === 0) {
    throw new ApiError(400, 'Tệp sao lưu trống hoặc không hợp lệ.');
  }
  const isGzip = rawBuffer.length >= 2 && rawBuffer[0] === 0x1f && rawBuffer[1] === 0x8b;
  let jsonText = '';
  try {
    const plainBuf = isGzip ? zlib.gunzipSync(rawBuffer) : rawBuffer;
    jsonText = plainBuf.toString('utf8');
  } catch {
    throw new ApiError(400, 'Không thể giải nén tệp sao lưu Gzip. Tệp có thể bị hỏng.');
  }

  let parsed = null;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new ApiError(400, 'Nội dung tệp sao lưu không đúng định dạng JSON hợp lệ.');
  }

  if (!parsed || typeof parsed !== 'object' || !parsed.collections || typeof parsed.collections !== 'object') {
    throw new ApiError(400, 'Tệp JSON không phải là bản sao lưu chuẩn của Hệ thống NCKH VHB.');
  }
  return parsed;
}

/**
 * Khôi phục an toàn Cơ sở dữ liệu từ payload bản sao lưu (.json / .json.gz):
 * - Sử dụng bulkWrite upsert theo _id cho toàn bộ 15+ collections nghiệp vụ.
 * - Riêng bảng `users`: Bảo toàn 100% `passwordHash` & `sessionVersion` của các tài khoản hiện có (vì bản sao lưu ẩn passwordHash để chống lộ mật khẩu), và không khóa/xóa tài khoản Admin đang thao tác.
 */
export async function restoreDatabaseFromBackupPayload(parsedBackup, { actorUserId = null } = {}) {
  const cols = parsedBackup?.collections || {};
  const existingUsers = await User.find({}).select('_id username passwordHash sessionVersion').lean();
  const existingPwById = new Map(existingUsers.map((u) => [String(u._id), u]));
  const existingPwByUsername = new Map(existingUsers.map((u) => [u.username, u]));

  let totalUpserted = 0;
  const restoredCollections = [];

  for (const entry of COLLECTION_REGISTRY) {
    // Bỏ qua ghi đè lịch sử auditlogs để bảo toàn chuỗi nhật ký kiểm toán liên tục
    if (entry.key === 'auditlogs') continue;

    const docs = cols[entry.key];
    if (!Array.isArray(docs) || docs.length === 0) continue;

    const ops = [];
    for (const rawDoc of docs) {
      if (!rawDoc || !rawDoc._id || !mongoose.Types.ObjectId.isValid(String(rawDoc._id))) continue;
      const docIdStr = String(rawDoc._id);
      const docToWrite = {
        ...rawDoc,
        _id: new mongoose.Types.ObjectId(docIdStr),
      };

      // Chuyển đổi đầy đủ các trường ObjectId khóa ngoại (kể cả trong mảng con) từ chuỗi JSON về BSON ObjectId chuẩn
      for (const oidField of [
        'unitId',
        'personId',
        'createdBy',
        'updatedBy',
        'deletedBy',
        'projectId',
        'ruleId',
        'recipientPersonId',
        'sourceId',
        'refId',
        'approvedBy',
        'staffDisbursedBy',
        'recipientConfirmedBy',
      ]) {
        if (typeof docToWrite[oidField] === 'string' && mongoose.Types.ObjectId.isValid(docToWrite[oidField])) {
          docToWrite[oidField] = new mongoose.Types.ObjectId(docToWrite[oidField]);
        }
      }
      if (Array.isArray(docToWrite.participantPersonIds)) {
        docToWrite.participantPersonIds = docToWrite.participantPersonIds.map((id) =>
          typeof id === 'string' && mongoose.Types.ObjectId.isValid(id)
            ? new mongoose.Types.ObjectId(id)
            : id
        );
      }
      for (const arrField of ['members', 'authors', 'supervisors', 'participants']) {
        if (Array.isArray(docToWrite[arrField])) {
          docToWrite[arrField] = docToWrite[arrField].map((item) =>
            item && typeof item.personId === 'string' && mongoose.Types.ObjectId.isValid(item.personId)
              ? { ...item, personId: new mongoose.Types.ObjectId(item.personId) }
              : item
          );
        }
      }
      if (Array.isArray(docToWrite.councilEvaluation?.members)) {
        docToWrite.councilEvaluation = {
          ...docToWrite.councilEvaluation,
          members: docToWrite.councilEvaluation.members.map((item) =>
            item && typeof item.personId === 'string' && mongoose.Types.ObjectId.isValid(item.personId)
              ? { ...item, personId: new mongoose.Types.ObjectId(item.personId) }
              : item
          ),
        };
      }

      for (const dateField of [
        'createdAt',
        'updatedAt',
        'deletedAt',
        'startDate',
        'endDate',
        'issuedDate',
        'effectiveDate',
        'expiryDate',
        'expirationDate',
        'filingDate',
        'grantDate',
        'acceptedDate',
        'publishedDate',
        'decisionDate',
        'contractSignedDate',
        'assignmentDecisionDate',
        'approvedAt',
        'staffDisbursedAt',
        'recipientConfirmedAt',
        'uploadedAt',
        'finalizedAt',
        'dateOfBirth',
        'lastLoginAt',
      ]) {
        if (typeof docToWrite[dateField] === 'string' && docToWrite[dateField]) {
          const dt = new Date(docToWrite[dateField]);
          if (!Number.isNaN(dt.getTime())) docToWrite[dateField] = dt;
        }
      }

      if (entry.key === 'users') {
        const matchedExisting =
          existingPwById.get(docIdStr) || existingPwByUsername.get(docToWrite.username);
        if (!docToWrite.passwordHash && matchedExisting?.passwordHash) {
          docToWrite.passwordHash = matchedExisting.passwordHash;
          docToWrite.sessionVersion = matchedExisting.sessionVersion || 1;
        }
        // Không ghi đè tài khoản mới trong bản backup nếu không có passwordHash
        if (!docToWrite.passwordHash) continue;
        // Bảo vệ tài khoản Admin đang trực tiếp bấm nút Khôi phục không bị khóa nhầm
        if (actorUserId && docIdStr === String(actorUserId)) {
          docToWrite.isActive = true;
          docToWrite.deletedAt = null;
        }
      }

      ops.push({
        replaceOne: {
          filter: { _id: docToWrite._id },
          replacement: docToWrite,
          upsert: true,
        },
      });
    }

    if (ops.length > 0) {
      await entry.Model.collection.bulkWrite(ops, { ordered: false });
      totalUpserted += ops.length;
      restoredCollections.push({
        key: entry.key,
        label: entry.label,
        restoredCount: ops.length,
      });
    }
  }

  return {
    backupExportedAt: parsedBackup?.backupMeta?.exportedAt || null,
    totalRestoredRecords: totalUpserted,
    restoredCollectionsCount: restoredCollections.length,
    collections: restoredCollections,
  };
}
