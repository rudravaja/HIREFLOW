import { NavLink, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  LayoutDashboard,
  Users,
  Kanban,
  Briefcase,
  CalendarClock,
  Building2,
  GraduationCap,
  UserCheck,
  BarChart3,
  History,
  ShieldCheck,
  Settings,
  LogOut,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { StatusBadge } from '../common/StatusBadge';
import { UserAvatar } from '../common/UserAvatar';

const NAV_SECTIONS = [
  {
    title: 'Overview',
    items: [
      { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['admin', 'recruiter', 'interviewer'] },
    ],
  },
  {
    title: 'Recruitment',
    items: [
      { to: '/candidates', label: 'Candidates', icon: Users, roles: ['admin', 'recruiter', 'interviewer'] },
      { to: '/pipeline', label: 'Pipeline', icon: Kanban, roles: ['admin', 'recruiter'] },
      { to: '/jobs', label: 'Jobs', icon: Briefcase, roles: ['admin', 'recruiter', 'interviewer'] },
      { to: '/interviews', label: 'Interviews', icon: CalendarClock, roles: ['admin', 'recruiter', 'interviewer'] },
    ],
  },
  {
    title: 'Workforce',
    items: [
      { to: '/departments', label: 'Departments', icon: Building2, roles: ['admin', 'recruiter'] },
      { to: '/internships', label: 'Internships', icon: GraduationCap, roles: ['admin', 'recruiter'] },
      { to: '/employees', label: 'Employees', icon: UserCheck, roles: ['admin'] },
    ],
  },
  {
    title: 'Analytics & Logs',
    items: [
      { to: '/reports', label: 'Reports & Analytics', icon: BarChart3, roles: ['admin', 'recruiter'] },
      { to: '/activity-logs', label: 'Activity Logs', icon: History, roles: ['admin', 'recruiter'] },
    ],
  },
  {
    title: 'Administration',
    items: [
      { to: '/users', label: 'User Management', icon: ShieldCheck, roles: ['admin'] },
      { to: '/settings', label: 'Settings', icon: Settings, roles: ['admin'] },
    ],
  },
];

export const Sidebar = ({ collapsed, setCollapsed, mobileOpen, setMobileOpen }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const shouldReduceMotion = useReducedMotion();
  const userRoles =
    Array.isArray(user?.roles) && user.roles.length > 0
      ? user.roles
      : user?.role
      ? [user.role]
      : [];
  const storedMainRole =
    typeof window !== 'undefined' ? sessionStorage.getItem('hf_main_selected_role') || '' : '';
  const activeMainRole =
    storedMainRole && userRoles.includes(storedMainRole) ? storedMainRole : null;
  const effectiveRoles = activeMainRole ? [activeMainRole] : userRoles;
  const visibleSections = NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items
      .filter((item) => item.roles.some((r) => effectiveRoles.includes(r)))
      .map((item) => ({
        ...item,
        label:
          user?.role === 'intern' && item.internLabel
            ? item.internLabel
            : user?.role === 'mentor' && item.mentorLabel
            ? item.mentorLabel
            : item.label,
      })),
  })).filter((section) => section.items.length > 0);

  const content = (
    <div className="flex h-full flex-col border-r border-slate-200 bg-white text-slate-600 dark:border-[#27272A] dark:bg-[#0C0C0F] dark:text-[#A1A1AA]">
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

      {/* Navigation */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {visibleSections.map((section, sectionIdx) => (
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
                if (item.external) {
                  return (
                    <a
                      key={item.to}
                      href={item.to}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setMobileOpen(false)}
                      className={`group relative flex items-center rounded-lg py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#F1F5F9] ${
                        collapsed ? 'justify-center px-2' : 'gap-3 px-3'
                      }`}
                      title={collapsed ? item.label : undefined}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {!collapsed && (
                        <>
                          <span className="truncate">{item.label}</span>
                          <span className="ml-auto text-[10px] text-slate-400">↗</span>
                        </>
                      )}
                    </a>
                  );
                }
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/admin/dashboard'}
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
                            layoutId="hr-sidebar-active-pill"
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
              navigate('/profile');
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
              <StatusBadge status={activeMainRole || user?.role} />
            </div>
          </div>
        ) : (
          <div className="mb-2 flex justify-center">
            <button
              type="button"
              onClick={() => navigate('/profile')}
              title={`${user?.name} (Profile)`}
              className="rounded-full transition hover:ring-2 hover:ring-indigo-500"
            >
              <UserAvatar user={user} size="md" />
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={async () => {
            await logout('main');
            navigate('/admin/login', { replace: true });
          }}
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
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`no-print hidden shrink-0 transition-[width] duration-300 ease-out lg:block ${
          collapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{content}</div>
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
              onClick={() => setMobileOpen(false)}
            />
            <motion.div
              initial={shouldReduceMotion ? false : { x: -264 }}
              animate={{ x: 0 }}
              exit={{ x: -264 }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className="relative z-10 h-full w-64"
            >
              {content}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};
