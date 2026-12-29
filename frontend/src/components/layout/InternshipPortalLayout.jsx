import { useState, useRef, useEffect } from 'react';
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  LayoutDashboard,
  Users,
  GraduationCap,
  UserPlus,
  ClipboardCheck,
  BookOpen,
  FileCheck2,
  BarChart3,
  Bell,
  Award,
  MessageSquare,
  UserCheck,
  ArrowLeft,
  Menu,
  X,
  Sun,
  Moon,
  ChevronDown,
  User,
  Settings,
  LogOut,
  Layers,
  Briefcase,
  Home,
  CheckSquare,
  Calendar,
  Star,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { NotificationDropdown } from './NotificationDropdown';
import { UserAvatar } from '../common/UserAvatar';
import { StatusBadge } from '../common/StatusBadge';
import { PortalBackButton } from '../common/PortalBackButton';

const ADMIN_SECTIONS = [
  {
    title: 'Overview',
    items: [{ to: '/intern-management/guide/dashboard', label: 'Guide Dashboard', icon: Layers, end: true }],
  },
  {
    title: 'Intern Management',
    items: [{ to: '/intern-management/guide/interns', label: 'Intern Directory', icon: GraduationCap }],
  },
  {
    title: 'Mentor Management',
    items: [
      { to: '/intern-management/guide/mentors', label: 'Mentor Directory & Workload', icon: Users },
      { to: '/intern-management/guide/assignments', label: 'Mentor Assignments', icon: UserPlus },
    ],
  },
  {
    title: 'Task Management',
    items: [{ to: '/intern-management/guide/tasks', label: 'Task Completion Reports', icon: ClipboardCheck }],
  },
  {
    title: 'Daily Reporting',
    items: [
      { to: '/intern-management/guide/reports', label: 'Daily Work Logs', icon: BookOpen },
      { to: '/intern-management/guide/submissions', label: 'Work Submissions', icon: FileCheck2 },
    ],
  },
  {
    title: 'Performance & Analytics',
    items: [{ to: '/intern-management/guide/performance', label: 'Performance Analytics', icon: BarChart3 }],
  },
  {
    title: 'Notifications & Activity',
    items: [{ to: '/intern-management/guide/activity', label: 'Activity & Alerts', icon: Bell }],
  },
];

const MENTOR_SECTIONS = [
  {
    title: 'Mentor Portal',
    items: [
      { to: '/intern-management/mentor/dashboard', label: 'Mentor Dashboard', icon: LayoutDashboard, end: true },
      { to: '/intern-management/mentor/interns', label: 'My Interns', icon: Users },
      { to: '/intern-management/mentor/tasks', label: 'Assign Tasks', icon: ClipboardCheck },
      { to: '/intern-management/mentor/reviews', label: 'Task Reviews', icon: FileCheck2 },
      { to: '/intern-management/mentor/reports', label: 'Daily Work Logs', icon: BookOpen },
      { to: '/intern-management/mentor/evaluations', label: 'Performance Evaluations', icon: Award },
    ],
  },
];

const INTERN_SECTIONS = [
  {
    title: 'Intern Workspace',
    items: [
      { to: '/intern-management/intern/dashboard', label: 'Dashboard', icon: Home, end: true },
      { to: '/intern-management/intern/tasks', label: 'My Tasks', icon: CheckSquare },
      { to: '/intern-management/intern/reports', label: 'Daily Work Logs', icon: Calendar },
      { to: '/intern-management/intern/mentor', label: 'My Mentor', icon: Users },
      { to: '/intern-management/intern/feedback', label: 'My Feedback', icon: Star },
    ],
  },
];

