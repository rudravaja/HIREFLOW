import { useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { Header } from './Header';

export const AppLayout = () => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const showBack = location.pathname !== '/' && location.pathname !== '/admin/dashboard';

  const handleBack = () => {
    if (window.history.state?.idx > 0) {
      navigate(-1);
    } else {
      navigate('/admin/dashboard');
    }
  };

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] dark:bg-[#09090B]">
      <Sidebar
        collapsed={collapsed}
        setCollapsed={setCollapsed}
        mobileOpen={mobileOpen}
        setMobileOpen={setMobileOpen}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header onOpenMobileMenu={() => setMobileOpen(true)} />
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="relative mx-auto max-w-7xl">
            {showBack && (
              <button
                type="button"
                onClick={handleBack}
                aria-label="Go back"
                title="Go back"
                className="no-print mb-3 flex h-9 w-9 items-center justify-center border-0 bg-transparent p-0 text-slate-600 transition hover:text-indigo-600 dark:text-[#A1A1AA] dark:hover:text-[#818CF8] 2xl:absolute 2xl:-left-14 2xl:top-5 2xl:mb-0"
              >
                <ChevronLeft className="h-6 w-6 stroke-[2]" />
              </button>
            )}
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};
