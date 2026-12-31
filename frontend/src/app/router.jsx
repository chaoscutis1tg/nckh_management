import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout.jsx';
import { Spinner } from '../components/index.js';
import { ROUTE_ALLOWED_ROLES } from '../config/permissions.js';
import { ProtectedRoute } from '../features/auth/components/ProtectedRoute.jsx';
import { preloadRouteChunk, ROUTE_LOADERS } from './routePreloader.js';

const LoginPage = lazy(ROUTE_LOADERS['/dang-nhap']);
const PublicVerifyPage = lazy(ROUTE_LOADERS['/xac-thuc']);
const DashboardPage = lazy(ROUTE_LOADERS['/']);
const UiKitShowcasePage = lazy(ROUTE_LOADERS['/ui-kit']);
const SystemPage = lazy(ROUTE_LOADERS['/he-thong']);
const CatalogsPage = lazy(ROUTE_LOADERS['/danh-muc']);
const PeoplePage = lazy(ROUTE_LOADERS['/ho-so-nhan-su']);
const ProjectsPage = lazy(ROUTE_LOADERS['/de-tai']);
const StudentProjectsPage = lazy(ROUTE_LOADERS['/nckh-sinh-vien']);
const PublicationsPage = lazy(ROUTE_LOADERS['/cong-bo']);
const TeachingMaterialsPage = lazy(ROUTE_LOADERS['/tai-lieu-giang-day']);
const IpEventsPage = lazy(ROUTE_LOADERS['/shtt-trien-lam']);
const ResearchGroupsPage = lazy(ROUTE_LOADERS['/nhom-nghien-cuu']);
const DocumentsPage = lazy(ROUTE_LOADERS['/van-ban']);
const ConversionsPage = lazy(ROUTE_LOADERS['/quy-doi-bao-cao']);

void preloadRouteChunk;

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
          path="/xac-thuc"
          element={
            <Suspense fallback={<AuthLoader />}>
              <PublicVerifyPage />
            </Suspense>
          }
        />
        <Route
          path="/xac-thuc/:code"
          element={
            <Suspense fallback={<AuthLoader />}>
              <PublicVerifyPage />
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
