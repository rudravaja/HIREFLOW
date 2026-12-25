import { useState, useRef, useEffect } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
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
  Rocket,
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
      { to: '/intern-management/mentor/tasks', label: 'My Tasks', icon: ClipboardCheck },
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
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const portalHome =
    user?.role === 'mentor'
      ? '/intern-management/mentor/dashboard'
      : user?.role === 'intern'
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
    user?.role === 'mentor'
      ? MENTOR_SECTIONS
      : user?.role === 'intern'
      ? INTERN_SECTIONS
      : ADMIN_SECTIONS;

  const profilePath =
    user?.role === 'mentor'
      ? '/intern-management/mentor/profile'
      : user?.role === 'intern'
      ? '/intern-management/intern/profile'
      : '/intern-management/guide/profile';

  const handlePortalLogout = async () => {
    await logout();
    navigate('/intern-management', { replace: true });
  };

  const isIntern = user?.role === 'intern';

  const portalTitle =
    user?.role === 'mentor'
      ? 'Mentor Portal'
      : isIntern
      ? 'Internship Portal'
      : 'Guide & Internship Portal';

  const canReturnToMainAdmin = false;

  const internSidebarContent = (
    <div className="relative flex h-full flex-col overflow-hidden bg-[#16132B] text-indigo-100/85 dark:bg-[#0D0B1C] dark:text-indigo-100/85">
      <div className="pointer-events-none absolute -bottom-20 -left-16 h-64 w-64 rounded-full bg-[#5B4CE6]/25 blur-3xl" />

      <div className="flex h-16 shrink-0 items-center justify-between px-5">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#635BFF] to-[#4B3DE0] text-sm font-bold text-white shadow-md shadow-indigo-950/50">
            HF
          </div>
          <p className="truncate text-lg font-bold tracking-tight text-white">HireFlow</p>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-indigo-200/70 hover:bg-white/10 lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="relative z-10 flex-1 space-y-1.5 overflow-y-auto px-3.5 py-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {INTERN_SECTIONS[0].items.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-150 ${
                  isActive
                    ? 'bg-gradient-to-r from-[#5B4CE6] to-[#6E5FF5] text-white shadow-lg shadow-indigo-950/40'
                    : 'text-indigo-100/75 hover:bg-white/[0.08] hover:text-white'
                }`
              }
            >
              <Icon className="h-[18px] w-[18px] shrink-0" />
              <span className="truncate">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="relative z-10 px-4 pb-6 pt-3 text-center">
        <div className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400/20 to-indigo-500/20 ring-1 ring-white/10">
          <Rocket className="h-5 w-5 text-amber-300" />
        </div>
        <p className="text-sm font-bold text-white">Keep Going!</p>
        <p className="mt-0.5 text-xs leading-relaxed text-indigo-200/75">
          You&apos;re doing great
          <br />
          in your internship.
        </p>
      </div>
    </div>
  );

  const defaultSidebarContent = (
    <div className="flex h-full flex-col border-r border-slate-200 bg-white text-slate-600 dark:border-[#27272A] dark:bg-[#0C0C0F] dark:text-[#A1A1AA]">
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-100 px-4 dark:border-[#1E1E22]">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-xs font-bold text-white shadow-sm">
            HF
          </div>
          <div className="min-w-0">
            <p className="truncate text-base font-bold tracking-tight text-slate-900 dark:text-white">
              HireFlow
            </p>
            <p className="truncate text-xs font-medium text-indigo-600 dark:text-[#A5B4FC]">
              {portalTitle}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 lg:hidden dark:hover:bg-zinc-800"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {canReturnToMainAdmin && (
        <div className="border-b border-slate-100 p-3 dark:border-[#1E1E22]">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-[#27272A] dark:bg-[#141418] dark:text-zinc-200 dark:hover:bg-[#1C1C22]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Main Admin
          </button>
        </div>
      )}

      <nav className="flex-1 space-y-3 overflow-y-auto px-3 py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {sections.map((section) => (
          <div key={section.title}>
            <p className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              {section.title}
            </p>
            <div className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-indigo-600 text-white shadow-xs dark:bg-[#818CF8]/15 dark:text-[#A5B4FC] dark:shadow-none dark:ring-1 dark:ring-[#818CF8]/30'
                          : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-200 dark:hover:bg-[#18181B] dark:hover:text-white'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-200 p-3 dark:border-[#27272A]">
        <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-2 dark:bg-[#141418]">
          <div className="flex min-w-0 items-center gap-2.5">
            <UserAvatar user={user} size="sm" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">{user?.name}</p>
              <StatusBadge status={user?.role} className="mt-0.5" />
            </div>
          </div>
          <button
            type="button"
            onClick={handlePortalLogout}
            title="Sign out"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-rose-600 dark:hover:bg-zinc-800"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  const sidebarContent = isIntern ? internSidebarContent : defaultSidebarContent;

  return (
    <div className={`flex min-h-screen ${isIntern ? 'bg-[#F5F6FA] dark:bg-[#0B0B10]' : 'bg-[#F8FAFC] dark:bg-[#09090B]'}`}>
      {/* Desktop Sidebar */}
      <aside className="no-print sticky top-0 hidden h-screen w-64 shrink-0 lg:block">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64">{sidebarContent}</aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Dedicated Portal Header */}
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200/70 bg-white/95 px-4 backdrop-blur-md dark:border-[#22222E] dark:bg-[#111118]/95 sm:px-6 lg:px-8">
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
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-[#1B1B26] dark:text-indigo-300">
                    <Briefcase className="h-4 w-4" />
                  </div>
                  <span className="text-sm font-semibold text-slate-800 dark:text-[#F1F5F9]">Internship Portal</span>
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

          <div className="flex items-center gap-2.5">
            {!isIntern && (
              <button
                type="button"
                onClick={(e) => toggleTheme(e)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:bg-[#18181B]"
                aria-label="Toggle theme"
              >
                {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
              </button>
            )}

            <NotificationDropdown />

            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                className="flex items-center gap-2 rounded-full border border-slate-200/80 bg-white py-1 pl-1.5 pr-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-[#27272A] dark:bg-[#181822] dark:text-[#F1F5F9] dark:hover:bg-[#222230]"
              >
                <UserAvatar user={user} size="sm" />
                <span className="hidden max-w-[140px] truncate md:inline">{user?.name}</span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-[#27272A] dark:bg-[#14141B]">
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate(profilePath);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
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
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      <Settings className="h-3.5 w-3.5" /> System Settings
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handlePortalLogout}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                  >
                    <LogOut className="h-3.5 w-3.5" /> Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="relative mx-auto max-w-7xl">
            {showBack && <PortalBackButton onClick={handleBack} />}
            <Outlet />
          </div>
        </main>

        {isIntern && (
          <footer className="no-print border-t border-slate-200/70 bg-white/80 px-4 py-3.5 dark:border-[#22222E] dark:bg-[#111118]/80 sm:px-6 lg:px-8">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
              <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                © {new Date().getFullYear()} HireFlow. All rights reserved.
              </p>
              <button
                type="button"
                onClick={(e) => toggleTheme(e)}
                aria-label="Toggle theme"
                className="inline-flex items-center gap-2 rounded-full px-1.5 py-1 transition hover:bg-slate-100 dark:hover:bg-white/5"
              >
                <Sun className={`h-4 w-4 transition ${theme === 'light' ? 'text-amber-500' : 'text-slate-500'}`} />
                <span
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                    theme === 'dark' ? 'bg-[#5B4CE6]' : 'bg-indigo-500/80'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                      theme === 'dark' ? 'translate-x-4.5' : 'translate-x-1'
                    }`}
                  />
                </span>
                <Moon className={`h-4 w-4 transition ${theme === 'dark' ? 'text-indigo-400' : 'text-slate-400'}`} />
              </button>
            </div>
          </footer>
        )}
      </div>
    </div>
  );
};
