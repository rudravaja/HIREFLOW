import { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from 'lucide-react';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

const pad = (n) => String(n).padStart(2, '0');

const toYMD = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export const getTodayYMD = () => toYMD(new Date());

const parseYMD = (str) => {
  if (!str || typeof str !== 'string') return null;
  const parts = str.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const [y, m, d] = parts;
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return dt;
};

const formatDisplay = (str) => {
  const dt = parseYMD(str);
  if (!dt) return '';
  return `${pad(dt.getDate())} ${SHORT_MONTHS[dt.getMonth()]} ${dt.getFullYear()}`;
};

export const DatePicker = ({
  value = '',
  onChange,
  placeholder = 'Select date',
  className = '',
  title,
  disabled = false,
  allowClear = true,
  compact = false,
  minDate = '',
}) => {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState('days'); // 'days' | 'months'
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const [coords, setCoords] = useState({ top: 0, left: 0, placement: 'bottom' });

  const selectedDate = useMemo(() => parseYMD(value), [value]);
  const minParsedDate = useMemo(() => parseYMD(minDate), [minDate]);
  const today = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);

  const [viewYear, setViewYear] = useState(() => (selectedDate || today).getFullYear());
  const [viewMonth, setViewMonth] = useState(() => (selectedDate || today).getMonth());

  useEffect(() => {
    if (open) {
      const base =
        selectedDate && (!minParsedDate || selectedDate >= minParsedDate)
          ? selectedDate
          : minParsedDate && today < minParsedDate
            ? minParsedDate
            : today;
      setViewYear(base.getFullYear());
      setViewMonth(base.getMonth());
      setMode('days');
    }
  }, [open, selectedDate, minParsedDate, today]);

  const computePosition = () => {
    if (!triggerRef.current) return { top: 0, left: 0, placement: 'bottom' };
    const rect = triggerRef.current.getBoundingClientRect();
    const popW = 288;
    const popH = 336;
    const spaceBelow = window.innerHeight - rect.bottom;
    const placement = spaceBelow < popH && rect.top > popH ? 'top' : 'bottom';
    const top = placement === 'bottom' ? rect.bottom + 6 : rect.top - popH - 6;
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - popW - 8);
    return { top, left, placement };
  };

  useEffect(() => {
    if (!open) return;
    const handleReposition = () => setCoords(computePosition());
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleClickOutside = (e) => {
      if (
        triggerRef.current &&
        !triggerRef.current.contains(e.target) &&
        popoverRef.current &&
        !popoverRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open]);

  const calendarDays = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
    const startWeekday = firstDayOfMonth.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const cells = [];
    for (let i = startWeekday - 1; i >= 0; i--) {
      const d = daysInPrevMonth - i;
      cells.push({ date: new Date(viewYear, viewMonth - 1, d), outside: true });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ date: new Date(viewYear, viewMonth, d), outside: false });
    }
    const remaining = 42 - cells.length;
    for (let d = 1; d <= remaining; d++) {
      cells.push({ date: new Date(viewYear, viewMonth + 1, d), outside: true });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const isPrevDisabled = useMemo(() => {
    if (!minParsedDate) return false;
    if (mode === 'months') {
      return viewYear <= minParsedDate.getFullYear();
    }
    return (
      viewYear < minParsedDate.getFullYear() ||
      (viewYear === minParsedDate.getFullYear() && viewMonth <= minParsedDate.getMonth())
    );
  }, [minParsedDate, mode, viewYear, viewMonth]);

  const prevStep = () => {
    if (isPrevDisabled) return;
    if (mode === 'months') {
      setViewYear((y) => y - 1);
      return;
    }
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextStep = () => {
    if (mode === 'months') {
      setViewYear((y) => y + 1);
      return;
    }
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSelectDate = (dt) => {
    if (minDate && toYMD(dt) < minDate) return;
    onChange?.(toYMD(dt));
    setOpen(false);
  };

  const handleClear = (e) => {
    e?.stopPropagation();
    onChange?.('');
    setOpen(false);
  };

  const displayText = formatDisplay(value);
  const selectedYMD = selectedDate ? toYMD(selectedDate) : '';
  const todayYMD = toYMD(today);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        title={title}
        onClick={() => {
          if (disabled) return;
          if (open) {
            setOpen(false);
          } else {
            setCoords(computePosition());
            setOpen(true);
          }
        }}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white text-left transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:focus:border-[#818CF8] ${
          compact ? 'px-2.5 py-2 text-xs' : 'px-3 py-2 text-sm'
        } ${open ? 'border-indigo-500 ring-2 ring-indigo-500/20 dark:border-[#818CF8]' : ''} ${className}`}
      >
        <span
          className={`truncate tabular-nums ${
            displayText ? 'text-slate-900 dark:text-[#F1F5F9]' : 'text-slate-400 dark:text-[#71717A]'
          }`}
        >
          {displayText || placeholder}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {allowClear && displayText && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              aria-label="Clear date"
              onClick={handleClear}
              className="rounded p-0.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:text-[#71717A] dark:hover:bg-[#27272A] dark:hover:text-[#F1F5F9]"
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
          <CalendarIcon className="h-4 w-4 text-slate-400 dark:text-[#71717A]" />
        </span>
      </button>

      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              ref={popoverRef}
              initial={{ opacity: 0, y: coords.placement === 'bottom' ? -6 : 6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: coords.placement === 'bottom' ? -4 : 4, scale: 0.97 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              style={{
                top: coords.top,
                left: coords.left,
                width: 288,
                transformOrigin: coords.placement === 'bottom' ? 'top center' : 'bottom center',
              }}
              className="fixed z-[100] select-none overflow-hidden rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-[#27272A] dark:bg-[#1A1A1F] dark:shadow-2xl dark:shadow-black/70"
            >
              {/* Header */}
              <div className="mb-2.5 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setMode((m) => (m === 'days' ? 'months' : 'days'))}
                  className="rounded-lg px-2 py-1 text-sm font-semibold text-slate-900 transition hover:bg-slate-100 dark:text-[#F1F5F9] dark:hover:bg-[#27272A]"
                >
                  {mode === 'days' ? `${MONTHS[viewMonth]} ${viewYear}` : viewYear}
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={prevStep}
                    disabled={isPrevDisabled}
                    aria-label="Previous"
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-35 dark:text-[#A1A1AA] dark:hover:bg-[#27272A] dark:hover:text-[#F1F5F9]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={nextStep}
                    aria-label="Next"
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-[#A1A1AA] dark:hover:bg-[#27272A] dark:hover:text-[#F1F5F9]"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {mode === 'months' ? (
                <div className="grid grid-cols-3 gap-1.5 py-2">
                  {SHORT_MONTHS.map((mName, idx) => {
                    const isCurrent = idx === viewMonth;
                    const isMonthDisabled =
                      minParsedDate &&
                      (viewYear < minParsedDate.getFullYear() ||
                        (viewYear === minParsedDate.getFullYear() && idx < minParsedDate.getMonth()));
                    return (
                      <button
                        key={mName}
                        type="button"
                        disabled={isMonthDisabled}
                        onClick={() => {
                          if (isMonthDisabled) return;
                          setViewMonth(idx);
                          setMode('days');
                        }}
                        className={`rounded-lg py-2 text-xs font-medium transition ${
                          isMonthDisabled
                            ? 'cursor-not-allowed text-slate-300 opacity-45 dark:text-[#52525B]'
                            : isCurrent
                              ? 'bg-indigo-600 text-white dark:bg-[#818CF8] dark:text-[#09090B]'
                              : 'text-slate-700 hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:bg-[#27272A] dark:hover:text-[#F1F5F9]'
                        }`}
                      >
                        {mName}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <>
                  {/* Weekdays */}
                  <div className="mb-1 grid grid-cols-7 text-center">
                    {WEEKDAYS.map((wd) => (
                      <span
                        key={wd}
                        className="py-1 text-[11px] font-medium text-slate-400 dark:text-[#71717A]"
                      >
                        {wd}
                      </span>
                    ))}
                  </div>

                  {/* Day Grid */}
                  <div className="grid grid-cols-7 gap-0.5">
                    {calendarDays.map(({ date, outside }) => {
                      const ymd = toYMD(date);
                      const isSelected = ymd === selectedYMD;
                      const isToday = ymd === todayYMD;
                      const isDayDisabled = Boolean(minDate && ymd < minDate);
                      return (
                        <button
                          key={ymd}
                          type="button"
                          disabled={isDayDisabled}
                          onClick={() => handleSelectDate(date)}
                          className={`flex h-8 w-full items-center justify-center rounded-lg text-xs tabular-nums transition ${
                            isDayDisabled
                              ? 'cursor-not-allowed text-slate-300 opacity-45 dark:text-[#3F3F46]'
                              : isSelected
                                ? 'bg-indigo-600 font-semibold text-white shadow-xs dark:bg-[#818CF8] dark:text-[#09090B]'
                                : isToday
                                  ? 'border border-indigo-500/60 font-semibold text-indigo-600 hover:bg-indigo-50 dark:border-[#818CF8]/60 dark:text-[#818CF8] dark:hover:bg-[#818CF8]/15'
                                  : outside
                                    ? 'text-slate-300 hover:bg-slate-100/70 dark:text-[#52525B] dark:hover:bg-[#27272A]/60'
                                    : 'text-slate-700 hover:bg-slate-100 dark:text-[#F1F5F9] dark:hover:bg-[#27272A]'
                          }`}
                        >
                          {date.getDate()}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {/* Footer */}
              <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 dark:border-[#27272A]">
                {allowClear ? (
                  <button
                    type="button"
                    onClick={handleClear}
                    className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-[#A1A1AA] dark:hover:bg-[#27272A] dark:hover:text-[#F1F5F9]"
                  >
                    Clear
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  disabled={Boolean(minDate && todayYMD < minDate)}
                  onClick={() => handleSelectDate(today)}
                  className="rounded-md px-2 py-1 text-xs font-medium text-indigo-600 transition hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-[#818CF8] dark:hover:bg-[#818CF8]/15"
                >
                  Today
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </>
  );
};
