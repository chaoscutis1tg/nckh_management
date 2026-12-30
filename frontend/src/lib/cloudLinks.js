/**
 * Chuẩn hóa và nhận diện nền tảng lưu trữ đám mây (Google Drive, OneDrive, SharePoint, Dropbox, iCloud, Cloud...)
 * giúp lưu minh chứng siêu nhẹ (0 KB tệp vật lý, chỉ lưu metadata URL trong MongoDB).
 */
export function normalizeCloudUrl(rawInput = '') {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

export function isValidHttpUrl(rawInput = '') {
  const normalized = normalizeCloudUrl(rawInput);
  try {
    const parsed = new URL(normalized);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function parseCloudLinkInfo(rawInput = '') {
  const url = normalizeCloudUrl(rawInput);
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname;

    // 1. Google Drive / Google Docs / Sheets / Slides
    if (host.includes('drive.google.com') || host.includes('docs.google.com')) {
      const driveFileMatch = path.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
      const docsMatch = path.match(/\/(document|spreadsheets|presentation)\/d\/([a-zA-Z0-9_-]+)/);
      let embedUrl = '';
      if (driveFileMatch?.[1]) {
        embedUrl = `https://drive.google.com/file/d/${driveFileMatch[1]}/preview`;
      } else if (docsMatch?.[1] && docsMatch?.[2]) {
        embedUrl = `https://docs.google.com/${docsMatch[1]}/d/${docsMatch[2]}/preview`;
      }

      return {
        url,
        providerCode: 'google_drive',
        providerLabel: host.includes('docs.google.com') ? 'Google Docs' : 'Google Drive',
        embedKind: embedUrl ? 'iframe' : 'external_cloud',
        embedUrl: embedUrl || url,
      };
    }

    // 2. Microsoft OneDrive / SharePoint
    if (
      host.includes('onedrive.live.com') ||
      host.includes('1drv.ms') ||
      host.includes('sharepoint.com')
    ) {
      return {
        url,
        providerCode: 'onedrive',
        providerLabel: host.includes('sharepoint.com') ? 'SharePoint' : 'OneDrive',
        embedKind: 'external_cloud',
        embedUrl: url,
      };
    }

    // 3. Dropbox
    if (host.includes('dropbox.com')) {
      return {
        url,
        providerCode: 'dropbox',
        providerLabel: 'Dropbox',
        embedKind: 'external_cloud',
        embedUrl: url,
      };
    }

    // 4. Apple iCloud Drive
    if (host.includes('icloud.com')) {
      return {
        url,
        providerCode: 'icloud',
        providerLabel: 'iCloud Drive',
        embedKind: 'external_cloud',
        embedUrl: url,
      };
    }

    // 5. Box / MEGA / GitHub / GitLab
    if (host.includes('box.com')) {
      return { url, providerCode: 'box', providerLabel: 'Box Cloud', embedKind: 'external_cloud', embedUrl: url };
    }
    if (host.includes('mega.nz')) {
      return { url, providerCode: 'mega', providerLabel: 'MEGA Cloud', embedKind: 'external_cloud', embedUrl: url };
    }
    if (host.includes('github.com') || host.includes('gitlab.com')) {
      return { url, providerCode: 'git', providerLabel: 'Git Cloud', embedKind: 'external_cloud', embedUrl: url };
    }

    // 6. YouTube Video
    if (host.includes('youtube.com') || host.includes('youtu.be')) {
      const ytId = host.includes('youtu.be')
        ? path.replace(/^\//, '').split('/')[0]
        : parsed.searchParams.get('v');
      return {
        url,
        providerCode: 'youtube',
        providerLabel: 'YouTube',
        embedKind: ytId ? 'iframe' : 'external_cloud',
        embedUrl: ytId ? `https://www.youtube.com/embed/${ytId}` : url,
      };
    }

    // 7. Liên kết tệp trực tiếp trên Cloud CDN / S3 / R2 / Website
    const lowerPath = path.toLowerCase();
    let directKind = 'external_cloud';
    if (/\.(jpg|jpeg|png|webp|gif|svg)$/.test(lowerPath)) directKind = 'image';
    else if (/\.(mp4|webm|ogg)$/.test(lowerPath)) directKind = 'video';
    else if (/\.(mp3|wav|m4a)$/.test(lowerPath)) directKind = 'audio';
    else if (/\.pdf$/.test(lowerPath)) directKind = 'pdf';

    return {
      url,
      providerCode: 'cloud_link',
      providerLabel: parsed.hostname.replace(/^www\./, '') || 'Cloud Link',
      embedKind: directKind,
      embedUrl: url,
    };
  } catch {
    return {
      url,
      providerCode: 'cloud_link',
      providerLabel: 'Cloud Link',
      embedKind: 'external_cloud',
      embedUrl: url,
    };
  }
}

export function buildDefaultCloudTitle(rawUrl = '', evidenceTypeLabel = 'Minh chứng') {
  const info = parseCloudLinkInfo(rawUrl);
  try {
    const parsed = new URL(info.url);
    const parts = parsed.pathname
      .split('/')
      .map((s) => decodeURIComponent(s).trim())
      .filter(
        (s) => s && !['file', 'd', 'view', 'edit', 'usp', 'sharing', 'folders'].includes(s.toLowerCase())
      );
    const last = parts[parts.length - 1];
    if (last && last.length >= 3 && last.length <= 80 && /\.[a-z0-9]{2,5}$/i.test(last)) {
      return last;
    }
  } catch {
    // ignore
  }
  return `${info.providerLabel} – ${evidenceTypeLabel}`;
}
