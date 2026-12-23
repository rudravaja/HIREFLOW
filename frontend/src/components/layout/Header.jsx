import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Menu, Search, Sun, Moon, Monitor, User, LogOut, Settings } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { NotificationDropdown } from './NotificationDropdown';
import { UserAvatar } from '../common/UserAvatar';

export const Header = ({ onOpenMobileMenu }) => {
  const { user, logout } = useAuth();
  const { theme, themeMode, setThemeMode, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);

  const handleSearch = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/candidates?search=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  return (
    <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between bg-white/92 px-4 backdrop-blur-md dark:border-b dark:border-[#273449]/70 dark:bg-[#101827]/95 sm:px-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden dark:text-[#A1AEC0] dark:hover:bg-[#1A2435]"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <form onSubmit={handleSearch} className="relative hidden sm:block sm:w-72 md:w-96">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-[#718096]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search candidates by name, email, or ID..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-sm text-slate-800 placeholder-slate-400 transition focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-[#273449] dark:bg-[#151D2C] dark:text-[#F1F5F9] dark:placeholder-[#718096] dark:focus:border-[#818CF8] dark:focus:bg-[#1A2435]"
          />
        </form>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={(e) => toggleTheme(e)}
          className="relative flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-[#A1AEC0] dark:hover:bg-[#1A2435] dark:hover:text-[#F1F5F9]"
          aria-label="Toggle theme"
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          <AnimatePresence mode="wait" initial={false}>
            {theme === 'dark' ? (
              <motion.span
                key="sun"
                initial={{ opacity: 0, rotate: -90, scale: 0.6 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                exit={{ opacity: 0, rotate: 90, scale: 0.6 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                className="flex items-center justify-center"
              >
                <Sun className="h-5 w-5" />
              </motion.span>
            ) : (
              <motion.span
                key="moon"
                initial={{ opacity: 0, rotate: 90, scale: 0.6 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                exit={{ opacity: 0, rotate: -90, scale: 0.6 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                className="flex items-center justify-center"
              >
                <Moon className="h-5 w-5" />
              </motion.span>
            )}
          </AnimatePresence>
        </button>

        <NotificationDropdown />

        <div className="relative">
          <button
            type="button"
            onClick={() => setProfileOpen((o) => !o)}
            className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-[#273449] dark:bg-[#151D2C] dark:text-[#F1F5F9] dark:hover:bg-[#1A2435]"
          >
            <UserAvatar user={user} size="sm" />
            <span className="hidden max-w-[120px] truncate md:inline">{user?.name}</span>
          </button>

          {profileOpen && (
            <div
              onMouseLeave={() => setProfileOpen(false)}
              className="absolute right-0 z-40 mt-2 w-56 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg dark:border-[#273449] dark:bg-[#1B2638] dark:shadow-2xl dark:shadow-black/50"
            >
              <div className="border-b border-slate-100 px-4 py-2 dark:border-[#273449]">
                <p className="truncate text-xs font-semibold text-slate-900 dark:text-[#F1F5F9]">
                  {user?.name}
                </p>
                <p className="truncate text-[11px] text-slate-400 capitalize dark:text-[#718096]">
                  {user?.role}
                </p>
              </div>
              <div className="border-b border-slate-100 px-3 py-2 dark:border-[#273449]">
                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-[#718096]">
                  Appearance
                </p>
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-[#101827]">
                  {[
                    { id: 'light', label: 'Light', icon: Sun },
                    { id: 'dark', label: 'Dark', icon: Moon },
                    { id: 'system', label: 'System', icon: Monitor },
                  ].map((m) => {
                    const MIcon = m.icon;
                    const active = themeMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={(e) => setThemeMode(m.id, e)}
                        className={`flex items-center justify-center gap-1 rounded-md py-1 text-[11px] font-medium transition ${
                          active
                            ? 'bg-white text-slate-900 shadow-2xs dark:bg-[#1B2638] dark:text-[#F1F5F9]'
                            : 'text-slate-500 hover:text-slate-700 dark:text-[#718096] dark:hover:text-[#A1AEC0]'
                        }`}
                      >
                        <MIcon className="h-3 w-3" />
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  navigate('/profile');
                }}
                className="flex w-full items-center gap-2 px-4 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 dark:text-[#A1AEC0] dark:hover:bg-[#1A2435] dark:hover:text-[#F1F5F9]"
              >
                <User className="h-3.5 w-3.5" /> Profile &amp; Password
              </button>
              {user?.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    navigate('/settings');
                  }}
                  className="flex w-full items-center gap-2 px-4 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 dark:text-[#A1AEC0] dark:hover:bg-[#1A2435] dark:hover:text-[#F1F5F9]"
                >
                  <Settings className="h-3.5 w-3.5" /> System Settings
                </button>
              )}
              <button
                type="button"
                onClick={logout}
                className="flex w-full items-center gap-2 px-4 py-2 text-left text-xs text-rose-600 hover:bg-rose-50 dark:text-[#FB7185] dark:hover:bg-[#FB7185]/10"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
