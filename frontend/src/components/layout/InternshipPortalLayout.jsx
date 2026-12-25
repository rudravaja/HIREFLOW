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
      { to: '/intern-management/intern/dashboard', label: 'Intern Dashboard', icon: LayoutDashboard, end: true },
      { to: '/intern-management/intern/mentor', label: 'My Mentor', icon: UserCheck },
      { to: '/intern-management/intern/tasks', label: 'My Tasks', icon: ClipboardCheck },
      { to: '/intern-management/intern/reports', label: 'Daily Work Logs', icon: BookOpen },
      { to: '/intern-management/intern/submissions', label: 'My Submissions', icon: FileCheck2 },
      { to: '/intern-management/intern/feedback', label: 'My Feedback', icon: MessageSquare },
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

  const handlePortalLogout = async () => {
    await logout();
    navigate('/intern-management', { replace: true });
  };

  const portalTitle =
    user?.role === 'mentor'
      ? 'Mentor Portal'
      : user?.role === 'intern'
      ? 'Intern Workspace'
      : 'Guide & Internship Portal';

  const canReturnToMainAdmin = false;

  const sidebarContent = (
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

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] dark:bg-[#09090B]">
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
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200/50 bg-white/92 px-4 backdrop-blur-md dark:border-white/[0.06] dark:bg-[#0E0E11]/95 sm:px-6">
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
              <span className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">{portalTitle}</span>
              <span className="hidden rounded-full bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-medium text-indigo-600 dark:text-[#818CF8] sm:inline-block">
                HireFlow Workspace
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canReturnToMainAdmin && (
              <button
                type="button"
                onClick={() => navigate('/')}
                className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#27272A] dark:bg-[#121215] dark:text-[#F1F5F9] dark:hover:bg-[#18181B] sm:inline-flex"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Main Admin
              </button>
            )}

            <button
              type="button"
              onClick={(e) => toggleTheme(e)}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:bg-[#18181B]"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>

            <NotificationDropdown />

            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#27272A] dark:bg-[#121215] dark:text-[#F1F5F9] dark:hover:bg-[#18181B]"
              >
                <UserAvatar user={user} size="sm" />
                <span className="hidden max-w-[120px] truncate md:inline">{user?.name}</span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-[#27272A] dark:bg-[#121215]">
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/profile');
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
      </div>
    </div>
  );
};