export const InternshipPortalLayout = () => {
  const { getPortalUser, isPortalLoading, logout } = useAuth();
  const user = getPortalUser('intern_portal');
  const authLoading = isPortalLoading('intern_portal');
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const shouldReduceMotion = useReducedMotion();

  const routeRole = location.pathname.startsWith('/intern-management/mentor')
    ? 'mentor'
    : location.pathname.startsWith('/intern-management/intern')
    ? 'intern'
    : location.pathname.startsWith('/intern-management/guide')
    ? 'guide'
    : null;
  const userRoles =
    Array.isArray(user?.roles) && user.roles.length > 0
      ? user.roles
      : user?.role
      ? [user.role]
      : [];
  const activeRole =
    routeRole ||
    (userRoles.includes('mentor')
      ? 'mentor'
      : userRoles.includes('intern')
      ? 'intern'
      : 'guide');

  const portalHome =
    activeRole === 'mentor'
      ? '/intern-management/mentor/dashboard'
      : activeRole === 'intern'
      ? '/intern-management/intern/dashboard'
      : '/intern-management/guide/dashboard';

  const showBack = location.pathname !== portalHome;

  const handleBack = () => {
    if (window.history.state?.idx > 0) {
      navigate(-1);
    } else {
      navigate(portalHome);
    }
  };
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef(null);

  useEffect(() => {
    const onOutside = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const sections =
    activeRole === 'mentor'
      ? MENTOR_SECTIONS
      : activeRole === 'intern'
      ? INTERN_SECTIONS
      : ADMIN_SECTIONS;

  const profilePath =
    activeRole === 'mentor'
      ? '/intern-management/mentor/profile'
      : activeRole === 'intern'
      ? '/intern-management/intern/profile'
      : '/intern-management/guide/profile';

  const handlePortalLogout = async () => {
    await logout('intern_portal', activeRole);
    navigate('/intern-management', { replace: true });
  };

  const isIntern = activeRole === 'intern';

  const portalTitle =
    activeRole === 'mentor'
      ? 'Mentor Portal'
      : isIntern
      ? 'Internship Portal'
      : 'Guide & Internship Portal';

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] dark:bg-[#09090B]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-indigo-600 border-t-transparent" />
          <p className="text-xs font-medium text-slate-500">Loading portal...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/intern-management" replace />;
  }

  const canReturnToMainAdmin = false;

  const sidebarContent = (
    <div className="flex h-full flex-col border-r border-slate-200 bg-white text-slate-600 dark:border-[#27272A] dark:bg-[#09090B] dark:text-[#A1A1AA]">
      {/* Brand Header */}
      <div
        className={`flex h-16 shrink-0 items-center ${
          collapsed ? 'justify-center px-2' : 'justify-between px-4'
        }`}
      >
        {collapsed ? (
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="group relative hidden h-9 w-9 items-center justify-center rounded-lg lg:flex"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-xs font-bold text-white shadow-sm transition-opacity duration-150 group-hover:opacity-0">
              HF
            </div>
            <div className="absolute inset-0 flex items-center justify-center rounded-lg text-slate-600 opacity-0 transition-opacity duration-150 hover:bg-slate-100 group-hover:opacity-100 dark:text-slate-300 dark:hover:bg-slate-800">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-[18px] w-[18px]"
              >
                <rect x="3" y="3" width="18" height="18" rx="5" />
                <path d="M9 3v18" />
                <path d="M14 9l3 3-3 3" />
              </svg>
            </div>
          </button>
        ) : (
          <>
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-xs font-bold text-white shadow-sm">
                HF
              </div>
              <span className="truncate text-base font-bold tracking-tight text-slate-900 dark:text-white">
                HireFlow
              </span>
            </div>
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              className="hidden shrink-0 rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white lg:block"
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-[18px] w-[18px]"
              >
                <rect x="3" y="3" width="18" height="18" rx="5" />
                <path d="M9 3v18" />
                <path d="M16 9l-3 3 3 3" />
              </svg>
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {canReturnToMainAdmin && (
        <div className="border-b border-slate-100 p-3 dark:border-[#1E1E22]">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-[#27272A] dark:bg-[#141418] dark:text-zinc-200 dark:hover:bg-[#1C1C22]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> {!collapsed && 'Back to Main Admin'}
          </button>
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {sections.map((section, sectionIdx) => (
          <div key={section.title}>
            {!collapsed ? (
              <p className="mb-1.5 px-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#A1A1AA]">
                {section.title}
              </p>
            ) : (
              sectionIdx > 0 && (
                <div className="mx-2 mb-2 border-t border-slate-200/80 dark:border-[#27272A]/80" />
              )
            )}
            <div className="space-y-1">
              {section.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `group relative flex items-center rounded-lg py-2.5 text-sm font-medium transition-colors duration-150 ${
                        collapsed ? 'justify-center px-2' : 'gap-3 px-3'
                      } ${
                        isActive
                          ? 'text-white dark:text-[#A5B4FC]'
                          : 'text-slate-600 hover:bg-slate-100/90 hover:text-slate-900 dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#F1F5F9]'
                      }`
                    }
                    title={collapsed ? item.label : undefined}
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <motion.span
                            layoutId="portal-sidebar-active-pill"
                            transition={
                              shouldReduceMotion
                                ? { duration: 0 }
                                : { type: 'spring', stiffness: 420, damping: 32 }
                            }
                            className="absolute inset-0 rounded-lg bg-indigo-600 shadow-xs dark:bg-[#818CF8]/15 dark:shadow-none dark:ring-1 dark:ring-[#818CF8]/25"
                          />
                        )}
                        <Icon
                          className={`relative z-10 h-4 w-4 shrink-0 transition-transform duration-150 ${
                            isActive ? '' : 'group-hover:scale-105'
                          }`}
                        />
                        {!collapsed && (
                          <span className="relative z-10 truncate transition-transform duration-150 group-hover:translate-x-0.5">
                            {item.label}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom User Card */}
      <div className="border-t border-slate-200 p-3 dark:border-[#27272A]">
        {!collapsed ? (
          <div
            onClick={() => {
              navigate(profilePath);
              setMobileOpen(false);
            }}
            className="mb-2 cursor-pointer rounded-lg bg-slate-100/80 p-3 transition hover:bg-slate-100 dark:border dark:border-[#27272A]/70 dark:bg-[#121215] dark:hover:bg-[#18181B]"
          >
            <div className="flex items-center gap-2.5">
              <UserAvatar user={user} size="md" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900 dark:text-[#F1F5F9]">
                  {user?.name}
                </p>
                <p className="truncate text-xs text-slate-500 dark:text-[#71717A]">{user?.email}</p>
              </div>
            </div>
            <div className="mt-2">
              <StatusBadge status={activeRole} />
            </div>
          </div>
        ) : (
          <div className="mb-2 flex justify-center">
            <button
              type="button"
              onClick={() => navigate(profilePath)}
              title={`${user?.name} (Profile)`}
              className="rounded-full transition hover:ring-2 hover:ring-indigo-500"
            >
              <UserAvatar user={user} size="md" />
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={handlePortalLogout}
          className="flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-400 transition hover:bg-rose-500/10 hover:text-rose-400"
          title="Logout"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!collapsed && <span>Logout</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] dark:bg-[#09090B]">
      {/* Desktop Sidebar */}
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? 80 : 256 }}
        transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="no-print hidden shrink-0 lg:block"
      >
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </motion.aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.18 }}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
              onClick={() => setMobileOpen(false)}
            />
            <motion.div
              initial={shouldReduceMotion ? false : { x: -264 }}
              animate={{ x: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { x: -264 }}
              transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 h-full w-64"
            >
              {sidebarContent}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Dedicated Portal Header */}
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/95 px-4 backdrop-blur-md dark:border-[#27272A] dark:bg-[#09090B]/95 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden dark:text-[#A1A1AA] dark:hover:bg-[#18181B]"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2.5">
              {isIntern ? (
                <>
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 ring-1 ring-indigo-200/70 dark:bg-[#18181B] dark:text-[#818CF8] dark:ring-[#27272A]">
                    <Briefcase className="h-4 w-4" />
                  </div>
                  <span className="text-sm font-semibold text-slate-800 dark:text-[#F1F5F9]">Internship Portal</span>
                  <span className="hidden items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 sm:inline-flex">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                    Active
                  </span>
                </>
              ) : (
                <>
                  <span className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">{portalTitle}</span>
                  <span className="hidden rounded-full bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-medium text-indigo-600 dark:text-[#818CF8] sm:inline-block">
                    HireFlow Workspace
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={(e) => toggleTheme(e)}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 active:scale-95 dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#F1F5F9]"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>

            <NotificationDropdown />

            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                className="flex items-center gap-2 rounded-full border border-slate-200/80 bg-white py-1 pl-1.5 pr-3 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-[#27272A] dark:bg-[#121215] dark:text-[#F1F5F9] dark:hover:border-zinc-700 dark:hover:bg-[#18181B]"
              >
                <UserAvatar user={user} size="sm" />
                <span className="hidden max-w-[140px] truncate md:inline">{user?.name}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-150 ${
                    profileOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <AnimatePresence>
                {profileOpen && (
                  <motion.div
                    initial={shouldReduceMotion ? false : { opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.97 }}
                    transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.14 }}
                    className="absolute right-0 mt-2 w-48 origin-top-right rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-[#27272A] dark:bg-[#121215]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate(profilePath);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      <User className="h-3.5 w-3.5" /> My Profile
                    </button>
                    {user?.role === 'admin' && (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          navigate('/settings');
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      >
                        <Settings className="h-3.5 w-3.5" /> System Settings
                      </button>
                    )}
                    {(() => {
                      const roles = Array.isArray(user?.roles) && user.roles.length > 0 ? user.roles : [user?.role];
                      const mainUser = getPortalUser('main');
                      const isSameMainSession = Boolean(mainUser && user && String(mainUser._id) === String(user._id));
                      const mainPortalLabel = roles.includes('admin')
                        ? 'Admin Panel'
                        : roles.includes('recruiter')
                        ? 'Recruiter Portal'
                        : roles.includes('interviewer')
                        ? 'Interviewer Portal'
                        : null;
                      const targets = [
                        mainPortalLabel && {
                          label: mainPortalLabel,
                          to: isSameMainSession ? '/admin/dashboard' : '/admin/login',
                        },
                        roles.includes('mentor') && activeRole !== 'mentor' && {
                          label: 'Mentor Dashboard',
                          to: '/intern-management/login/mentor',
                        },
                        roles.includes('guide') && activeRole !== 'guide' && {
                          label: 'Guide Dashboard',
                          to: '/intern-management/login/guide',
                        },
                        roles.includes('intern') && activeRole !== 'intern' && {
                          label: 'Intern Dashboard',
                          to: '/intern-management/login/intern',
                        },
                      ].filter(Boolean);
                      if (!targets.length) return null;
                      return (
                        <div className="my-1 border-y border-slate-100 py-1 dark:border-[#27272A]">
                          {targets.map((t) => (
                            <button
                              key={t.to}
                              type="button"
                              onClick={() => {
                                setProfileOpen(false);
                                navigate(t.to);
                              }}
                              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-indigo-600 transition hover:bg-indigo-50 dark:text-[#818CF8] dark:hover:bg-indigo-500/15"
                            >
                              {t.label}
                            </button>
                          ))}
                        </div>
                      );
                    })()}
                    <button
                      type="button"
                      onClick={handlePortalLogout}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-rose-600 transition hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    >
                      <LogOut className="h-3.5 w-3.5" /> Sign Out
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="relative mx-auto max-w-7xl">
            {showBack && <PortalBackButton onClick={handleBack} />}
            <AnimatePresence mode="wait">
              <motion.div
                key={location.pathname}
                initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              >
                <Outlet />
              </motion.div>
            </AnimatePresence>
          </div>
        </main>

        {isIntern && (
          <footer className="no-print border-t border-slate-200/80 bg-[#F8FAFC] px-4 py-3.5 dark:border-[#27272A] dark:bg-[#09090B] sm:px-6 lg:px-8">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 text-xs text-slate-500 dark:text-[#71717A]">
              <p>© {new Date().getFullYear()} HireFlow. All rights reserved.</p>
            </div>
          </footer>
        )}
      </div>
    </div>
  );
};
