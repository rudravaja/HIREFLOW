import { ChevronLeft, ChevronRight, ArrowUpDown } from 'lucide-react';
import { EmptyState } from './EmptyState';
import { LoadingSkeleton } from './LoadingSkeleton';
import { useHorizontalWheelScroll } from '../../hooks/useHorizontalWheelScroll';

export const DataTable = ({
  columns,
  data = [],
  loading = false,
  emptyTitle = 'No records found',
  emptyDescription = 'Try adjusting your search or filter criteria.',
  onRowClick,
  pagination,
  onPageChange,
  sortBy,
  sortOrder,
  onSort,
}) => {
  const scrollRef = useHorizontalWheelScroll();

  if (loading) {
    return <LoadingSkeleton rows={6} />;
  }

  if (!data.length) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-xs dark:border-[#27272A] dark:bg-[#121215] dark:shadow-none">
      <div ref={scrollRef} className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium uppercase tracking-wider text-slate-500 dark:border-[#27272A] dark:bg-[#0E0E11] dark:text-[#A1A1AA]">
            <tr>
              {columns.map((col) => (
                <th key={col.key} className={`px-4 py-3.5 whitespace-nowrap ${col.headerClassName || ''}`}>
                  {col.sortable && onSort ? (
                    <button
                      type="button"
                      onClick={() =>
                        onSort(col.key, sortBy === col.key && sortOrder === 'asc' ? 'desc' : 'asc')
                      }
                      className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-[#F1F5F9]"
                    >
                      {col.label}
                      <ArrowUpDown className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    col.label
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-[#27272A]/70">
            {data.map((row, rowIdx) => (
              <tr
                key={row._id || rowIdx}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={`transition-colors ${
                  onRowClick
                    ? 'cursor-pointer hover:bg-slate-50/80 dark:hover:bg-[#18181B]'
                    : 'hover:bg-slate-50/40 dark:hover:bg-[#18181B]/60'
                }`}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-4 py-3.5 text-slate-700 dark:text-[#F1F5F9] ${col.cellClassName || ''}`}
                  >
                    {col.render ? col.render(row) : row[col.key] ?? '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-500 dark:border-[#27272A] dark:bg-[#0E0E11]/60 dark:text-[#A1A1AA]">
          <span>
            Showing page <strong className="text-slate-800 dark:text-[#F1F5F9]">{pagination.page}</strong> of{' '}
            <strong className="text-slate-800 dark:text-[#F1F5F9]">{pagination.totalPages}</strong> ({pagination.total} total)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => onPageChange(pagination.page - 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:hover:bg-[#1A1A1F]"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => onPageChange(pagination.page + 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:hover:bg-[#1A1A1F]"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
