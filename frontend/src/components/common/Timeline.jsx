import { Clock } from 'lucide-react';

export const Timeline = ({ items = [] }) => {
  if (!items.length) {
    return <p className="text-xs text-slate-400">No timeline events recorded yet.</p>;
  }

  return (
    <ol className="relative space-y-4 border-l border-slate-200 pl-5 dark:border-[#27272A]">
      {items.map((item, idx) => (
        <li key={item._id || idx} className="relative">
          <span className="absolute -left-[25px] top-1 flex h-4 w-4 items-center justify-center rounded-full bg-indigo-100 text-indigo-600 ring-4 ring-white dark:bg-[#818CF8]/20 dark:text-[#818CF8] dark:ring-[#121215]">
            <Clock className="h-2.5 w-2.5" />
          </span>
          <p className="text-sm font-medium text-slate-800 dark:text-[#F1F5F9]">{item.title}</p>
          {item.description && (
            <p className="mt-0.5 text-xs text-slate-500 dark:text-[#A1A1AA]">{item.description}</p>
          )}
          {item.date && (
            <p className="mt-1 text-[11px] text-slate-400 dark:text-[#71717A]">
              {new Date(item.date).toLocaleString()}
            </p>
          )}
        </li>
      ))}
    </ol>
  );
};
