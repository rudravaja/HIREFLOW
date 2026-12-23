export const LoadingSkeleton = ({ rows = 5 }) => {
  return (
    <div className="space-y-3 rounded-xl border border-slate-200/80 bg-white p-5 dark:border-[#273449] dark:bg-[#151D2C]">
      <div className="h-4 w-1/3 animate-pulse rounded bg-slate-200 dark:bg-[#1A2435]" />
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="flex items-center gap-4">
          <div className="h-9 flex-1 animate-pulse rounded-lg bg-slate-100 dark:bg-[#1A2435]/80" />
        </div>
      ))}
    </div>
  );
};
