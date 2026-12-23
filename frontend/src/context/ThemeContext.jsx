import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

const ThemeContext = createContext(null);

const getSystemTheme = () => {
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
};

export const ThemeProvider = ({ children }) => {
  const [themeMode, setThemeModeState] = useState(() => {
    const saved = localStorage.getItem('hireflow_theme');
    return saved === 'dark' || saved === 'light' || saved === 'system' ? saved : 'light';
  });

  const [systemTheme, setSystemTheme] = useState(getSystemTheme);
  const transitionTimerRef = useRef(null);
  const typoTimerRef = useRef(null);
  const activeViewTransitionRef = useRef(null);
  const isExpandingNextRef = useRef(true);

  const resolvedTheme = themeMode === 'system' ? systemTheme : themeMode;

  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e) => setSystemTheme(e.matches ? 'dark' : 'light');
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('hireflow_theme', themeMode);
  }, [resolvedTheme, themeMode]);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
      if (typoTimerRef.current) clearTimeout(typoTimerRef.current);
    };
  }, []);

  const triggerTypographyPop = () => {
    const root = document.documentElement;
    root.classList.remove('theme-typo-pop');
    // Force style recalculation so rapid consecutive switches cleanly re-trigger
    void root.offsetWidth;
    root.classList.add('theme-typo-pop');

    if (typoTimerRef.current) clearTimeout(typoTimerRef.current);
    typoTimerRef.current = setTimeout(() => {
      root.classList.remove('theme-typo-pop');
    }, 780);
  };

  const triggerFallbackTransition = () => {
    const root = document.documentElement;
    root.classList.add('theme-transitioning');
    if (transitionTimerRef.current) {
      clearTimeout(transitionTimerRef.current);
    }
    transitionTimerRef.current = setTimeout(() => {
      root.classList.remove('theme-transitioning');
    }, 340);
  };

  const applyThemeWithAlternatingReveal = (computeNextMode) => {
    const nextMode = computeNextMode(themeMode);
    if (nextMode === themeMode) return;

    const nextResolved = nextMode === 'system' ? systemTheme : nextMode;
    if (nextResolved === resolvedTheme) {
      setThemeModeState(nextMode);
      return;
    }

    const shouldExpand = isExpandingNextRef.current;
    isExpandingNextRef.current = !shouldExpand;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (
      typeof document === 'undefined' ||
      !document.startViewTransition ||
      prefersReducedMotion
    ) {
      triggerFallbackTransition();
      setThemeModeState(nextMode);
      return;
    }

    const root = document.documentElement;

    // Safely finish any in-flight transition before starting a new one
    if (activeViewTransitionRef.current) {
      try {
        activeViewTransitionRef.current.skipTransition();
      } catch {
        // Ignore if already finished
      }
      activeViewTransitionRef.current = null;
    }

    root.classList.remove('theme-transitioning', 'theme-typo-pop');
    // Disable CSS transitions while View Transition captures the new snapshot
    root.classList.add('theme-vt-capturing');
    if (!shouldExpand) {
      root.classList.add('theme-contracting');
    } else {
      root.classList.remove('theme-contracting');
    }

    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;
    const endRadius = Math.hypot(cx, cy);

    const transition = document.startViewTransition(() => {
      root.classList.toggle('dark', nextResolved === 'dark');
      flushSync(() => {
        setThemeModeState(nextMode);
      });
    });

    activeViewTransitionRef.current = transition;

    transition.ready
      .then(() => {
        const clipPath = shouldExpand
          ? [`circle(0px at ${cx}px ${cy}px)`, `circle(${endRadius}px at ${cx}px ${cy}px)`]
          : [`circle(${endRadius}px at ${cx}px ${cy}px)`, `circle(0px at ${cx}px ${cy}px)`];

        root.animate(
          { clipPath },
          {
            duration: 520,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'forwards',
            pseudoElement: shouldExpand
              ? '::view-transition-new(root)'
              : '::view-transition-old(root)',
          }
        );

        // Trigger staggered typography pop-in synchronized with the reveal
        triggerTypographyPop();
      })
      .catch(() => {});

    transition.finished.finally(() => {
      if (activeViewTransitionRef.current === transition) {
        activeViewTransitionRef.current = null;
      }
      root.classList.remove('theme-vt-capturing', 'theme-contracting');
    });
  };

  const setThemeMode = (nextMode) => {
    if (!['light', 'dark', 'system'].includes(nextMode)) return;
    applyThemeWithAlternatingReveal(() => nextMode);
  };

  const toggleTheme = () => {
    applyThemeWithAlternatingReveal((prev) => {
      const effective = prev === 'system' ? systemTheme : prev;
      return effective === 'light' ? 'dark' : 'light';
    });
  };

  return (
    <ThemeContext.Provider
      value={{
        theme: resolvedTheme,
        themeMode,
        setThemeMode,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
};
