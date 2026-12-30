import { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, Check } from 'lucide-react';

export const Select = ({
  value = '',
  onChange,
  options = [],
  placeholder = 'Select an option',
  disabled = false,
  className = '',
  buttonClassName = '',
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(-1);
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);
  const listRef = useRef(null);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 200, placement: 'bottom' });

  const normalizedOptions = useMemo(
    () =>
      options.map((opt) =>
        typeof opt === 'string' || typeof opt === 'number'
          ? { value: String(opt), label: String(opt) }
          : { ...opt, value: String(opt.value ?? '') }
      ),
    [options]
  );

  const selectedOption = useMemo(
    () => normalizedOptions.find((opt) => opt.value === String(value ?? '')),
    [normalizedOptions, value]
  );

  const computePosition = () => {
    if (!triggerRef.current) return { top: 0, left: 0, width: 200, placement: 'bottom' };
    const rect = triggerRef.current.getBoundingClientRect();
    const popH = Math.min(260, Math.max(88, normalizedOptions.length * 38 + 16));
    const popW = Math.max(rect.width, 180);
    const spaceBelow = window.innerHeight - rect.bottom;
    const placement = spaceBelow < popH && rect.top > popH ? 'top' : 'bottom';
    const top = placement === 'bottom' ? rect.bottom + 6 : Math.max(8, rect.top - popH - 6);
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - popW - 8);
    return { top, left, width: popW, placement };
  };

  const openMenu = () => {
    setCoords(computePosition());
    const selIdx = normalizedOptions.findIndex((o) => o.value === String(value ?? ''));
    setHighlightedIdx(selIdx >= 0 ? selIdx : 0);
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;

    const handleReposition = () => setCoords(computePosition());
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
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open, normalizedOptions.length]);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      if (!listRef.current) return;
      const target = listRef.current.querySelector('[data-selected="true"]');
      if (target) {
        target.scrollIntoView({ block: 'nearest' });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const handleKeyDown = (e) => {
    if (disabled) return;
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault();
        openMenu();
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIdx((i) => Math.min(normalizedOptions.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && highlightedIdx >= 0 && normalizedOptions[highlightedIdx]) {
      e.preventDefault();
      const opt = normalizedOptions[highlightedIdx];
      if (!opt.disabled) {
        onChange?.(opt.value);
        setOpen(false);
      }
    }
  };

  return (
    <div className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          if (open) setOpen(false);
          else openMenu();
        }}
        onKeyDown={handleKeyDown}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white text-left transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#27272A] dark:bg-[#18181B] dark:text-[#F1F5F9] dark:focus:border-[#818CF8] ${
          compact ? 'px-2.5 py-2 text-xs' : 'px-3 py-2 text-sm'
        } ${open ? 'border-indigo-500 ring-2 ring-indigo-500/20 dark:border-[#818CF8]' : ''} ${buttonClassName}`}
      >
        <span
          className={`truncate ${
            selectedOption && selectedOption.value !== ''
              ? 'text-slate-900 dark:text-[#F1F5F9]'
              : selectedOption
                ? 'text-slate-700 dark:text-[#A1A1AA]'
                : 'text-slate-400 dark:text-[#71717A]'
          }`}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 dark:text-[#71717A] ${
            open ? 'rotate-180 text-indigo-500 dark:text-[#818CF8]' : ''
          }`}
        />
      </button>

      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              ref={popoverRef}
              role="listbox"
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
              className="fixed z-[110] overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-[#27272A] dark:bg-[#1A1A1F] dark:shadow-2xl dark:shadow-black/70"
            >
              <div ref={listRef} className="max-h-60 space-y-0.5 overflow-y-auto overscroll-contain pr-0.5">
                {normalizedOptions.length === 0 ? (
                  <div className="px-3 py-2 text-xs text-slate-400 dark:text-[#71717A]">
                    No options available
                  </div>
                ) : (
                  normalizedOptions.map((opt, idx) => {
                    const isSelected = opt.value === String(value ?? '');
                    const isHighlighted = idx === highlightedIdx;
                    return (
                      <button
                        key={`${opt.value}-${idx}`}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        data-selected={isSelected ? 'true' : undefined}
                        disabled={opt.disabled}
                        onMouseEnter={() => setHighlightedIdx(idx)}
                        onClick={() => {
                          if (opt.disabled) return;
                          onChange?.(opt.value);
                          setOpen(false);
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition ${
                          opt.disabled
                            ? 'cursor-not-allowed text-slate-300 opacity-50 dark:text-[#52525B]'
                            : isSelected
                              ? 'bg-indigo-50 font-medium text-indigo-700 dark:bg-[#818CF8]/15 dark:text-[#818CF8]'
                              : isHighlighted
                                ? 'bg-slate-100 text-slate-900 dark:bg-[#27272A] dark:text-[#F1F5F9]'
                                : 'text-slate-700 hover:bg-slate-100 dark:text-[#E4E4E7] dark:hover:bg-[#27272A]'
                        }`}
                      >
                        <span className="truncate">{opt.label}</span>
                        {isSelected && <Check className="h-4 w-4 shrink-0" />}
                      </button>
                    );
                  })
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
};
