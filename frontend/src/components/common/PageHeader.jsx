import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';

export const PageHeader = ({ title, subtitle, breadcrumbs = [], actions }) => {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        {breadcrumbs.length > 0 && (
          <nav className="mb-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-[#718096]">
            {breadcrumbs.map((crumb, idx) => (
              <span key={idx} className="flex items-center gap-1.5">
                {idx > 0 && <ChevronRight className="h-3.5 w-3.5" />}
                {crumb.to ? (
                  <Link to={crumb.to} className="hover:text-indigo-600 dark:hover:text-[#818CF8]">
                    {crumb.label}
                  </Link>
                ) : (
                  <span className="font-medium text-slate-700 dark:text-[#A1AEC0]">{crumb.label}</span>
                )}
              </span>
            ))}
          </nav>
        )}
        <h1
          data-typo="page-title"
          className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-[#F1F5F9]"
        >
          {title}
        </h1>
        {subtitle && (
          <p data-typo="label" className="mt-0.5 text-sm text-slate-500 dark:text-[#A1AEC0]">
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
};
