import { Attachment } from './attachment.model.js';

function classifyAttachmentMediaKind(att) {
  const mime = String(att?.mimeType || '').toLowerCase();
  const name = String(att?.originalName || '').toLowerCase();
  const url = String(att?.externalUrl || '').toLowerCase();
  const provider = String(att?.provider || '').toLowerCase();

  if (
    provider === 'youtube' ||
    mime.startsWith('video/') ||
    /\.(mp4|webm|ogg)(\?|$)/.test(name) ||
    /\.(mp4|webm)(\?|$)/.test(url)
  ) {
    return 'video';
  }
  if (
    mime.startsWith('image/') ||
    /\.(jpg|jpeg|png|webp|gif|svg)(\?|$)/.test(name) ||
    /\.(jpg|jpeg|png|webp|gif|svg)(\?|$)/.test(url)
  ) {
    return 'image';
  }
  if (mime.startsWith('audio/') || /\.(mp3|wav|m4a|aac)(\?|$)/.test(name)) {
    return 'audio';
  }
  if (
    mime === 'application/pdf' ||
    /\.pdf(\?|$)/.test(name) ||
    /\.pdf(\?|$)/.test(url)
  ) {
    return 'pdf';
  }
  if (att?.storageType === 'link') {
    return 'cloud';
  }
  return 'document';
}

/**
 * Gắn tóm tắt đa phương tiện (mediaSummary) vào danh sách hoặc chi tiết hồ sơ bằng 01 truy vấn chỉ mục kép ESR duy nhất:
 * { deletedAt: null, refModule: { $in: [...] }, refId: { $in: [...] } }.
 */
export async function attachMediaSummaryToRecords(recordsInput, defaultRefModule = 'M04') {
  const isSingle = !Array.isArray(recordsInput);
  const list = isSingle ? (recordsInput ? [recordsInput] : []) : recordsInput;
  if (list.length === 0) return recordsInput;

  const refModules = new Set();
  const refIds = [];

  for (const rec of list) {
    if (!rec?._id) continue;
    refModules.add(String(rec.refModule || defaultRefModule));
    refIds.push(rec._id);
  }

  if (refIds.length === 0) return recordsInput;

  const attachments = await Attachment.find({
    deletedAt: null,
    refModule: refModules.size === 1 ? [...refModules][0] : { $in: [...refModules] },
    refId: { $in: refIds },
  })
    .select(
      '_id refModule refId storageType evidenceType originalName mimeType sizeBytes externalUrl provider createdAt'
    )
    .sort({ createdAt: -1 })
    .lean();

  const grouped = new Map();
  for (const att of attachments) {
    const key = `${att.refModule}:${String(att.refId)}`;
    if (!grouped.has(key)) {
      grouped.set(key, []);
    }
    grouped.get(key).push({
      ...att,
      mediaKind: classifyAttachmentMediaKind(att),
    });
  }

  const enriched = list.map((rec) => {
    const mod = String(rec?.refModule || defaultRefModule);
    const key = `${mod}:${String(rec?._id || '')}`;
    const items = grouped.get(key) || [];

    // Ưu tiên đưa Video / Hình ảnh / PDF lên đầu thanh xem nhanh 1 chạm
    const priorityRank = { video: 1, image: 2, pdf: 3, audio: 4, cloud: 5, document: 6 };
    const sortedPreview = [...items].sort(
      (a, b) => (priorityRank[a.mediaKind] || 9) - (priorityRank[b.mediaKind] || 9)
    );

    return {
      ...rec,
      mediaSummary: {
        totalCount: items.length,
        videoCount: items.filter((i) => i.mediaKind === 'video').length,
        imageCount: items.filter((i) => i.mediaKind === 'image').length,
        pdfCount: items.filter((i) => i.mediaKind === 'pdf').length,
        cloudCount: items.filter((i) => i.storageType === 'link').length,
        items: sortedPreview.slice(0, 5),
      },
    };
  });

  return isSingle ? enriched[0] : enriched;
}
