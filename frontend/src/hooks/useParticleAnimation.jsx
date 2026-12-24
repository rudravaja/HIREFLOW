import { useCallback, useEffect, useRef, useState } from 'react';

const SUCCESS_PALETTE = ['#34D399', '#10B981', '#6EE7B7', '#38BDF8', '#818CF8', '#A7F3D0'];

const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutQuart = (t) => 1 - Math.pow(1 - t, 4);
const easeOutExpo = (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t));

const sampleCheckmarkPoints = (cx, cy, scale = 1) => {
  const p1 = { x: cx - 32 * scale, y: cy + 2 * scale };
  const p2 = { x: cx - 7 * scale, y: cy + 27 * scale };
  const p3 = { x: cx + 36 * scale, y: cy - 22 * scale };
  const pts = [];
  for (let i = 0; i < 20; i++) {
    const t = i / 19;
    pts.push({ x: p1.x + (p2.x - p1.x) * t, y: p1.y + (p2.y - p1.y) * t });
  }
  for (let i = 1; i < 30; i++) {
    const t = i / 29;
    pts.push({ x: p2.x + (p3.x - p2.x) * t, y: p2.y + (p3.y - p2.y) * t });
  }
  return pts;
};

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
    setIsAnimating(true);
    setBackdropVisible(true);

    const w = window.innerWidth;
    const h = window.innerHeight;
    const cx = w / 2;
    const cy = h / 2;
    const maxRadius = Math.hypot(cx, cy) * 1.1;
    const scale = w < 640 ? 0.95 : 1.25;

    const count = Math.min(135, Math.max(85, Math.floor((w * h) / 11500)));
    const checkPoints = sampleCheckmarkPoints(cx, cy, scale);

    const particles = Array.from({ length: count }, (_, idx) => {
      const startX = Math.random() * w;
      const startY = Math.random() * h;
      const angleOut = (idx / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      const outDist = maxRadius * (0.5 + Math.random() * 0.65);
      const checkTarget = checkPoints[idx % checkPoints.length];
      return {
        startX,
        startY,
        swirlAngle: (Math.random() - 0.5) * 0.85,
        checkX: checkTarget.x + (Math.random() - 0.5) * 2.5,
        checkY: checkTarget.y + (Math.random() - 0.5) * 2.5,
        outX: cx + Math.cos(angleOut) * outDist,
        outY: cy + Math.sin(angleOut) * outDist,
        size: 3.0 + Math.random() * 3.4,
        color: SUCCESS_PALETTE[idx % SUCCESS_PALETTE.length],
        delay: Math.random() * 0.1,
      };
    });

    const GATHER_MS = 620;
    const CHECK_MORPH_MS = 760;
    const EXPAND_MS = 560;
    const FADE_MS = 380;
    const MIDPOINT_AT = GATHER_MS + CHECK_MORPH_MS;
    const TOTAL_MS = MIDPOINT_AT + EXPAND_MS + FADE_MS;

    let midpointFired = false;
    const startTime = performance.now();

    const renderFrame = (now) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        animLockRef.current = false;
        setIsAnimating(false);
        setBackdropVisible(false);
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

      if (!midpointFired && elapsed >= MIDPOINT_AT) {
        midpointFired = true;
        setBackdropVisible(false);
        onMidpoint?.();
      }

      if (elapsed < GATHER_MS) {
        // Phase 1: Particles emerge & glide smoothly into central energy core
        const p = elapsed / GATHER_MS;
        const coreGlow = easeInOutCubic(p);

        for (const pt of particles) {
          const localP = Math.max(0, Math.min(1, (p - pt.delay) / (1 - pt.delay)));
          const e = easeInOutCubic(localP);
          const dx = cx - pt.startX;
          const dy = cy - pt.startY;
          const perpX = -dy * 0.16 * (1 - e) * pt.swirlAngle;
          const perpY = dx * 0.16 * (1 - e) * pt.swirlAngle;
          const x = pt.startX + dx * e + perpX;
          const y = pt.startY + dy * e + perpY;

          ctx.save();
          ctx.globalAlpha = Math.min(1, localP * 1.5);
          ctx.shadowBlur = 18;
          ctx.shadowColor = pt.color;
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(x, y, pt.size * (0.75 + 0.45 * e), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        const coreRadius = 14 + coreGlow * 48;
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreRadius * 2.4);
        grad.addColorStop(0, 'rgba(110, 231, 183, 0.95)');
        grad.addColorStop(0.45, 'rgba(16, 185, 129, 0.5)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, coreRadius * 2.4, 0, Math.PI * 2);
        ctx.fill();
      } else if (elapsed < MIDPOINT_AT) {
        // Phase 2: Morph gathered energy into glowing checkmark formation
        const cp = Math.min(1, (elapsed - GATHER_MS) / CHECK_MORPH_MS);
        const morphEase = easeOutQuart(Math.min(1, cp * 1.45));

        const auraGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, 95 * scale);
        auraGrad.addColorStop(0, 'rgba(16, 185, 129, 0.35)');
        auraGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = auraGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, 95 * scale, 0, Math.PI * 2);
        ctx.fill();

        for (const pt of particles) {
          const x = cx + (pt.checkX - cx) * morphEase;
          const y = cy + (pt.checkY - cy) * morphEase;
          ctx.save();
          ctx.globalAlpha = 0.98;
          ctx.shadowBlur = 20;
          ctx.shadowColor = '#34D399';
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(x, y, pt.size * 1.05, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Crisp glowing ring around checkmark
        ctx.save();
        ctx.globalAlpha = 0.75 * morphEase;
        ctx.strokeStyle = '#6EE7B7';
        ctx.lineWidth = 3;
        ctx.shadowBlur = 24;
        ctx.shadowColor = '#10B981';
        ctx.beginPath();
        ctx.arc(cx, cy, 56 * scale, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * morphEase);
        ctx.stroke();
        ctx.restore();
      } else if (elapsed < TOTAL_MS) {
        // Phase 3 & 4: Cinematic outward burst & gradual fade-out
        const expElapsed = elapsed - MIDPOINT_AT;
        const expP = Math.min(1, expElapsed / EXPAND_MS);
        const expEase = easeOutExpo(expP);
        const fadeP = elapsed > MIDPOINT_AT + EXPAND_MS ? (elapsed - (MIDPOINT_AT + EXPAND_MS)) / FADE_MS : 0;
        const alpha = Math.max(0, 1 - easeInOutCubic(fadeP));

        if (expP < 1) {
          const waveRadius = 40 + expEase * maxRadius;
          ctx.save();
          ctx.globalAlpha = (1 - expP) * 0.75;
          ctx.strokeStyle = '#34D399';
          ctx.lineWidth = 3 + (1 - expP) * 16;
          ctx.shadowBlur = 26;
          ctx.shadowColor = '#10B981';
          ctx.beginPath();
          ctx.arc(cx, cy, waveRadius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        for (const pt of particles) {
          const x = pt.checkX + (pt.outX - pt.checkX) * expEase;
          const y = pt.checkY + (pt.outY - pt.checkY) * expEase;
          ctx.save();
          ctx.globalAlpha = alpha * (0.98 - fadeP * 0.4);
          ctx.shadowBlur = 16 * alpha;
          ctx.shadowColor = pt.color;
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(x, y, pt.size * (1.2 - fadeP * 0.45), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      } else {
        ctx.clearRect(0, 0, w, h);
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

  const ParticleOverlay = isAnimating ? (
    <>
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-[9998] bg-slate-950/75 backdrop-blur-sm transition-opacity duration-500 ${
          backdropVisible ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[9999] h-full w-full"
      />
    </>
  ) : null;

  return { triggerParticles, isAnimating, ParticleOverlay };
};
