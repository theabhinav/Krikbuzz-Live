import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

interface LandingPreloaderProps {
  onExitStart: () => void;
  onComplete: () => void;
}

const CHEER_LINES = [
  '“48,000 fans on their feet — stadium roar incoming!”',
  '“Clean strike through the covers — pure class!”',
  '“Chants echoing around the ground… buckle up!”',
  '“Final-ball energy — every run counts tonight!”',
];

type ChipState = 'idle' | 'active' | 'done';

const Chip: React.FC<{ label: string; state: ChipState }> = ({ label, state }) => {
  const styles =
    state === 'done'
      ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
      : state === 'active'
        ? 'border-amber-200 bg-amber-50 text-amber-700'
        : 'border-slate-200 bg-slate-50/90 text-slate-400';

  const glyph = state === 'done' ? '✓' : state === 'active' ? '●' : '○';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] sm:text-[11.5px] font-semibold transition-colors duration-200 whitespace-nowrap ${styles}`}
    >
      <span aria-hidden="true" className="text-[10px] leading-none">
        {glyph}
      </span>
      {label}
    </span>
  );
};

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
    }, 2720);

    const doneTimer = window.setTimeout(() => {
      onCompleteRef.current();
    }, 3220);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [prefersReduced]);

  const statusText =
    progress < 34
      ? 'Pitch report & coin toss…'
      : progress < 74
        ? 'Tuning into the stadium roar…'
        : progress < 100
          ? 'Opening fan clubhouse…'
          : 'It’s match time! First ball up.';

  const cheerIdx = progress < 28 ? 0 : progress < 58 ? 1 : progress < 86 ? 2 : 3;

  const scoreboardState: ChipState = progress >= 33 ? 'done' : 'active';
  const commentaryState: ChipState =
    progress >= 72 ? 'done' : progress >= 33 ? 'active' : 'idle';
  const fanCheersState: ChipState =
    progress >= 99 ? 'done' : progress >= 72 ? 'active' : 'idle';

  return (
    <motion.div
      aria-label="Loading Krikbuzz"
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden px-4 py-6 sm:px-6 pointer-events-none select-none"
      style={{
        background: 'linear-gradient(180deg, #FFFFFF 0%, #F6F8FF 56%, #ECEFFC 100%)',
      }}
      initial={{ opacity: 1 }}
      animate={{ opacity: exiting ? 0 : 1 }}
      transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
    >
      {/* Static Lightweight Aura & Concentric Stadium Radar Rings */}
      <div
        className="pointer-events-none absolute inset-0"
        aria-hidden="true"
        style={{
          backgroundImage:
            'radial-gradient(520px 360px at 26% 36%, rgba(129, 140, 248, 0.17), transparent 72%), radial-gradient(480px 340px at 78% 66%, rgba(56, 189, 248, 0.14), transparent 74%), radial-gradient(360px 260px at 50% 78%, rgba(251, 191, 36, 0.10), transparent 76%)',
        }}
      />
      <div
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
        aria-hidden="true"
      >
        <div className="h-[340px] w-[340px] sm:h-[460px] sm:w-[460px] rounded-full border border-indigo-700/[0.08]" />
        <div className="absolute h-[500px] w-[500px] sm:h-[680px] sm:w-[680px] rounded-full border border-dashed border-indigo-700/[0.08]" />
        <div className="hidden sm:block absolute h-[920px] w-[920px] rounded-full border border-indigo-700/[0.05]" />
      </div>

      {/* Main Frosted Stadium Glass Card */}
      <motion.div
        className="relative w-full max-w-[492px] rounded-[24px] sm:rounded-[28px] border border-white/95 p-4 sm:p-7"
        style={{
          background: 'rgba(255, 255, 255, 0.89)',
          backdropFilter: 'blur(18px)',
          WebkitBackdropFilter: 'blur(18px)',
          boxShadow:
            '0 28px 60px -16px rgba(67, 56, 202, 0.16), 0 2px 6px rgba(15, 23, 42, 0.04), 0 0 0 1px rgba(99, 102, 241, 0.12)',
        }}
        initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 14, scale: 0.97 }}
        animate={
          exiting
            ? { opacity: 0, y: -16, scale: 1.015 }
            : { opacity: 1, y: 0, scale: 1 }
        }
        transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
      >
        {/* Top Row: BrandMark + Wordmark | MATCHDAY Pill */}
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
            <div
              className="flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-[13px] sm:rounded-[14px] border border-white/35 text-white"
              style={{
                background: 'linear-gradient(135deg, #6366F1 0%, #4338CA 100%)',
                boxShadow:
                  'inset 0 1px 0 rgba(255,255,255,0.45), 0 12px 24px -8px rgba(67,56,202,0.46)',
              }}
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5 sm:h-6 sm:w-6" fill="none" aria-hidden="true">
                <g transform="rotate(38 10 12.2)">
                  <rect x="8.9" y="1.9" width="2.2" height="5.8" rx="1.1" fill="#FFFFFF" />
                  <path
                    d="M7.6 7.4h4.8c.7 0 1.2.5 1.3 1.2l.4 1.3v9a1.8 1.8 0 0 1-1.8 1.8H7.7a1.8 1.8 0 0 1-1.8-1.8v-9l.4-1.3c.1-.7.6-1.2 1.3-1.2Z"
                    fill="#FFFFFF"
                  />
                  <path d="M10 8.2v3.9" stroke="#4338CA" strokeWidth="1.1" strokeLinecap="round" />
                  <path d="M8.8 4.4h2.4" stroke="#4338CA" strokeWidth="0.95" strokeLinecap="round" />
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
            <div className="min-w-0">
              <h1 className="lp-display text-[20px] sm:text-[24px] font-extrabold leading-none tracking-[-0.03em] text-[#0F172A]">
                Krik<span className="text-[#4338CA]">buzz</span>
              </h1>
              <p className="mt-1 truncate text-[11px] sm:text-[12.5px] font-medium text-slate-500">
                Live Cricket • Fan Clubhouse
              </p>
            </div>
          </div>

          <div className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 sm:px-3 sm:py-1.5 whitespace-nowrap">
            <span
              className={`h-1.5 w-1.5 sm:h-[7px] sm:w-[7px] rounded-full bg-emerald-500 ${
                prefersReduced ? '' : 'animate-pulse'
              }`}
              aria-hidden="true"
            />
            <span className="font-mono text-[9.5px] sm:text-[10.5px] font-bold tracking-wide text-emerald-700">
              MATCHDAY
            </span>
          </div>
        </div>

        {/* 3 Pure Cricket Matchday Tiles */}
        <div className="mt-4 sm:mt-6 grid grid-cols-3 gap-2 sm:gap-3">
          <div className="min-w-0 rounded-[13px] sm:rounded-[16px] border border-slate-200/90 bg-slate-50/90 p-2.5 sm:p-3.5">
            <div className="font-mono text-[8.5px] sm:text-[10px] font-bold tracking-wider text-slate-400">
              FIXTURE
            </div>
            <div className="lp-display mt-1 truncate text-[12.5px] sm:text-[16px] font-bold tracking-[-0.02em] text-[#0F172A]">
              IND v AUS
            </div>
            <div className="mt-0.5 flex items-center gap-1 text-[10px] sm:text-[11.5px] font-medium text-slate-500 whitespace-nowrap">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-600" aria-hidden="true" />
              <span className="truncate">T20I Live</span>
            </div>
          </div>

          <div className="min-w-0 rounded-[13px] sm:rounded-[16px] border border-slate-200/90 bg-slate-50/90 p-2.5 sm:p-3.5">
            <div className="font-mono text-[8.5px] sm:text-[10px] font-bold tracking-wider text-slate-400">
              STADIUM
            </div>
            <div className="lp-display mt-1 truncate font-mono text-[12.5px] sm:text-[16px] font-bold tracking-[-0.02em] text-[#0F172A] tabular-nums">
              48.2K
            </div>
            <div className="mt-0.5 flex items-center gap-1 text-[10px] sm:text-[11.5px] font-medium text-slate-500 whitespace-nowrap">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
              <span className="truncate">Packed out</span>
            </div>
          </div>

          <div className="min-w-0 rounded-[13px] sm:rounded-[16px] border border-slate-200/90 bg-slate-50/90 p-2.5 sm:p-3.5">
            <div className="font-mono text-[8.5px] sm:text-[10px] font-bold tracking-wider text-slate-400">
              MOOD
            </div>
            <div className="lp-display mt-1 truncate text-[12.5px] sm:text-[16px] font-bold tracking-[-0.02em] text-[#0F172A]">
              Electric
            </div>
            <div className="mt-0.5 flex items-center gap-1 text-[10px] sm:text-[11.5px] font-medium text-slate-500 whitespace-nowrap">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />
              <span className="truncate">Roaring</span>
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-4 sm:mt-6">
          <div className="flex items-center justify-between gap-2 text-[12px] sm:text-[13.5px]">
            <span className="truncate font-semibold text-slate-700">{statusText}</span>
            <span className="shrink-0 font-mono font-bold text-[#4338CA] tabular-nums">
              {progress}%
            </span>
          </div>
          <div className="mt-2 h-[7px] sm:h-[8px] w-full overflow-hidden rounded-full bg-slate-200/90">
            <div
              className="h-full rounded-full transition-[width] duration-75 ease-out"
              style={{
                width: `${progress}%`,
                background: 'linear-gradient(90deg, #4338CA 0%, #6366F1 74%, #F59E0B 100%)',
              }}
            />
          </div>
        </div>

        {/* Step Chips */}
        <div className="mt-3.5 sm:mt-5 flex flex-wrap items-center gap-1.5 sm:gap-2">
          <Chip label="Scoreboard" state={scoreboardState} />
          <Chip label="Commentary" state={commentaryState} />
          <Chip label="Fan Cheers" state={fanCheersState} />
        </div>
      </motion.div>

      {/* Rotating Fan Cheer / Match Commentary Pill */}
      <motion.div
        className="relative mt-4 sm:mt-5 flex min-h-[38px] sm:min-h-[42px] max-w-[92vw] sm:max-w-[520px] items-center justify-center rounded-full border border-indigo-100 bg-white/85 px-4 py-2 sm:px-5 sm:py-2.5 shadow-[0_8px_22px_-6px_rgba(67,56,202,0.12)]"
        initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 10 }}
        animate={exiting ? { opacity: 0, y: -8 } : { opacity: 1, y: 0 }}
        transition={{ duration: 0.42, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
      >
        <AnimatePresence mode="wait">
          <motion.p
            key={cheerIdx}
            initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -5 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="text-center text-[11.5px] sm:text-[13px] font-medium leading-snug text-slate-600"
          >
            {CHEER_LINES[cheerIdx]}
          </motion.p>
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
};
