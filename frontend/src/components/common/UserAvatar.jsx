const resolveAvatarUrl = (avatarUrl) => {
  if (!avatarUrl) return '';
  if (avatarUrl.startsWith('http') || avatarUrl.startsWith('blob:') || avatarUrl.startsWith('data:')) {
    return avatarUrl;
  }
  const base = import.meta.env.VITE_API_URL
    ? import.meta.env.VITE_API_URL.replace(/\/api$/, '')
    : '';
  return `${base}${avatarUrl}`;
};

const SIZE_MAP = {
  sm: 'h-7 w-7 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-16 w-16 text-xl',
  xl: 'h-28 w-28 text-3xl',
};

export const UserAvatar = ({ user, previewUrl = '', size = 'sm', className = '' }) => {
  const src = previewUrl || resolveAvatarUrl(user?.avatarUrl);
  const sizeClass = SIZE_MAP[size] || SIZE_MAP.sm;

  if (src) {
    return (
      <img
        src={src}
        alt={user?.name || 'Profile'}
        className={`shrink-0 rounded-full object-cover object-top shadow-sm ring-2 ring-indigo-500/30 dark:ring-indigo-400/40 ${sizeClass} ${className}`}
      />
    );
  }

  return (
    <div
      className={`flex shrink-0 items-center justify-center rounded-full bg-indigo-600 font-bold text-white ${sizeClass} ${className}`}
    >
      {user?.name?.charAt(0).toUpperCase() || 'U'}
    </div>
  );
};
