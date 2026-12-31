/**
 * Quản lý tải trước (Preload / Prefetch) các gói trang Lazy Route để chuyển trang tức thì 0ms
 * không còn hiện tượng chờ tải chunk hay chớp khung Skeleton khi bấm Sidebar.
 * Tách riêng tệp `.js` thuần để giữ nguyên chuẩn React Fast Refresh trên `router.jsx`.
 */
export const ROUTE_LOADERS = {
  '/dang-nhap': () => import('../features/auth/pages/LoginPage.jsx'),
  '/xac-thuc': () => import('../features/verification/pages/PublicVerifyPage.jsx'),
  '/': () => import('../features/dashboard/pages/DashboardPage.jsx'),
  '/ui-kit': () => import('../features/ui-kit/pages/UiKitShowcasePage.jsx'),
  '/he-thong': () => import('../features/system/pages/SystemPage.jsx'),
  '/danh-muc': () => import('../features/catalogs/pages/CatalogsPage.jsx'),
  '/ho-so-nhan-su': () => import('../features/people/pages/PeoplePage.jsx'),
  '/de-tai': () => import('../features/projects/pages/ProjectsPage.jsx'),
  '/nckh-sinh-vien': () => import('../features/student-projects/pages/StudentProjectsPage.jsx'),
  '/cong-bo': () => import('../features/publications/pages/PublicationsPage.jsx'),
  '/tai-lieu-giang-day': () => import('../features/teaching-materials/pages/TeachingMaterialsPage.jsx'),
  '/shtt-trien-lam': () => import('../features/ip-events/pages/IpEventsPage.jsx'),
  '/nhom-nghien-cuu': () => import('../features/research-groups/pages/ResearchGroupsPage.jsx'),
  '/van-ban': () => import('../features/documents/pages/DocumentsPage.jsx'),
  '/quy-doi-bao-cao': () => import('../features/conversions/pages/ConversionsPage.jsx'),
};

const preloadedSet = new Set();

export function preloadRouteChunk(rawPath = '') {
  const cleanPath = String(rawPath || '').split('?')[0].trim() || '/';
  if (preloadedSet.has(cleanPath)) return;
  const loader = ROUTE_LOADERS[cleanPath];
  if (!loader) return;
  preloadedSet.add(cleanPath);
  loader().catch(() => {
    preloadedSet.delete(cleanPath);
  });
}

export function preloadWorkspaceRoutesForPaths(paths = []) {
  const list = paths.filter((p) => p && p !== '/ui-kit');
  let idx = 0;
  const step = () => {
    if (idx >= list.length) return;
    preloadRouteChunk(list[idx]);
    idx += 1;
    if (idx < list.length) {
      if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
        window.requestIdleCallback(step, { timeout: 1200 });
      } else {
        setTimeout(step, 120);
      }
    }
  };
  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    window.requestIdleCallback(step, { timeout: 1000 });
  } else {
    setTimeout(step, 600);
  }
}
