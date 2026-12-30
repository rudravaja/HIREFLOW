import { useCallback, useEffect, useState } from 'react';

const canScrollVertically = (target, container, deltaY) => {
  let el = target;
  while (el && el !== container) {
    if (el instanceof HTMLElement && el.scrollHeight > el.clientHeight + 1) {
      const { overflowY } = window.getComputedStyle(el);
      if (overflowY === 'auto' || overflowY === 'scroll') {
        const atTop = el.scrollTop <= 0;
        const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 1;
        if ((deltaY < 0 && !atTop) || (deltaY > 0 && !atBottom)) {
          return true;
        }
      }
    }
    el = el.parentElement;
  }
  return false;
};

const normalizeDelta = (e, element) => {
  if (e.deltaMode === 1) return e.deltaY * 32; // DOM_DELTA_LINE
  if (e.deltaMode === 2) return e.deltaY * element.clientWidth; // DOM_DELTA_PAGE
  return e.deltaY;
};

export const useHorizontalWheelScroll = () => {
  const [element, setElement] = useState(null);
  const ref = useCallback((node) => {
    setElement(node);
  }, []);

  useEffect(() => {
    if (!element) return undefined;

    let rafId = null;
    let targetLeft = element.scrollLeft;
    let currentLeft = element.scrollLeft;
    let lastTime = 0;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const stopAnimation = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const step = (now) => {
      const maxLeft = Math.max(0, element.scrollWidth - element.clientWidth);
      targetLeft = Math.max(0, Math.min(maxLeft, targetLeft));

      const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 1 / 60;
      lastTime = now;

      // Frame-rate-independent exponential smoothing for silky 60/120Hz motion
      const factor = 1 - Math.exp(-dt * 12);
      currentLeft += (targetLeft - currentLeft) * factor;

      if (Math.abs(targetLeft - currentLeft) < 0.5) {
        element.scrollLeft = targetLeft;
        currentLeft = targetLeft;
        stopAnimation();
        return;
      }

      element.scrollLeft = currentLeft;
      rafId = requestAnimationFrame(step);
    };

    const handleWheel = (e) => {
      const maxLeft = element.scrollWidth - element.clientWidth;
      if (maxLeft <= 1) return;
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) {
        stopAnimation();
        return;
      }
      if (canScrollVertically(e.target, element, e.deltaY)) return;

      const delta = normalizeDelta(e, element) * 1.15;
      const baseLeft = rafId !== null ? targetLeft : element.scrollLeft;
      const atLeft = baseLeft <= 0.5;
      const atRight = baseLeft >= maxLeft - 0.5;

      if ((delta < 0 && atLeft) || (delta > 0 && atRight)) {
        return;
      }

      e.preventDefault();

      if (prefersReducedMotion) {
        element.scrollLeft = Math.max(0, Math.min(maxLeft, element.scrollLeft + delta));
        return;
      }

      if (rafId === null) {
        currentLeft = element.scrollLeft;
        targetLeft = element.scrollLeft;
        lastTime = 0;
      }

      targetLeft = Math.max(0, Math.min(maxLeft, targetLeft + delta));
      if (rafId === null) {
        rafId = requestAnimationFrame(step);
      }
    };

    const handlePointerDown = () => stopAnimation();

    element.addEventListener('wheel', handleWheel, { passive: false });
    element.addEventListener('pointerdown', handlePointerDown, { passive: true });
    return () => {
      stopAnimation();
      element.removeEventListener('wheel', handleWheel);
      element.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [element]);

  return ref;
};
