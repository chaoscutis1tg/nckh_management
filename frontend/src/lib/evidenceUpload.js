import httpClient from './httpClient.js';

/**
 * Lưu đồng thời cả danh sách tệp vật lý (<= 25 MB) VÀ danh sách đường dẫn lưu trữ đám mây (Google Drive, OneDrive, Cloud...)
 * đã gắn trong lúc tạo mới hồ sơ F01–F09 (UC05 + UC08).
 */
export async function uploadPendingEvidenceFiles(refModule, refId, pendingItems = []) {
  if (!refModule || !refId || !Array.isArray(pendingItems) || pendingItems.length === 0) {
    return 0;
  }

  const groupedFiles = new Map();
  const linkItems = [];

  for (const item of pendingItems) {
    if (item?.storageType === 'link' && item?.externalUrl) {
      linkItems.push({
        url: item.externalUrl,
        title: item.name || '',
        evidenceType: item.evidenceType || 'quyet_dinh',
        note: item.note || '',
      });
      continue;
    }
    if (!item?.file) continue;
    const type = item.evidenceType || 'quyet_dinh';
    if (!groupedFiles.has(type)) groupedFiles.set(type, []);
    groupedFiles.get(type).push(item.file);
  }

  let savedTotal = 0;

  for (const [evidenceType, fileList] of groupedFiles.entries()) {
    const formData = new FormData();
    formData.append('refModule', refModule);
    formData.append('refId', refId);
    formData.append('evidenceType', evidenceType);
    fileList.forEach((f) => formData.append('files', f));

    await httpClient.post('/attachments', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    savedTotal += fileList.length;
  }

  if (linkItems.length > 0) {
    await httpClient.post('/attachments/links', {
      refModule,
      refId,
      links: linkItems,
    });
    savedTotal += linkItems.length;
  }

  return savedTotal;
}
