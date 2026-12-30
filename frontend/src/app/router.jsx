import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout.jsx';
import { Spinner } from '../components/index.js';
import { ROUTE_ALLOWED_ROLES } from '../config/permissions.js';
import { ProtectedRoute } from '../features/auth/components/ProtectedRoute.jsx';

const LoginPage = lazy(() => import('../features/auth/pages/LoginPage.jsx'));
const DashboardPage = lazy(() => import('../features/dashboard/pages/DashboardPage.jsx'));
const UiKitShowcasePage = lazy(() => import('../features/ui-kit/pages/UiKitShowcasePage.jsx'));
const SystemPage = lazy(() => import('../features/system/pages/SystemPage.jsx'));
const CatalogsPage = lazy(() => import('../features/catalogs/pages/CatalogsPage.jsx'));
const PeoplePage = lazy(() => import('../features/people/pages/PeoplePage.jsx'));
const ProjectsPage = lazy(() => import('../features/projects/pages/ProjectsPage.jsx'));
const StudentProjectsPage = lazy(() => import('../features/student-projects/pages/StudentProjectsPage.jsx'));
const PublicationsPage = lazy(() => import('../features/publications/pages/PublicationsPage.jsx'));
const TeachingMaterialsPage = lazy(() => import('../features/teaching-materials/pages/TeachingMaterialsPage.jsx'));
const IpEventsPage = lazy(() => import('../features/ip-events/pages/IpEventsPage.jsx'));
const ResearchGroupsPage = lazy(() => import('../features/research-groups/pages/ResearchGroupsPage.jsx'));
const DocumentsPage = lazy(() => import('../features/documents/pages/DocumentsPage.jsx'));
const ConversionsPage = lazy(() => import('../features/conversions/pages/ConversionsPage.jsx'));

function AuthLoader() {
  return (
    <div className="min-h-dvh flex items-center justify-center bg-background text-primary">
      <Spinner size="lg" />
    </div>
  );
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/dang-nhap"
          element={
            <Suspense fallback={<AuthLoader />}>
              <LoginPage />
            </Suspense>
          }
        />
        <Route
          element={
            <ProtectedRoute>
              <MainLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<DashboardPage />} />
          <Route
            path="/ui-kit"
            element={
              <ProtectedRoute allowedRoles={ROUTE_ALLOWED_ROLES['/ui-kit']}>
                <UiKitShowcasePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/he-thong"
            element={
              <ProtectedRoute allowedRoles={ROUTE_ALLOWED_ROLES['/he-thong']}>
                <SystemPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/danh-muc"
            element={
              <ProtectedRoute allowedRoles={ROUTE_ALLOWED_ROLES['/danh-muc']}>
                <CatalogsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/ho-so-nhan-su"
            element={
              <ProtectedRoute allowedRoles={ROUTE_ALLOWED_ROLES['/ho-so-nhan-su']}>
                <PeoplePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/de-tai"
            element={
              <ProtectedRoute allowedRoles={ROUTE_ALLOWED_ROLES['/de-tai']}>
                <ProjectsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/nckh-sinh-vien"
            element={
              <ProtectedRoute allowedRoles={ROUTE_ALLOWED_ROLES['/nckh-sinh-vien']}>
                <StudentProjectsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/cong-bo"
            element={
              <ProtectedRoute allowedRoles={ROUTE_ALLOWED_ROLES['/cong-bo']}>
                <PublicationsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/tai-lieu-giang-day"
            element={
              <ProtectedRoute allowedRoles={ROUTE_ALLOWED_ROLES['/tai-lieu-giang-day']}>
                <TeachingMaterialsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/shtt-trien-lam"
            element={
              <ProtectedRoute allowedRoles={ROUTE_ALLOWED_ROLES['/shtt-trien-lam']}>
                <IpEventsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/nhom-nghien-cuu"
            element={
              <ProtectedRoute allowedRoles={ROUTE_ALLOWED_ROLES['/nhom-nghien-cuu']}>
                <ResearchGroupsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/van-ban"
            element={
              <ProtectedRoute allowedRoles={ROUTE_ALLOWED_ROLES['/van-ban']}>
                <DocumentsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/quy-doi-bao-cao"
            element={
              <ProtectedRoute allowedRoles={ROUTE_ALLOWED_ROLES['/quy-doi-bao-cao']}>
                <ConversionsPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
