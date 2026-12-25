import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

const ACCENT_PALETTE = ['#34D399', '#10B981', '#6EE7B7', '#60A5FA', '#818CF8'];

const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeOutQuart = (t) => 1 - Math.pow(1 - t, 4);

export const useParticleAnimation = () => {
  const [isAnimating, setIsAnimating] = useState(false);
  const [backdropVisible, setBackdropVisible] = useState(false);
  const canvasRef = useRef(null);
  const animLockRef = useRef(false);
  const rafRef = useRef(null);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      animLockRef.current = false;
    };
  }, []);

  const triggerParticles = useCallback(({ onMidpoint, onComplete }) => {
    if (animLockRef.current) return false;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion || typeof window === 'undefined') {
      onMidpoint?.();
      onComplete?.();
      return true;
    }

    animLockRef.current = true;
    flushSync(() => {
      setIsAnimating(true);
      setBackdropVisible(true);
    });

    const canvas = canvasRef.current;
    const rect = canvas?.getBoundingClientRect();
    const w = rect?.width || window.innerWidth;
    const h = rect?.height || window.innerHeight;
    const cx = w / 2;
    const cy = h / 2;
    const scale = w < 640 ? 0.92 : 1.05;
    const ringRadius = 42 * scale;

    // Subtle, lightweight micro-particles (no heavy shadowBlur for locked 60fps)
    const count = 36;
    const particles = Array.from({ length: count }, (_, idx) => {
      const angle = (idx / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const startDist = Math.min(w, h) * (0.28 + Math.random() * 0.24);
      const endDist = ringRadius + 75 + Math.random() * 95;
      return {
        startX: cx + Math.cos(angle) * startDist,
        startY: cy + Math.sin(angle) * startDist,
        endX: cx + Math.cos(angle) * endDist,
        endY: cy + Math.sin(angle) * endDist,
        size: 1.6 + Math.random() * 1.4,
        color: ACCENT_PALETTE[idx % ACCENT_PALETTE.length],
        delay: (idx % 6) * 0.025,
      };
    });

    // Smooth coordinated timeline (ms)
    const GATHER_MS = 420;
    const DRAW_MS = 460;
    const HOLD_MS = 260;
    const EXIT_MS = 340;
    const MIDPOINT_AT = GATHER_MS + DRAW_MS + HOLD_MS;
    const TOTAL_MS = MIDPOINT_AT + EXIT_MS;

    let midpointFired = false;
    const startTime = performance.now();

    // Visually centered checkmark coordinates around (cx, cy)
    const p1 = { x: cx - 15 * scale, y: cy + 1 * scale };
    const p2 = { x: cx - 4 * scale, y: cy + 12 * scale };
    const p3 = { x: cx + 17 * scale, y: cy - 11 * scale };

    const renderFrame = (now) => {
      const activeCanvas = canvasRef.current;
      if (!activeCanvas) {
        if (!midpointFired) {
          midpointFired = true;
          onMidpoint?.();
        }
        animLockRef.current = false;
        setIsAnimating(false);
        setBackdropVisible(false);
        onComplete?.();
        return;
      }

      const activeRect = activeCanvas.getBoundingClientRect();
      const vw = activeRect.width || w;
      const vh = activeRect.height || h;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      if (activeCanvas.width !== Math.floor(vw * dpr) || activeCanvas.height !== Math.floor(vh * dpr)) {
        activeCanvas.width = Math.floor(vw * dpr);
        activeCanvas.height = Math.floor(vh * dpr);
      }

      const ctx = activeCanvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, vw, vh);

      const elapsed = now - startTime;

      if (!midpointFired && elapsed >= MIDPOINT_AT) {
        midpointFired = true;
        setBackdropVisible(false);
        onMidpoint?.();
      }

      // Compute overall exit fade
      const exitP = elapsed > MIDPOINT_AT ? Math.min(1, (elapsed - MIDPOINT_AT) / EXIT_MS) : 0;
      const exitAlpha = 1 - easeInOutCubic(exitP);
      const exitScale = 1 + easeOutCubic(exitP) * 0.08;

      if (elapsed < GATHER_MS) {
        // Stage 1: Micro-particles glide smoothly inward toward center ring
        const p = elapsed / GATHER_MS;
        for (const pt of particles) {
          const localP = Math.max(0, Math.min(1, (p - pt.delay) / (1 - pt.delay)));
          const e = easeInOutCubic(localP);
          const targetX = cx + (pt.startX - cx) * (1 - e * 0.78);
          const targetY = cy + (pt.startY - cy) * (1 - e * 0.78);

          ctx.globalAlpha = Math.sin(localP * Math.PI) * 0.85;
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(targetX, targetY, pt.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      if (elapsed >= GATHER_MS * 0.45 && elapsed < TOTAL_MS) {
        // Stage 2 & 3: Clean circular ring + crisp drawn checkmark (no bubbles)
        const drawRaw = Math.max(0, Math.min(1, (elapsed - GATHER_MS * 0.45) / (GATHER_MS * 0.55 + DRAW_MS)));
        const ringP = easeOutQuart(Math.min(1, drawRaw * 1.25));
        const checkP = easeOutCubic(Math.max(0, Math.min(1, (drawRaw - 0.25) / 0.75)));

        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(exitScale, exitScale);
        ctx.translate(-cx, -cy);
        ctx.globalAlpha = exitAlpha;

        // Subtle translucent disc behind checkmark
        ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
        ctx.beginPath();
        ctx.arc(cx, cy, ringRadius * ringP, 0, Math.PI * 2);
        ctx.fill();

        // Clean circular stroke
        ctx.strokeStyle = '#34D399';
        ctx.lineWidth = 3 * scale;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx, cy, ringRadius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ringP);
        ctx.stroke();

        // Crisp drawn checkmark stroke (2-segment path)
        if (checkP > 0) {
          ctx.strokeStyle = '#10B981';
          ctx.lineWidth = 3.8 * scale;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);

          if (checkP <= 0.42) {
            const seg1 = checkP / 0.42;
            ctx.lineTo(p1.x + (p2.x - p1.x) * seg1, p1.y + (p2.y - p1.y) * seg1);
          } else {
            const seg2 = (checkP - 0.42) / 0.58;
            ctx.lineTo(p2.x, p2.y);
            ctx.lineTo(p2.x + (p3.x - p2.x) * seg2, p2.y + (p3.y - p2.y) * seg2);
          }
          ctx.stroke();
        }
        ctx.restore();
      }

      if (elapsed >= GATHER_MS + DRAW_MS * 0.4 && elapsed < TOTAL_MS) {
        // Gentle outward micro-particle dissipation
        const outSpan = TOTAL_MS - (GATHER_MS + DRAW_MS * 0.4);
        const outP = Math.min(1, (elapsed - (GATHER_MS + DRAW_MS * 0.4)) / outSpan);
        const outEase = easeOutQuart(outP);

        for (const pt of particles) {
          const originX = cx + (pt.startX - cx) * 0.22;
          const originY = cy + (pt.startY - cy) * 0.22;
          const x = originX + (pt.endX - originX) * outEase;
          const y = originY + (pt.endY - originY) * outEase;

          ctx.globalAlpha = (1 - outP) * 0.75 * exitAlpha;
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(x, y, pt.size * (1 - outP * 0.3), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      if (elapsed >= TOTAL_MS) {
        ctx.clearRect(0, 0, vw, vh);
        animLockRef.current = false;
        setIsAnimating(false);
        setBackdropVisible(false);
        onComplete?.();
        return;
      }

      rafRef.current = requestAnimationFrame(renderFrame);
    };

    rafRef.current = requestAnimationFrame(renderFrame);
    return true;
  }, []);

  const ParticleOverlay = (
    <>
      {isAnimating && (
        <div
          aria-hidden="true"
          className={`pointer-events-none fixed inset-0 z-[9998] bg-slate-950/60 backdrop-blur-[3px] transition-opacity duration-300 ${
            backdropVisible ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={
          isAnimating
            ? 'pointer-events-none fixed inset-0 z-[9999] h-full w-full'
            : 'hidden'
        }
      />
    </>
  );

  return { triggerParticles, isAnimating, ParticleOverlay };
};
