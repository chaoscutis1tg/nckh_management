import { Navigate, useLocation } from 'react-router-dom';
import { Spinner } from '../../../components/index.js';
import { canRoleAccessPath } from '../../../config/permissions.js';
import { useAuthStore } from '../../../stores/auth.store.js';

export function ProtectedRoute({
  children,
  requireAdmin = false,
  allowedRoles = [],
  disallowRoles = [],
}) {
  const location = useLocation();
  const { isInitialized, isAuthenticated, user } = useAuthStore();

  if (!isInitialized) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-background text-primary">
        <Spinner size="lg" />
        <p className="text-xs font-medium text-muted-foreground">Đang kiểm tra phiên làm việc...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/dang-nhap" state={{ from: location.pathname }} replace />;
  }

  const role = user?.role;

  if (requireAdmin && role !== 'admin') {
    return <Navigate to="/" replace />;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(role)) {
    return <Navigate to="/" replace />;
  }

  if (disallowRoles.length > 0 && disallowRoles.includes(role)) {
    return <Navigate to="/" replace />;
  }

  if (!canRoleAccessPath(role, location.pathname)) {
    return <Navigate to="/" replace />;
  }

  return children;
}
