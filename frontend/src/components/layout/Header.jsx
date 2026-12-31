import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Menu, Search, Sun, Moon, User, LogOut, Settings, ChevronDown } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { NotificationDropdown } from './NotificationDropdown';
import { UserAvatar } from '../common/UserAvatar';
import { StatusBadge } from '../common/StatusBadge';

export const Header = ({ onOpenMobileMenu }) => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const userRoles = Array.isArray(user?.roles) && user.roles.length > 0 ? user.roles : [user?.role];
  const storedMainRole =
    typeof window !== 'undefined' ? sessionStorage.getItem('hf_main_selected_role') || '' : '';
  const activeMainRole =
    storedMainRole && userRoles.includes(storedMainRole) ? storedMainRole : user?.role;
  const [searchQuery, setSearchQuery] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/candidates?search=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  return (
    <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200/40 bg-white/92 px-4 backdrop-blur-md dark:border-white/[0.06] dark:bg-[#0E0E11]/95 sm:px-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden dark:text-[#A1A1AA] dark:hover:bg-[#18181B]"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <form onSubmit={handleSearch} className="relative hidden sm:block sm:w-72 md:w-96">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-[#71717A]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search candidates by name, email, or ID..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-sm text-slate-800 placeholder-slate-400 transition focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-[#27272A] dark:bg-[#121215] dark:text-[#F1F5F9] dark:placeholder-[#71717A] dark:focus:border-[#818CF8] dark:focus:bg-[#18181B]"
          />
        </form>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={(e) => toggleTheme(e)}
          className="relative flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#F1F5F9]"
          aria-label="Toggle theme"
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </button>

        <NotificationDropdown />

        <div className="relative" ref={profileRef}>
          <button
            type="button"
            onClick={() => setProfileOpen((o) => !o)}
            className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-[#27272A] dark:bg-[#121215] dark:text-[#F1F5F9] dark:hover:bg-[#18181B]"
          >
            <UserAvatar user={user} size="sm" />
            <span className="hidden max-w-[120px] truncate md:inline">{user?.name}</span>
            <ChevronDown
              className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-150 dark:text-[#71717A] ${profileOpen ? 'rotate-180' : ''
                }`}
            />
          </button>

          <AnimatePresence>
            {profileOpen && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.97 }}
                transition={{ duration: 0.14, ease: 'easeOut' }}
                className="absolute right-0 z-40 mt-2 w-64 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-[#27272A] dark:bg-[#1A1A1F] dark:shadow-2xl dark:shadow-black/60"
              >
                {/* User Summary Header */}
                <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50/70 px-4 py-3.5 dark:border-[#27272A] dark:bg-[#121215]">
                  <UserAvatar user={user} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-[#F1F5F9]">
                      {user?.name}
                    </p>
                    <p className="truncate text-[11px] text-slate-500 dark:text-[#71717A]">
                      {user?.email}
                    </p>
                    <div className="mt-1.5">
                      <StatusBadge status={activeMainRole} />
                    </div>
                  </div>
                </div>

                {/* Menu Actions */}
                <div className="p-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/profile');
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#F1F5F9]"
                  >
                    <User className="h-4 w-4 text-slate-400 dark:text-[#71717A]" />
                    <span>Profile &amp; Password</span>
                  </button>
                  {activeMainRole === 'admin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('/settings');
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#F1F5F9]"
                    >
                      <Settings className="h-4 w-4 text-slate-400 dark:text-[#71717A]" />
                      <span>System Settings</span>
                    </button>
                  )}
                  {(() => {
                    const roles = Array.isArray(user?.roles) && user.roles.length > 0 ? user.roles : [user?.role];
                    const targets = [
                      roles.includes('mentor') && { label: 'Switch to Mentor Portal', to: '/intern-management/login/mentor' },
                      roles.includes('guide') && { label: 'Switch to Guide Portal', to: '/intern-management/login/guide' },
                      roles.includes('intern') && { label: 'Switch to Intern Portal', to: '/intern-management/login/intern' },
                    ].filter(Boolean);
                    if (!targets.length) return null;
                    return (
                      <div className="mt-1 border-t border-slate-100 pt-1 dark:border-[#27272A]">
                        {targets.map((t) => (
                          <button
                            key={t.to}
                            type="button"
                            onClick={() => {
                              setProfileOpen(false);
                              navigate(t.to);
                            }}
                            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-indigo-600 transition hover:bg-indigo-50 dark:text-[#818CF8] dark:hover:bg-indigo-500/15"
                          >
                            <span>{t.label}</span>
                          </button>
                        ))}
                      </div>
                    );
                  })()}
                </div>

                {/* Sign Out */}
                <div className="border-t border-slate-100 p-1.5 dark:border-[#27272A]">
                  <button
                    type="button"
                    onClick={async () => {
                      setProfileOpen(false);
                      await logout('main');
                      navigate('/admin/login', { replace: true });
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-rose-600 transition hover:bg-rose-50 dark:text-[#FB7185] dark:hover:bg-[#FB7185]/15"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
};
