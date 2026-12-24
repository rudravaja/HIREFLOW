import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { flushSync } from 'react-dom';
import { useTheme } from './ThemeContext';

const InternPortalThemeContext = createContext(null);

const DARK_PALETTE = ['#1E3A8A', '#3B82F6', '#60A5FA', '#8B5CF6', '#A855F7', '#C084FC'];
const LIGHT_PALETTE = ['#FFFFFF', '#E2E8F0', '#BAE6FD', '#93C5FD', '#FEF3C7', '#FDE68A'];

const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutExpo = (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t));

export const InternPortalThemeProvider = ({ children }) => {
  const { theme, setThemeDirect } = useTheme();
  const [isAnimating, setIsAnimating] = useState(false);
  const canvasRef = useRef(null);
  const animLockRef = useRef(false);
  const rafRef = useRef(null);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      animLockRef.current = false;
    };
  }, []);

  const toggleInternTheme = useCallback(() => {
    if (animLockRef.current) return;

    const targetTheme = theme === 'dark' ? 'light' : 'dark';
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion || typeof window === 'undefined') {
      setThemeDirect(targetTheme);
      return;
    }

    animLockRef.current = true;
    setIsAnimating(true);

    const w = window.innerWidth;
    const h = window.innerHeight;
    const cx = w / 2;
    const cy = h / 2;
    const maxRadius = Math.hypot(cx, cy) * 1.08;
    const palette = targetTheme === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;

    // Generate particles distributed across the background
    const count = Math.min(110, Math.max(70, Math.floor((w * h) / 14000)));
    const particles = Array.from({ length: count }, (_, idx) => {
      const startX = Math.random() * w;
      const startY = Math.random() * h;
      const angleOut = (idx / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const outDist = maxRadius * (0.45 + Math.random() * 0.7);
      return {
        startX,
        startY,
        swirlAngle: (Math.random() - 0.5) * 0.9,
        outX: cx + Math.cos(angleOut) * outDist,
        outY: cy + Math.sin(angleOut) * outDist,
        size: 2.2 + Math.random() * 3.4,
        color: palette[idx % palette.length],
        delay: Math.random() * 0.08,
      };
    });

    const GATHER_MS = 430;
    const EXPAND_MS = 470;
    const FADE_MS = 320;
    const TOTAL_MS = GATHER_MS + EXPAND_MS + FADE_MS;

    let themeSwitched = false;
    const startTime = performance.now();

    const renderFrame = (now) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        animLockRef.current = false;
        setIsAnimating(false);
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }

      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const elapsed = now - startTime;

      // Trigger theme switch right when particles gather at center
      if (!themeSwitched && elapsed >= GATHER_MS) {
        themeSwitched = true;
        flushSync(() => {
          setThemeDirect(targetTheme);
        });
      }

      if (elapsed < GATHER_MS) {
        // Phase 1: Particles emerge & converge toward center energy formation
        const p = elapsed / GATHER_MS;
        const coreGlow = easeInOutCubic(p);

        for (const pt of particles) {
          const localP = Math.max(0, Math.min(1, (p - pt.delay) / (1 - pt.delay)));
          const e = easeInOutCubic(localP);
          const dx = cx - pt.startX;
          const dy = cy - pt.startY;
          const perpX = -dy * 0.14 * (1 - e) * pt.swirlAngle;
          const perpY = dx * 0.14 * (1 - e) * pt.swirlAngle;
          const x = pt.startX + dx * e + perpX;
          const y = pt.startY + dy * e + perpY;

          ctx.save();
          ctx.globalAlpha = Math.min(1, localP * 1.4);
          ctx.shadowBlur = 12;
          ctx.shadowColor = pt.color;
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(x, y, pt.size * (0.7 + 0.5 * e), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Central glowing energy core
        const coreRadius = 10 + coreGlow * 38;
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreRadius * 2.2);
        grad.addColorStop(0, targetTheme === 'dark' ? 'rgba(139, 92, 246, 0.9)' : 'rgba(255, 255, 255, 0.95)');
        grad.addColorStop(0.5, targetTheme === 'dark' ? 'rgba(59, 130, 246, 0.45)' : 'rgba(147, 197, 253, 0.5)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, coreRadius * 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (elapsed < TOTAL_MS) {
        // Phase 2 & 3: Energy wave & particles expand outward, then gradually fade
        const expElapsed = elapsed - GATHER_MS;
        const expP = Math.min(1, expElapsed / EXPAND_MS);
        const expEase = easeOutExpo(expP);
        const fadeP = elapsed > GATHER_MS + EXPAND_MS ? (elapsed - (GATHER_MS + EXPAND_MS)) / FADE_MS : 0;
        const alpha = Math.max(0, 1 - easeInOutCubic(fadeP));

        // Expanding glowing ring wave
        const waveRadius = 24 + expEase * maxRadius;
        if (expP < 1) {
          ctx.save();
          ctx.globalAlpha = (1 - expP) * 0.7;
          ctx.strokeStyle = targetTheme === 'dark' ? '#8B5CF6' : '#93C5FD';
          ctx.lineWidth = 3 + (1 - expP) * 14;
          ctx.shadowBlur = 24;
          ctx.shadowColor = targetTheme === 'dark' ? '#60A5FA' : '#BAE6FD';
          ctx.beginPath();
          ctx.arc(cx, cy, waveRadius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Outward particle burst
        for (const pt of particles) {
          const x = cx + (pt.outX - cx) * expEase;
          const y = cy + (pt.outY - cy) * expEase;
          ctx.save();
          ctx.globalAlpha = alpha * (0.95 - fadeP * 0.5);
          ctx.shadowBlur = 14 * alpha;
          ctx.shadowColor = pt.color;
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(x, y, pt.size * (1.2 - fadeP * 0.4), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      } else {
        ctx.clearRect(0, 0, w, h);
        animLockRef.current = false;
        setIsAnimating(false);
        return;
      }

      rafRef.current = requestAnimationFrame(renderFrame);
    };

    rafRef.current = requestAnimationFrame(renderFrame);
  }, [theme, setThemeDirect]);

  return (
    <InternPortalThemeContext.Provider value={{ theme, toggleInternTheme, isAnimating }}>
      {children}
      {isAnimating && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[9999] h-full w-full"
        />
      )}
    </InternPortalThemeContext.Provider>
  );
};

export const useInternPortalTheme = () => {
  const ctx = useContext(InternPortalThemeContext);
  if (!ctx) throw new Error('useInternPortalTheme must be used within InternPortalThemeProvider');
  return ctx;
};
