import { TrendingUp, TrendingDown } from 'lucide-react';

export const DashboardCard = ({
  title,
  value,
  icon: Icon,
  trend = null,
  trendLabel = 'vs last 30d',
  accentColor = 'indigo',
  onClick,
  children,
  subtitle,
}) => {
  const colorMap = {
    indigo: 'bg-indigo-50 text-indigo-600 dark:bg-[#818CF8]/15 dark:text-[#818CF8]',
    emerald: 'bg-emerald-50 text-emerald-600 dark:bg-[#34D399]/15 dark:text-[#34D399]',
    amber: 'bg-amber-50 text-amber-600 dark:bg-[#FBBF24]/15 dark:text-[#FBBF24]',
    sky: 'bg-sky-50 text-sky-600 dark:bg-[#60A5FA]/15 dark:text-[#60A5FA]',
    violet: 'bg-violet-50 text-violet-600 dark:bg-[#818CF8]/15 dark:text-[#818CF8]',
    rose: 'bg-rose-50 text-rose-600 dark:bg-[#FB7185]/15 dark:text-[#FB7185]',
  };

  if (children) {
    return (
      <div
        data-typo="card"
        className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none"
      >
        {(title || subtitle) && (
          <div className="mb-4">
            {title && (
              <h2 className="text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">{title}</h2>
            )}
            {subtitle && (
              <p className="mt-0.5 text-xs text-slate-500 dark:text-[#A1A1AA]">{subtitle}</p>
            )}
          </div>
        )}
        {children}
      </div>
    );
  }

  return (
    <div
      data-typo="card"
      onClick={onClick}
      className={`rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs transition-[transform,box-shadow,border-color,background-color] duration-150 ease-out dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none ${
        onClick
          ? 'cursor-pointer hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md active:translate-y-0 dark:hover:border-[#818CF8]/50 dark:hover:bg-[#18181B]'
          : ''
      }`}
    >
      <div className="flex items-start justify-between">
        <div>
          <p
            data-typo="label"
            className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-[#A1A1AA]"
          >
            {title}
          </p>
          <p data-typo="metric" className="mt-2 text-2xl font-semibold tabular-nums text-slate-900 dark:text-[#F1F5F9]">
            {value}
          </p>
        </div>
        {Icon && (
          <div className={`rounded-lg p-2.5 ${colorMap[accentColor] || colorMap.indigo}`}>
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>

      {trend !== null && trend !== undefined && (
        <div className="mt-3 flex items-center gap-1.5 text-xs">
          {trend >= 0 ? (
            <span className="inline-flex items-center gap-0.5 font-medium text-emerald-600 dark:text-[#34D399]">
              <TrendingUp className="h-3.5 w-3.5" />+{trend}%
            </span>
          ) : (
            <span className="inline-flex items-center gap-0.5 font-medium text-rose-600 dark:text-[#FB7185]">
              <TrendingDown className="h-3.5 w-3.5" />
              {trend}%
            </span>
          )}
          <span className="text-slate-400 dark:text-[#71717A]">{trendLabel}</span>
        </div>
      )}
    </div>
  );
};
