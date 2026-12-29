import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export const InternPortalProtectedRoute = ({ allowedRoles, allowMustChangePassword = false }) => {
  const { getPortalUser, isPortalLoading } = useAuth();
  const location = useLocation();
  const user = getPortalUser('intern_portal');
  const loading = isPortalLoading('intern_portal');

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] dark:bg-[#09090B]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-indigo-600 border-t-transparent" />
          <p className="text-xs font-medium text-slate-500">Verifying portal session...</p>
        </div>
      </div>
    );
  }

  if (!user || user.portal !== 'intern_portal') {
    return <Navigate to="/intern-management" replace />;
  }

  const userRoles = Array.isArray(user.roles) && user.roles.length > 0 ? user.roles : [user.role];
  if (allowedRoles && !userRoles.some((r) => allowedRoles.includes(r))) {
    if (userRoles.includes('mentor')) return <Navigate to="/intern-management/mentor/dashboard" replace />;
    if (userRoles.includes('intern')) return <Navigate to="/intern-management/intern/dashboard" replace />;
    if (userRoles.includes('guide')) return <Navigate to="/intern-management/guide/dashboard" replace />;
    return <Navigate to="/intern-management" replace />;
  }

  if (
    !allowMustChangePassword &&
    userRoles.includes('intern') &&
    user.role === 'intern' &&
    user.mustChangePassword &&
    location.pathname !== '/intern-management/intern/change-password'
  ) {
    return <Navigate to="/intern-management/intern/change-password" replace />;
  }

  return <Outlet />;
};
