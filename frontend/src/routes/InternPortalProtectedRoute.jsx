import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export const InternPortalProtectedRoute = ({ allowedRoles }) => {
  const { user, loading } = useAuth();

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

  if (!user) {
    return <Navigate to="/intern-management" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    if (user.role === 'mentor') return <Navigate to="/intern-management/mentor/dashboard" replace />;
    if (user.role === 'intern') return <Navigate to="/intern-management/intern/dashboard" replace />;
    if (['guide', 'admin', 'recruiter'].includes(user.role)) {
      return <Navigate to="/intern-management/guide/dashboard" replace />;
    }
    return <Navigate to="/intern-management" replace />;
  }

  return <Outlet />;
};
