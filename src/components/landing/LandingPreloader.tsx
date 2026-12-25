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
  const [exiting, setExiting] = useState(false);

  const onExitStartRef = useRef(onExitStart);
  const onCompleteRef = useRef(onComplete);
  onExitStartRef.current = onExitStart;
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (prefersReduced) {
      const t1 = window.setTimeout(() => {
        setExiting(true);
        onExitStartRef.current();
      }, 90);
      const t2 = window.setTimeout(() => onCompleteRef.current(), 240);
      return () => {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
      };
    }

    const start = performance.now();
    const fillMs = 2400;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = Math.max(0, now - start);
      const t = Math.min(1, elapsed / fillMs);
      const eased = 1 - Math.pow(1 - t, 2.2);
      setProgress(Math.min(100, Math.max(0, Math.round(eased * 100))));
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);

    const exitTimer = window.setTimeout(() => {
      setProgress(100);
      setExiting(true);
      onExitStartRef.current();
    }, 2650);

    const doneTimer = window.setTimeout(() => {
      onCompleteRef.current();
    }, 3150);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [prefersReduced]);

  return (
    <motion.div
      aria-label="Loading Krikbuzz"
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden pointer-events-none select-none"
      style={{
        background: 'linear-gradient(180deg, #FFFFFF 0%, #F7F8FD 55%, #EEF1FA 100%)',
      }}
      initial={{ opacity: 1 }}
      animate={{ opacity: exiting ? 0 : 1 }}
      transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
    >
      {/* Subtle White-Mode SaaS Radial Aura & Hairline Grid */}
      <div
        className="pointer-events-none absolute inset-0"
        aria-hidden="true"
        style={{
          backgroundImage:
            'radial-gradient(620px 360px at 50% 42%, rgba(79, 70, 229, 0.09), transparent 72%), radial-gradient(460px 280px at 50% 62%, rgba(56, 189, 248, 0.07), transparent 76%)',
        }}
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-60"
        aria-hidden="true"
        style={{
          backgroundImage:
            'linear-gradient(rgba(79,70,229,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(79,70,229,0.05) 1px, transparent 1px)',
          backgroundSize: '44px 44px',
          maskImage: 'radial-gradient(circle at 50% 50%, black 0%, transparent 62%)',
          WebkitMaskImage: 'radial-gradient(circle at 50% 50%, black 0%, transparent 62%)',
        }}
      />

      {/* Centered Pure Light-Mode Brand Stack */}
      <motion.div
        className="relative flex flex-col items-center px-6"
        initial={{ opacity: 0, y: 10, scale: 0.98 }}
        animate={
          exiting
            ? { opacity: 0, y: -14, scale: 1.02 }
            : { opacity: 1, y: 0, scale: 1 }
        }
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      >
        {/* Crisp White Ring + Indigo Cricket Bat & Ball Square */}
        <div className="relative mb-6 flex h-[72px] w-[72px] items-center justify-center">
          {!prefersReduced && (
            <motion.svg
              viewBox="0 0 80 80"
              className="absolute inset-0 h-full w-full"
              animate={{ rotate: 360 }}
              transition={{ duration: 1.8, repeat: Infinity, ease: 'linear' }}
              aria-hidden="true"
            >
              <circle
                cx="40"
                cy="40"
                r="37"
                fill="none"
                stroke="rgba(67,56,202,0.12)"
                strokeWidth="1.8"
              />
              <circle
                cx="40"
                cy="40"
                r="37"
                fill="none"
                stroke="url(#kbWhiteLoaderArc)"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeDasharray="68 200"
              />
              <defs>
                <linearGradient id="kbWhiteLoaderArc" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="rgba(79,70,229,0)" />
                  <stop offset="60%" stopColor="#6366F1" />
                  <stop offset="100%" stopColor="#4338CA" />
                </linearGradient>
              </defs>
            </motion.svg>
          )}

          <div
            className="relative flex h-12 w-12 items-center justify-center rounded-2xl text-white"
            style={{
              background: 'linear-gradient(135deg, #6366F1 0%, #4338CA 100%)',
              boxShadow:
                'inset 0 1px 0 rgba(255,255,255,0.45), 0 14px 28px -10px rgba(67,56,202,0.5)',
            }}
          >
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" aria-hidden="true">
              <g transform="rotate(38 10 12.2)">
                <rect x="8.9" y="1.9" width="2.2" height="5.8" rx="1.1" fill="#FFFFFF" />
                <path
                  d="M7.6 7.4h4.8c.7 0 1.2.5 1.3 1.2l.4 1.3v9a1.8 1.8 0 0 1-1.8 1.8H7.7a1.8 1.8 0 0 1-1.8-1.8v-9l.4-1.3c.1-.7.6-1.2 1.3-1.2Z"
                  fill="#FFFFFF"
                />
                <path d="M10 8.2v3.9" stroke="#4338CA" strokeWidth="1.05" strokeLinecap="round" />
                <path d="M8.8 4.4h2.4" stroke="#4338CA" strokeWidth="0.9" strokeLinecap="round" />
              </g>
              <circle cx="18.3" cy="17.2" r="3.4" fill="#FBBF24" />
              <path
                d="M16 14.9c1.1 1 2.3 2.2 4.5 4.5"
                stroke="#FFFFFF"
                strokeWidth="1"
                strokeLinecap="round"
                strokeDasharray="1.2 1"
              />
            </svg>
          </div>
        </div>

        {/* Clean Dark-Slate Wordmark */}
        <h1 className="lp-display text-[28px] font-extrabold tracking-[-0.035em] text-[#0F172A]">
          Krik<span className="text-[#4338CA]">buzz</span>
        </h1>

        {/* Crisp 2.5px Indigo Progress Bar */}
        <div className="mt-6 w-[236px]">
          <div className="h-[3px] w-full overflow-hidden rounded-full bg-indigo-950/10">
            <div
              className="h-full rounded-full transition-[width] duration-75 ease-out"
              style={{
                width: `${progress}%`,
                background: 'linear-gradient(90deg, #4338CA 0%, #6366F1 60%, #818CF8 100%)',
              }}
            />
          </div>
          <div className="mt-3 flex items-center justify-between text-[11.5px] font-medium">
            <span className="text-slate-500">Setting up the pitch</span>
            <span className="font-mono font-semibold text-[#4338CA] tabular-nums">
              {progress}%
            </span>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};
