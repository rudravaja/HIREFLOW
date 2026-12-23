import { Inbox } from 'lucide-react';

export const EmptyState = ({
  icon: Icon = Inbox,
  title = 'Nothing here yet',
  description = 'No records match your current view.',
  action,
}) => {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-[#27272A] dark:bg-[#121215]">
      <div className="rounded-full bg-slate-100 p-3 text-slate-400 dark:bg-[#18181B] dark:text-[#71717A]">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-[#F1F5F9]">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-[#A1A1AA]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
};
