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

    // Progress bar fills smoothly 0 -> 100% in ~1.62s (strictly clamped >= 0 && <= 100)
    const start = performance.now();
    const fillMs = 1620;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = Math.max(0, now - start);
      const t = Math.min(1, elapsed / fillMs);
      const eased = 1 - Math.pow(1 - t, 2.3);
      setProgress(Math.min(100, Math.max(0, Math.round(eased * 100))));
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);

    // Split upward & fade out right after fill (~1.76s), complete well under 2.5s (~2.26s total)
    const splitTimer = window.setTimeout(() => {
      setProgress(100);
      setSplitting(true);
      onExitStartRef.current();
    }, 1760);

    const doneTimer = window.setTimeout(() => {
      onCompleteRef.current();
    }, 2260);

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
        transition={{ duration: 0.45, ease: [0.76, 0, 0.24, 1] }}
      >
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(520px 260px at 50% 100%, rgba(34, 229, 122, 0.16), transparent 72%)',
          }}
        />
        <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#22E57A]/40 to-transparent" />
      </motion.div>

      {/* Bottom Curtain — glides upward with subtle fade */}
      <motion.div
        className="absolute inset-x-0 bottom-0 h-[50%] bg-[#0A0F1F]"
        initial={{ y: '0%', opacity: 1 }}
        animate={{ y: splitting ? '-28%' : '0%', opacity: splitting ? 0 : 1 }}
        transition={{ duration: 0.46, ease: [0.76, 0, 0.24, 1] }}
      >
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(480px 240px at 50% 0%, rgba(34, 229, 122, 0.08), transparent 72%)',
          }}
        />
      </motion.div>

      {/* Center Preloader Content */}
      <motion.div
        className="absolute inset-0 flex flex-col items-center justify-center px-6"
        initial={{ y: 0, opacity: 1, scale: 1 }}
        animate={
          splitting
            ? { y: -42, opacity: 0, scale: 0.96 }
            : { y: 0, opacity: 1, scale: 1 }
        }
        transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
      >
        {/* Cricket Ball: drops in, bounces once, spins with glowing neon seam */}
        <div className="relative h-28 w-28 flex items-end justify-center mb-5">
          {/* Pitch impact glow shadow */}
          <motion.div
            className="absolute bottom-2 h-2.5 w-16 rounded-full bg-[#22E57A]/40 blur-md"
            initial={{ scaleX: 0.3, opacity: 0 }}
            animate={
              prefersReduced
                ? { scaleX: 1, opacity: 0.45 }
                : {
                    scaleX: [0.25, 1.15, 0.65, 0.95],
                    opacity: [0, 0.75, 0.32, 0.55],
                  }
            }
            transition={{
              duration: 1.0,
              times: [0, 0.44, 0.72, 1],
              ease: 'easeOut',
            }}
          />

          <motion.div
            className="relative bottom-3"
            initial={prefersReduced ? { y: 0, opacity: 1 } : { y: -120, opacity: 0 }}
            animate={
              prefersReduced
                ? { y: 0, opacity: 1 }
                : {
                    y: [-120, 0, -34, 0],
                    opacity: [0, 1, 1, 1],
                    scaleY: [1.08, 0.86, 1.04, 1],
                    scaleX: [0.94, 1.12, 0.97, 1],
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
                className="h-16 w-16"
                fill="none"
                aria-hidden="true"
              >
                <defs>
                  <radialGradient id="lpBallGrad" cx="35%" cy="30%" r="70%">
                    <stop offset="0%" stopColor="#1E2B4E" />
                    <stop offset="65%" stopColor="#0F172F" />
                    <stop offset="100%" stopColor="#070B17" />
                  </radialGradient>
                </defs>
                <circle
                  cx="40"
                  cy="40"
                  r="33"
                  fill="url(#lpBallGrad)"
                  stroke="#22E57A"
                  strokeWidth="2.2"
                  strokeOpacity="0.65"
                />
                <ellipse
                  cx="29"
                  cy="25"
                  rx="11"
                  ry="6"
                  transform="rotate(-32 29 25)"
                  fill="#FFFFFF"
                  fillOpacity="0.14"
                />
                <path
                  d="M17 18 C 32 30, 48 50, 63 62"
                  stroke="#22E57A"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeDasharray="4.5 4.2"
                />
                <path
                  d="M22 13 C 37 25, 53 45, 68 57"
                  stroke="#22E57A"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeOpacity="0.8"
                  strokeDasharray="3.5 4.2"
                />
              </svg>
            </div>
          </motion.div>
        </div>

        {/* Centered Sora Wordmark */}
        <motion.div
          className="lp-display text-4xl sm:text-5xl font-extrabold tracking-[-0.03em] text-white lp-glow-text mb-6"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
        >
          Krik<span className="text-[#22E57A]">buzz</span>
        </motion.div>

        {/* Thin 0 → 100% Progress Bar */}
        <div className="w-full max-w-[260px]">
          <div className="h-[3px] w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#22E57A] via-[#6CF5A8] to-[#22E57A] shadow-[0_0_14px_rgba(34,229,122,0.8)] transition-[width] duration-75"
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
