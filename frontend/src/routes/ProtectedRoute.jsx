import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export const ProtectedRoute = ({ allowedRoles }) => {
  const { getPortalUser, isPortalLoading } = useAuth();
  const user = getPortalUser('main');
  const loading = isPortalLoading('main');

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] dark:bg-[#09090B]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-indigo-600 border-t-transparent" />
          <p className="text-xs font-medium text-slate-500">Loading HireFlow...</p>
        </div>
      </div>
    );
  }

  if (!user || (user.portal && user.portal !== 'main')) {
    return <Navigate to="/admin/login" replace />;
  }

  const userRoles = Array.isArray(user.roles) && user.roles.length > 0 ? user.roles : [user.role];
  if (allowedRoles && !userRoles.some((r) => allowedRoles.includes(r))) {
    return <Navigate to="/admin/login" replace />;
  }

  return <Outlet />;
};
