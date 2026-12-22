export const LoadingSkeleton = ({ rows = 5 }) => {
  return (
    <div className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="h-4 w-1/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="flex items-center gap-4">
          <div className="h-9 flex-1 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800/70" />
        </div>
      ))}
    </div>
  );
};
