import { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Clock, Check } from 'lucide-react';

const pad = (n) => String(n).padStart(2, '0');

const format12h = (hhmm) => {
  if (!hhmm || !hhmm.includes(':')) return '';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${pad(h12)}:${pad(m)} ${period}`;
};

const buildSlots = (stepMinutes = 15) => {
  const slots = [];
  for (let total = 0; total < 24 * 60; total += stepMinutes) {
    const h = Math.floor(total / 60);
    const m = total % 60;
    slots.push(`${pad(h)}:${pad(m)}`);
  }
  return slots;
};

export const TimePicker = ({
  value = '',
  onChange,
  minTime = '',
  strictMin = false,
  placeholder = 'Select time',
  disabled = false,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const listRef = useRef(null);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 200, placement: 'bottom' });

  const slots = useMemo(() => {
    const base = buildSlots(15);
    if (value && !base.includes(value)) {
      return [...base, value].sort();
    }
    return base;
  }, [value]);

  const isSlotDisabled = (slot) => {
    if (!minTime) return false;
    return strictMin ? slot <= minTime : slot < minTime;
  };

  const computePosition = () => {
    if (!triggerRef.current) return { top: 0, left: 0, width: 200, placement: 'bottom' };
    const rect = triggerRef.current.getBoundingClientRect();
    const popH = 260;
    const popW = Math.max(rect.width, 196);
    const spaceBelow = window.innerHeight - rect.bottom;
    const placement = spaceBelow < popH && rect.top > popH ? 'top' : 'bottom';
    const top = placement === 'bottom' ? rect.bottom + 6 : rect.top - popH - 6;
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - popW - 8);
    return { top, left, width: popW, placement };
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

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      if (!listRef.current) return;
      const target =
        listRef.current.querySelector('[data-selected="true"]') ||
        listRef.current.querySelector('button:not(:disabled)');
      if (target) {
        target.scrollIntoView({ block: 'center' });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          if (open) {
            setOpen(false);
          } else {
            setCoords(computePosition());
            setOpen(true);
          }
        }}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-sm transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:focus:border-[#818CF8] ${
          open ? 'border-indigo-500 ring-2 ring-indigo-500/20 dark:border-[#818CF8]' : ''
        } ${className}`}
      >
        <span
          className={`truncate tabular-nums ${
            value ? 'text-slate-900 dark:text-[#F1F5F9]' : 'text-slate-400 dark:text-[#71717A]'
          }`}
        >
          {value ? format12h(value) : placeholder}
        </span>
        <Clock className="h-4 w-4 shrink-0 text-slate-400 dark:text-[#71717A]" />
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
                width: coords.width,
                transformOrigin: coords.placement === 'bottom' ? 'top center' : 'bottom center',
              }}
              className="fixed z-[100] overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-[#27272A] dark:bg-[#1A1A1F] dark:shadow-2xl dark:shadow-black/70"
            >
              <div ref={listRef} className="max-h-60 space-y-0.5 overflow-y-auto pr-0.5">
                {slots.map((slot) => {
                  const slotDisabled = isSlotDisabled(slot);
                  const isSelected = slot === value;
                  return (
                    <button
                      key={slot}
                      type="button"
                      data-selected={isSelected ? 'true' : undefined}
                      disabled={slotDisabled}
                      onClick={() => {
                        if (slotDisabled) return;
                        onChange?.(slot);
                        setOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs tabular-nums transition ${
                        slotDisabled
                          ? 'cursor-not-allowed text-slate-300 opacity-45 dark:text-[#52525B]'
                          : isSelected
                            ? 'bg-indigo-600 font-semibold text-white dark:bg-[#818CF8] dark:text-[#09090B]'
                            : 'text-slate-700 hover:bg-slate-100 dark:text-[#F1F5F9] dark:hover:bg-[#27272A]'
                      }`}
                    >
                      <span>{format12h(slot)}</span>
                      {isSelected && <Check className="h-3.5 w-3.5" />}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </>
  );
};
