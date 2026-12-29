import { useState, useRef, useEffect } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { api, getErrorMessage } from '../../services/api';

const resolveNotificationLink = (rawLink, pathname) => {
  const link = String(rawLink || '').trim();
  if (!link) return null;

  const activePortalBase = pathname.startsWith('/intern-management/mentor')
    ? '/intern-management/mentor'
    : pathname.startsWith('/intern-management/guide')
    ? '/intern-management/guide'
    : pathname.startsWith('/intern-management/intern')
    ? '/intern-management/intern'
    : null;

  if (!activePortalBase) {
    return link;
  }

  // Already a valid route inside the active portal
  if (link.startsWith(`${activePortalBase}/`) || link === activePortalBase) {
    return link;
  }

  // Rewrite cross-portal or legacy task links to stay inside the current portal
  const taskMatch = link.match(/^\/(?:intern-tasks|intern-management\/(?:mentor|guide|intern)\/tasks)\/([^/?#]+)/);
  if (taskMatch) {
    return `${activePortalBase}/tasks/${taskMatch[1]}`;
  }

  if (link === '/daily-logs' || /^\/intern-management\/(?:mentor|guide|intern)\/reports$/.test(link)) {
    return `${activePortalBase}/reports`;
  }

  if (link === '/mentor/interns') return '/intern-management/mentor/interns';
  if (link === '/intern/mentor') return '/intern-management/intern/mentor';
  if (link === '/intern/feedback') return '/intern-management/intern/feedback';

  // Never bounce an intern-management user out to an unrelated main-admin route
  if (!link.startsWith('/intern-management/')) {
    return `${activePortalBase}/dashboard`;
  }

  return link;
};

export const NotificationDropdown = () => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const { data } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      const res = await api.get('/notifications');
      return res.data.data;
    },
    refetchInterval: 60000,
  });

  const invalidateNotificationQueries = () => {
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
    queryClient.invalidateQueries({ queryKey: ['internship-notifications'] });
  };

  const markReadMutation = useMutation({
    mutationFn: (id) => api.patch(`/notifications/${id}/read`),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ['notifications'] });
      const previous = queryClient.getQueryData(['notifications']);
      queryClient.setQueryData(['notifications'], (old) => {
        if (!old) return old;
        const target = old.notifications?.find((n) => n._id === id);
        const wasUnread = target && !target.isRead;
        return {
          ...old,
          notifications: (old.notifications || []).map((n) =>
            n._id === id ? { ...n, isRead: true } : n
          ),
          unreadCount: wasUnread ? Math.max(0, (old.unreadCount || 0) - 1) : old.unreadCount || 0,
        };
      });
      return { previous };
    },
    onError: (err, _id, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['notifications'], context.previous);
      }
      toast.error(getErrorMessage(err, 'Failed to mark notification as read'));
    },
    onSettled: invalidateNotificationQueries,
  });

  const markAllMutation = useMutation({
    mutationFn: () => api.post('/notifications/mark-all-read'),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: ['notifications'] });
      const previous = queryClient.getQueryData(['notifications']);
      queryClient.setQueryData(['notifications'], (old) => {
        if (!old) return old;
        return {
          ...old,
          notifications: (old.notifications || []).map((n) => ({ ...n, isRead: true })),
          unreadCount: 0,
        };
      });
      return { previous };
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['notifications'], context.previous);
      }
      toast.error(getErrorMessage(err, 'Failed to mark all notifications as read'));
    },
    onSettled: invalidateNotificationQueries,
  });

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const notifications = data?.notifications || [];
  const unreadCount = data?.unreadCount || 0;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 dark:text-[#A1A1AA] dark:hover:bg-[#18181B] dark:hover:text-[#F1F5F9]"
        aria-label="Notifications"
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-bold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.14 }}
            className="absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-[#27272A] dark:bg-[#1A1A1F] dark:shadow-2xl dark:shadow-black/50 sm:w-96"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-[#27272A]">
              <span className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">
                Notifications
              </span>
              {unreadCount > 0 && (
                <button
                  type="button"
                  disabled={markAllMutation.isPending}
                  onClick={() => markAllMutation.mutate()}
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 disabled:opacity-50 dark:text-[#818CF8] dark:hover:text-indigo-300"
                >
                  <CheckCheck className="h-3.5 w-3.5" /> Mark all read
                </button>
              )}
            </div>

            <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto dark:divide-[#27272A]">
              {notifications.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-slate-400 dark:text-[#71717A]">
                  You&apos;re all caught up! No notifications.
                </div>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n._id}
                    onClick={() => {
                      if (!n.isRead) markReadMutation.mutate(n._id);
                      if (n.link) {
                        setOpen(false);
                        const target = resolveNotificationLink(n.link, pathname);
                        if (target) navigate(target);
                      }
                    }}
                    className={`cursor-pointer px-4 py-3 transition hover:bg-slate-50 dark:hover:bg-[#18181B] ${
                      !n.isRead ? 'bg-indigo-50/50 dark:bg-[#818CF8]/10' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-800 dark:text-[#F1F5F9]">
                        {n.title}
                      </p>
                      {!n.isRead && (
                        <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-indigo-600 dark:bg-[#818CF8]" />
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-[#A1A1AA]">{n.message}</p>
                    <p className="mt-1 text-[10px] text-slate-400 dark:text-[#71717A]">
                      {new Date(n.createdAt).toLocaleString()}
                    </p>
                  </div>
                ))
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
