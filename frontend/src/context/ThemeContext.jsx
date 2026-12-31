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
  const typoRafRef = useRef(null);
  const activeViewTransitionRef = useRef(null);
  const activeClipAnimRef = useRef(null);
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
    root.classList.toggle('dark', resolvedTheme === 'dark');
    root.style.colorScheme = resolvedTheme;
    root.style.backgroundColor = '';
    localStorage.setItem('hireflow_theme', themeMode);
  }, [resolvedTheme, themeMode]);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
      if (typoTimerRef.current) clearTimeout(typoTimerRef.current);
      if (typoRafRef.current) cancelAnimationFrame(typoRafRef.current);
    };
  }, []);

  const triggerTypographyPop = () => {
    const root = document.documentElement;
    root.classList.remove('theme-typo-pop');
    if (typoRafRef.current) cancelAnimationFrame(typoRafRef.current);
    typoRafRef.current = requestAnimationFrame(() => {
      root.classList.add('theme-typo-pop');
      if (typoTimerRef.current) clearTimeout(typoTimerRef.current);
      typoTimerRef.current = setTimeout(() => {
        root.classList.remove('theme-typo-pop');
      }, 780);
    });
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

    if (activeClipAnimRef.current) {
      try {
        activeClipAnimRef.current.cancel();
      } catch {
        // Ignore
      }
      activeClipAnimRef.current = null;
    }

    if (activeViewTransitionRef.current) {
      try {
        activeViewTransitionRef.current.skipTransition();
      } catch {
        // Ignore if already finished
      }
      activeViewTransitionRef.current = null;
    }

    root.classList.remove('theme-transitioning', 'theme-typo-pop');
    root.classList.add('theme-vt-capturing');
    root.classList.toggle('theme-contracting', !shouldExpand);

    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;
    const endRadius = Math.ceil(Math.hypot(cx, cy)) + 2;

    const transition = document.startViewTransition(() => {
      root.classList.toggle('dark', nextResolved === 'dark');
      root.style.colorScheme = nextResolved;
      root.style.backgroundColor = '';
      flushSync(() => {
        setThemeModeState(nextMode);
      });
    });

    activeViewTransitionRef.current = transition;

    transition.ready
      .then(() => {
        if (activeViewTransitionRef.current !== transition) return;

        const clipPath = shouldExpand
          ? [`circle(0px at ${cx}px ${cy}px)`, `circle(${endRadius}px at ${cx}px ${cy}px)`]
          : [`circle(${endRadius}px at ${cx}px ${cy}px)`, `circle(0px at ${cx}px ${cy}px)`];

        const anim = root.animate(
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

        activeClipAnimRef.current = anim;
        triggerTypographyPop();
      })
      .catch(() => {});

    transition.finished.finally(() => {
      if (activeViewTransitionRef.current === transition) {
        activeViewTransitionRef.current = null;
        activeClipAnimRef.current = null;
        root.classList.remove('theme-vt-capturing', 'theme-contracting');
      }
    });
  };

  const setThemeDirect = (nextMode) => {
    if (!['light', 'dark', 'system'].includes(nextMode)) return;
    setThemeModeState(nextMode);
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
        setThemeDirect,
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
