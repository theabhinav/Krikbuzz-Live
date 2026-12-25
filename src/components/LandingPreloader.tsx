import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

interface LandingPreloaderProps {
  onExitStart: () => void;
  onComplete: () => void;
}

export const LandingPreloader: React.FC<LandingPreloaderProps> = ({
  onExitStart,
  onComplete,
}) => {
  const prefersReduced = useReducedMotion();
  const [progress, setProgress] = useState(prefersReduced ? 100 : 0);
  const [splitting, setSplitting] = useState(false);

  const onExitStartRef = useRef(onExitStart);
  const onCompleteRef = useRef(onComplete);
  onExitStartRef.current = onExitStart;
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (prefersReduced) {
      const t1 = window.setTimeout(() => {
        setSplitting(true);
        onExitStartRef.current();
      }, 100);
      const t2 = window.setTimeout(() => {
        onCompleteRef.current();
      }, 240);
      return () => {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
      };
    }

    // Smooth monotonic 0 -> 100% progress (~1.62s)
    const start = performance.now();
    const fillMs = 1620;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = Math.max(0, now - start);
      const t = Math.min(1, elapsed / fillMs);
      const eased = 1 - Math.pow(1 - t, 2.35);
      setProgress(Math.min(100, Math.max(0, Math.round(eased * 100))));
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);

    // Split upward & fade out right after fill (~1.76s), complete well under 2.5s (~2.28s total)
    const splitTimer = window.setTimeout(() => {
      setProgress(100);
      setSplitting(true);
      onExitStartRef.current();
    }, 1760);

    const doneTimer = window.setTimeout(() => {
      onCompleteRef.current();
    }, 2280);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(splitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [prefersReduced]);

  return (
    <motion.div
      aria-label="Loading Krikbuzz"
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[100] pointer-events-none select-none overflow-hidden"
      initial={{ opacity: 1 }}
      animate={{ opacity: splitting ? 0 : 1 }}
      transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1], delay: splitting ? 0.08 : 0 }}
    >
      {/* Top Curtain — splits upward cleanly */}
      <motion.div
        className="absolute inset-x-0 top-0 h-[52%] bg-[#0A0F1F]"
        initial={{ y: '0%' }}
        animate={{ y: splitting ? '-100%' : '0%' }}
        transition={{ duration: 0.46, ease: [0.76, 0, 0.24, 1] }}
      >
        {/* Crossed Stadium Floodlight Spotlight Beams */}
        <div
          className="absolute inset-0 overflow-hidden"
          aria-hidden="true"
        >
          <div
            className="absolute -top-24 left-[12%] h-[180%] w-[34%] rotate-[22deg] opacity-30"
            style={{
              background:
                'linear-gradient(180deg, rgba(34,229,122,0.22) 0%, rgba(34,229,122,0.04) 65%, transparent 100%)',
              filter: 'blur(26px)',
            }}
          />
          <div
            className="absolute -top-24 right-[12%] h-[180%] w-[34%] -rotate-[22deg] opacity-25"
            style={{
              background:
                'linear-gradient(180deg, rgba(129,140,248,0.24) 0%, rgba(56,189,248,0.05) 65%, transparent 100%)',
              filter: 'blur(28px)',
            }}
          />
        </div>
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(560px 260px at 50% 100%, rgba(34, 229, 122, 0.18), transparent 72%)',
          }}
        />
        <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#22E57A]/55 to-transparent" />
      </motion.div>

      {/* Bottom Curtain — subtle upward glide + fade */}
      <motion.div
        className="absolute inset-x-0 bottom-0 h-[50%] bg-[#0A0F1F]"
        initial={{ y: '0%', opacity: 1 }}
        animate={{ y: splitting ? '-28%' : '0%', opacity: splitting ? 0 : 1 }}
        transition={{ duration: 0.48, ease: [0.76, 0, 0.24, 1] }}
      >
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(520px 240px at 50% 0%, rgba(34, 229, 122, 0.10), transparent 72%)',
          }}
        />
      </motion.div>

      {/* Center Preloader Stage */}
      <motion.div
        className="absolute inset-0 flex flex-col items-center justify-center px-6"
        initial={{ y: 0, opacity: 1, scale: 1 }}
        animate={
          splitting
            ? { y: -44, opacity: 0, scale: 0.96 }
            : { y: 0, opacity: 1, scale: 1 }
        }
        transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
      >
        {/* Cricket Ball Stage: drops in, bounces once with shockwave ripple, spins with glowing neon seam */}
        <div className="relative h-32 w-40 flex items-end justify-center mb-5">
          {/* Minimal 3-stump glow silhouette in background */}
          <svg
            viewBox="0 0 64 56"
            className="absolute bottom-3 h-14 w-16 opacity-25 pointer-events-none"
            fill="none"
            aria-hidden="true"
          >
            <line x1="20" y1="10" x2="20" y2="54" stroke="#22E57A" strokeWidth="3" strokeLinecap="round" />
            <line x1="32" y1="10" x2="32" y2="54" stroke="#22E57A" strokeWidth="3" strokeLinecap="round" />
            <line x1="44" y1="10" x2="44" y2="54" stroke="#22E57A" strokeWidth="3" strokeLinecap="round" />
            <line x1="18" y1="9" x2="31" y2="9" stroke="#FF8A3D" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="33" y1="9" x2="46" y2="9" stroke="#FF8A3D" strokeWidth="2.5" strokeLinecap="round" />
          </svg>

          {/* Expanding shockwave ring on pitch bounce */}
          {!prefersReduced && (
            <motion.div
              className="absolute bottom-2 h-4 w-16 rounded-full border border-[#22E57A]/70"
              initial={{ scale: 0.3, opacity: 0 }}
              animate={{
                scale: [0.3, 0.3, 2.2],
                opacity: [0, 0.85, 0],
              }}
              transition={{
                duration: 1.15,
                times: [0, 0.38, 1],
                ease: 'easeOut',
              }}
            />
          )}

          {/* Pitch impact glow shadow */}
          <motion.div
            className="absolute bottom-2.5 h-2.5 w-16 rounded-full bg-[#22E57A]/45 blur-md"
            initial={{ scaleX: 0.3, opacity: 0 }}
            animate={
              prefersReduced
                ? { scaleX: 1, opacity: 0.45 }
                : {
                    scaleX: [0.25, 1.25, 0.68, 0.96],
                    opacity: [0, 0.85, 0.34, 0.58],
                  }
            }
            transition={{
              duration: 1.0,
              times: [0, 0.44, 0.72, 1],
              ease: 'easeOut',
            }}
          />

          {/* Bouncing + Spinning Leather Cricket Ball */}
          <motion.div
            className="relative bottom-3"
            initial={prefersReduced ? { y: 0, opacity: 1 } : { y: -124, opacity: 0 }}
            animate={
              prefersReduced
                ? { y: 0, opacity: 1 }
                : {
                    y: [-124, 0, -38, 0],
                    opacity: [0, 1, 1, 1],
                    scaleY: [1.09, 0.84, 1.05, 1],
                    scaleX: [0.93, 1.14, 0.96, 1],
                  }
            }
            transition={{
              duration: 1.0,
              times: [0, 0.44, 0.72, 1],
              ease: [0.22, 1, 0.36, 1],
            }}
          >
            <div className="lp-ball-spin lp-seam-glow">
              <svg
                viewBox="0 0 80 80"
                className="h-[72px] w-[72px]"
                fill="none"
                aria-hidden="true"
              >
                <defs>
                  <radialGradient id="lpBallGrad" cx="35%" cy="28%" r="72%">
                    <stop offset="0%" stopColor="#263761" />
                    <stop offset="62%" stopColor="#101A36" />
                    <stop offset="100%" stopColor="#060A16" />
                  </radialGradient>
                </defs>
                <circle
                  cx="40"
                  cy="40"
                  r="33"
                  fill="url(#lpBallGrad)"
                  stroke="#22E57A"
                  strokeWidth="2.4"
                  strokeOpacity="0.72"
                />
                <ellipse
                  cx="29"
                  cy="24"
                  rx="11"
                  ry="5.8"
                  transform="rotate(-32 29 24)"
                  fill="#FFFFFF"
                  fillOpacity="0.18"
                />
                <path
                  d="M16 18 C 31 30, 49 50, 64 62"
                  stroke="#22E57A"
                  strokeWidth="3.4"
                  strokeLinecap="round"
                  strokeDasharray="4.5 4.2"
                />
                <path
                  d="M22 12 C 37 24, 53 44, 68 56"
                  stroke="#22E57A"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeOpacity="0.82"
                  strokeDasharray="3.5 4.2"
                />
              </svg>
            </div>
          </motion.div>
        </div>

        {/* Live Pill */}
        <motion.div
          className="inline-flex items-center gap-1.5 rounded-full border border-[#FF8A3D]/35 bg-[#FF8A3D]/12 px-3 py-0.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#FF8A3D] mb-3"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.08 }}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[#FF8A3D] animate-pulse" />
          Live Match Centre
        </motion.div>

        {/* Centered Sora Wordmark */}
        <motion.div
          className="lp-display text-4xl sm:text-5xl font-extrabold tracking-[-0.03em] text-white lp-glow-text mb-6"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
        >
          Krik<span className="text-[#22E57A]">buzz</span>
        </motion.div>

        {/* Thin Glowing 0 → 100% Progress Bar */}
        <div className="w-full max-w-[270px]">
          <div className="h-[3.5px] w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#22E57A] via-[#7FF8B4] to-[#22E57A] shadow-[0_0_16px_rgba(34,229,122,0.85)] transition-[width] duration-75"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="mt-3 flex items-center justify-between text-[12px] tracking-wide">
            <span className="text-[#9AA7C7] font-medium">Setting up the pitch...</span>
            <span className="font-mono text-[#22E57A] font-semibold tabular-nums">
              {progress}%
            </span>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};
