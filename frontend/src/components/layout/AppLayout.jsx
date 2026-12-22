import { useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Header } from './Header';

export const AppLayout = () => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const showBack = location.pathname !== '/';

  const handleBack = () => {
    if (window.history.state?.idx > 0) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] dark:bg-slate-950">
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
                className="no-print mb-3 flex h-9 w-9 items-center justify-center rounded-full border-2 border-slate-400 bg-transparent text-slate-600 transition hover:border-indigo-600 hover:text-indigo-600 dark:border-slate-500 dark:text-slate-300 dark:hover:border-indigo-400 dark:hover:text-indigo-400 2xl:absolute 2xl:-left-14 2xl:top-5 2xl:mb-0"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-4 w-4"
                >
                  <path d="M14 12H5" />
                  <path d="M10 7l-5 5 5 5" />
                  <circle cx="18.5" cy="12" r="1" fill="currentColor" stroke="none" />
                </svg>
              </button>
            )}
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};
