import React, { useCallback, useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  Bell,
  Calendar,
  ChevronRight,
  Download,
  Menu,
  MessageSquareText,
  Play,
  Radio,
  Smartphone,
  Sparkles,
  Trophy,
  UserCheck,
  X,
  Zap,
} from 'lucide-react';
import { LandingPreloader } from './LandingPreloader';
import '../landing.css';

interface LandingPageProps {
  onOpenLiveApp: () => void;
}

const PRELOADER_SESSION_KEY = 'krikbuzz_preloader_seen';

const TICKER_MATCHES = [
  {
    id: 'm1',
    status: 'LIVE',
    league: 'Coastal T20 Cup',
    teamA: 'MMN',
    scoreA: '178/4 (17.2)',
    teamB: 'BBL',
    note: 'MMN lead by 14 est.',
  },
  {
    id: 'm2',
    status: 'LIVE',
    league: 'Premier Shield',
    teamA: 'DLH',
    scoreA: '142/2 (15.0)',
    teamB: 'CHE',
    note: 'R. Nair 68*(41)',
  },
  {
    id: 'm3',
    status: 'LIVE',
    league: 'Deccan League',
    teamA: 'HYD',
    scoreA: '96/5 (11.4)',
    teamB: 'KOL',
    note: 'Need 68 off 50',
  },
  {
    id: 'm4',
    status: 'UPCOMING',
    league: 'Coastal T20 Cup',
    teamA: 'PUN',
    scoreA: 'Starts 19:30',
    teamB: 'JAI',
    note: 'Wankhede Arena',
  },
  {
    id: 'm5',
    status: 'LIVE',
    league: 'Women’s Masters',
    teamA: 'BLR-W',
    scoreA: '154/3 (16.5)',
    teamB: 'MUM-W',
    note: 'CRR 9.15',
  },
];

const FEATURES = [
  {
    icon: Zap,
    title: 'Live Scores',
    desc: 'Sub-second score updates pushed over WebSockets with zero-loss replay whenever your signal drops.',
    accent: 'text-[#22E57A]',
    glow: 'bg-[#22E57A]/12 border-[#22E57A]/25',
  },
  {
    icon: MessageSquareText,
    title: 'Ball-by-Ball Commentary',
    desc: 'Crisp one-line delivery insights, shot zones, and wicket breakdowns that never lag behind the feed.',
    accent: 'text-[#6CF5A8]',
    glow: 'bg-[#22E57A]/12 border-[#22E57A]/25',
  },
  {
    icon: Bell,
    title: 'Match Alerts',
    desc: 'Instant wicket notifications, boundary spikes, powerplay milestones, and innings finish summaries.',
    accent: 'text-[#FF8A3D]',
    glow: 'bg-[#FF8A3D]/12 border-[#FF8A3D]/25',
  },
  {
    icon: UserCheck,
    title: 'Player Stats',
    desc: 'Live strike rates, economy figures, batting partnerships, and grounded Q&A backed by match data.',
    accent: 'text-[#7DD3FC]',
    glow: 'bg-sky-400/12 border-sky-400/25',
  },
  {
    icon: Calendar,
    title: 'Schedules',
    desc: 'Clean fixture lists across T20s, ODIs, and bilateral tours with toss times and pitch notes.',
    accent: 'text-[#A5B4FC]',
    glow: 'bg-indigo-400/12 border-indigo-400/25',
  },
  {
    icon: Trophy,
    title: 'Points Table',
    desc: 'Real-time net run rate swings, qualification scenarios, and live prediction leaderboard standings.',
    accent: 'text-[#FCD34D]',
    glow: 'bg-amber-400/12 border-amber-400/25',
  },
];

const STEPS = [
  {
    num: '01',
    title: 'Pick your match',
    desc: 'Open Krikbuzz and jump straight into any live fixture or set reminders for upcoming clashes.',
  },
  {
    num: '02',
    title: 'Follow every delivery',
    desc: 'Track real-time scoreboards, wagon wheel lines, commentary, and instant wicket alerts without refreshing.',
  },
  {
    num: '03',
    title: 'Predict & chat live',
    desc: 'Call runs per over before ball one, climb the live standings, and celebrate moments with fans.',
  },
];

const KrikbuzzLogo: React.FC = () => (
  <span className="inline-flex items-center gap-2.5 select-none">
    <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#22E57A]/14 border border-[#22E57A]/40 shadow-[0_0_24px_-6px_rgba(34,229,122,0.55)]">
      <svg viewBox="0 0 24 24" className="h-5 w-5 text-[#22E57A]" fill="none" aria-hidden="true">
        <g transform="rotate(38 10.2 12.2)">
          <rect x="9.3" y="2.3" width="1.8" height="5.6" rx="0.9" fill="currentColor" />
          <path
            d="M8.6 7.5h3.2c.6 0 1 .4 1.1 1l.4 1.1v8.7a1.5 1.5 0 0 1-1.5 1.5H8.6a1.5 1.5 0 0 1-1.5-1.5V9.6l.4-1.1c.1-.6.5-1 1.1-1Z"
            fill="currentColor"
          />
          <path d="M10.2 8.2v3.6" stroke="#0A0F1F" strokeWidth="0.95" strokeLinecap="round" />
        </g>
        <circle cx="18.2" cy="17.2" r="3.4" fill="#FF8A3D" />
        <path
          d="M16 14.9c1.1 1 2.2 2.1 4.4 4.5"
          stroke="#0A0F1F"
          strokeWidth="0.95"
          strokeLinecap="round"
          strokeDasharray="1.2 1"
        />
      </svg>
    </span>
    <span className="lp-display text-[19px] font-extrabold tracking-[-0.03em] text-white">
      Krik<span className="text-[#22E57A]">buzz</span>
    </span>
  </span>
);

const PhoneMockup: React.FC = () => {
  const [runs, setRuns] = useState(178);
  const [ballsCount, setBallsCount] = useState(104); // 17.2

  useEffect(() => {
    const id = window.setInterval(() => {
      setRuns((r) => (r >= 204 ? 178 : r + (Math.random() > 0.62 ? 4 : 1)));
      setBallsCount((b) => (b >= 119 ? 104 : b + 1));
    }, 3200);
    return () => window.clearInterval(id);
  }, []);

  const oversText = `${Math.floor(ballsCount / 6)}.${ballsCount % 6}`;
  const crr = (runs / Math.max(0.1, ballsCount / 6)).toFixed(2);

  return (
    <div className="relative mx-auto w-full max-w-[320px] sm:max-w-[340px]">
      {/* Soft Glow Behind Phone */}
      <div
        className="pointer-events-none absolute -inset-8 rounded-full bg-[#22E57A]/16 blur-3xl"
        aria-hidden="true"
      />

      {/* Floating Glass Alert Chip (Top-Left outside bezel — zero text overlap) */}
      <motion.div
        animate={{ y: [0, -5, 0] }}
        transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
        className="hidden sm:flex items-center gap-2.5 absolute -left-8 -top-6 z-20 rounded-2xl border border-[#FF8A3D]/35 bg-[#0F162D]/92 backdrop-blur-xl px-3.5 py-2 shadow-[0_14px_30px_-10px_rgba(0,0,0,0.8)]"
      >
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-[#FF8A3D]/18 text-[#FF8A3D]">
          <Bell className="h-3.5 w-3.5" />
        </span>
        <div>
          <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#FF8A3D]">
            Wicket Alert
          </div>
          <div className="text-[11px] font-semibold text-white whitespace-nowrap">
            K. Rao strikes • 16.4
          </div>
        </div>
      </motion.div>

      {/* Floating Glass AI Chip (Bottom-Right outside bezel — zero text overlap) */}
      <motion.div
        animate={{ y: [0, 5, 0] }}
        transition={{ duration: 5.2, repeat: Infinity, ease: 'easeInOut', delay: 0.5 }}
        className="hidden sm:flex items-center gap-2 absolute -right-8 -bottom-6 z-20 rounded-2xl border border-[#22E57A]/35 bg-[#0F162D]/92 backdrop-blur-xl px-3.5 py-2 shadow-[0_14px_30px_-10px_rgba(0,0,0,0.8)]"
      >
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#22E57A]/18 text-[#22E57A]">
          <Sparkles className="h-3.5 w-3.5" />
        </span>
        <div>
          <div className="text-[9.5px] font-bold text-[#22E57A] whitespace-nowrap">
            Win Prob • MMN
          </div>
          <div className="text-[11px] font-semibold text-white tabular-nums whitespace-nowrap">
            68% (+6%)
          </div>
        </div>
      </motion.div>

      {/* Phone Frame */}
      <div className="relative lp-phone-shell rounded-[40px] p-3">
        {/* Dynamic Island Notch */}
        <div className="mx-auto mb-3 h-5 w-24 rounded-full bg-black/75 border border-white/10" />

        <div className="rounded-[30px] bg-[#0B1225] border border-white/[0.07] p-4 space-y-3.5">
          {/* Top App Row */}
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#9AA7C7]">Coastal T20 Cup</span>
            <span className="inline-flex items-center gap-1.5 rounded-full lp-live-badge px-2 py-0.5 text-[10px] font-bold tracking-wider">
              <span className="h-1.5 w-1.5 rounded-full bg-[#FF8A3D] animate-pulse" />
              LIVE
            </span>
          </div>

          {/* Match Card (Fictional Teams) */}
          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.04] p-3.5 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#22E57A]/18 border border-[#22E57A]/35 text-[10px] font-extrabold text-[#22E57A]">
                  MM
                </span>
                <div>
                  <div className="font-bold text-white leading-tight">Mumbai Mariners</div>
                  <div className="text-[10px] text-[#9AA7C7]">Batting • 1st Inn</div>
                </div>
              </div>
              <span className="font-mono text-[11px] font-semibold text-[#22E57A]">CRR {crr}</span>
            </div>

            <div className="flex items-baseline justify-between">
              <div className="lp-display text-3xl font-extrabold tracking-tight text-white tabular-nums">
                {runs}
                <span className="text-[#9AA7C7] font-semibold">/4</span>
              </div>
              <span className="font-mono text-xs text-[#9AA7C7]">({oversText} ov)</span>
            </div>

            <div className="flex items-center justify-between border-t border-white/[0.06] pt-2.5 text-[11px]">
              <span className="text-[#9AA7C7]">vs Bengaluru Blazers</span>
              <span className="font-semibold text-[#22E57A]">Proj. 206</span>
            </div>

            {/* Win Probability Bar */}
            <div>
              <div className="flex justify-between text-[10px] font-semibold mb-1">
                <span className="text-[#22E57A]">MMN 68%</span>
                <span className="text-[#FF8A3D]">BBL 32%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10 flex">
                <div className="h-full w-[68%] bg-gradient-to-r from-[#22E57A] to-[#6CF5A8]" />
                <div className="h-full w-[32%] bg-[#FF8A3D]" />
              </div>
            </div>
          </div>

          {/* This Over Pills */}
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#9AA7C7]">
              This Over
            </span>
            <div className="flex items-center gap-1.5">
              {['1', '4', '6', 'W', '2'].map((c, idx) => (
                <span
                  key={idx}
                  className={`inline-flex h-6 w-6 items-center justify-center rounded-full font-mono text-[10px] font-bold ${
                    c === 'W'
                      ? 'bg-[#FF8A3D] text-[#0A0F1F]'
                      : c === '6'
                        ? 'bg-[#22E57A] text-[#06130C]'
                        : c === '4'
                          ? 'bg-[#22E57A]/20 border border-[#22E57A]/45 text-[#22E57A]'
                          : 'bg-white/[0.08] text-white/85'
                  }`}
                >
                  {c}
                </span>
              ))}
            </div>
          </div>

          {/* Active Batters */}
          <div className="space-y-2">
            <div className="flex items-center justify-between rounded-xl bg-white/[0.035] border border-white/[0.06] px-3 py-2 text-[11px]">
              <span className="font-semibold text-white">
                A. Deshmukh <span className="text-[#22E57A]">*</span>
              </span>
              <span className="font-mono font-bold text-[#22E57A]">
                64 <span className="text-[#9AA7C7] font-normal">(36)</span>
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-white/[0.035] border border-white/[0.06] px-3 py-2 text-[11px]">
              <span className="font-semibold text-white">R. Kulkarni</span>
              <span className="font-mono font-bold text-white">
                38 <span className="text-[#9AA7C7] font-normal">(21)</span>
              </span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-white/[0.02] border border-white/[0.05] px-3 py-2 text-[11px]">
              <span className="text-[#9AA7C7]">K. Rao (Bowl)</span>
              <span className="font-mono text-white">
                3.2–28–<span className="text-[#FF8A3D] font-bold">2</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const LandingPage: React.FC<LandingPageProps> = ({ onOpenLiveApp }) => {
  const prefersReduced = useReducedMotion();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Show preloader ONLY once per browser session
  const [showPreloader, setShowPreloader] = useState<boolean>(() => {
    try {
      return !sessionStorage.getItem(PRELOADER_SESSION_KEY);
    } catch {
      return true;
    }
  });
  const [heroReady, setHeroReady] = useState<boolean>(() => !showPreloader);

  const handleExitStart = useCallback(() => {
    try {
      sessionStorage.setItem(PRELOADER_SESSION_KEY, '1');
    } catch {
      // ignore storage errors
    }
    setHeroReady(true);
  }, []);

  const handlePreloaderDone = useCallback(() => {
    try {
      sessionStorage.setItem(PRELOADER_SESSION_KEY, '1');
    } catch {
      // ignore storage errors
    }
    setShowPreloader(false);
    setHeroReady(true);
  }, []);

  const slideEase = [0.22, 1, 0.36, 1] as const;

  return (
    <div className="lp-root min-h-screen flex flex-col">
      {/* Screen 1: Once-per-session Preloader (< 2.5s) */}
      {showPreloader && (
        <LandingPreloader
          onExitStart={handleExitStart}
          onComplete={handlePreloaderDone}
        />
      )}

      {/* Ambient Atmospheric Glows + Subtle Grid */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0" aria-hidden="true">
        <div className="lp-grid-bg absolute inset-0" />
        <div className="absolute -top-40 left-1/4 h-[520px] w-[520px] rounded-full bg-[#22E57A]/12 blur-[140px]" />
        <div className="absolute top-24 -right-24 h-[440px] w-[440px] rounded-full bg-indigo-500/14 blur-[130px]" />
        <div className="absolute bottom-12 -left-24 h-[420px] w-[420px] rounded-full bg-[#FF8A3D]/8 blur-[130px]" />
      </div>

      {/* 1. Sticky Navbar */}
      <header className="sticky top-0 z-50 lp-nav">
        <div className="mx-auto max-w-7xl h-[70px] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <a href="#top" className="focus:outline-none">
            <KrikbuzzLogo />
          </a>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-[#9AA7C7]">
            <a href="#features" className="hover:text-white transition">
              Features
            </a>
            <button
              type="button"
              onClick={onOpenLiveApp}
              className="inline-flex items-center gap-1.5 hover:text-[#22E57A] transition cursor-pointer"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#FF8A3D] animate-pulse" />
              Live Scores
            </button>
            <a href="#download" className="hover:text-white transition">
              Download
            </a>
          </nav>

          <div className="hidden md:flex items-center gap-3">
            <a
              href="#download"
              className="inline-flex items-center gap-1.5 rounded-xl lp-btn-primary px-4 py-2 text-xs sm:text-[13px]"
            >
              Get the App
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-white"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile Menu Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-white/[0.08] bg-[#0A0F1F]/95 backdrop-blur-xl px-4 py-4 space-y-2">
            <a
              href="#features"
              onClick={() => setMobileMenuOpen(false)}
              className="block rounded-xl px-3 py-2.5 text-sm font-medium text-[#C8D3EE] hover:bg-white/[0.05]"
            >
              Features
            </a>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenLiveApp();
              }}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-[#22E57A] hover:bg-white/[0.05] text-left"
            >
              <span className="h-2 w-2 rounded-full bg-[#FF8A3D]" />
              Live Scores
            </button>
            <a
              href="#download"
              onClick={() => setMobileMenuOpen(false)}
              className="block rounded-xl px-3 py-2.5 text-sm font-medium text-[#C8D3EE] hover:bg-white/[0.05]"
            >
              Download
            </a>
            <a
              href="#download"
              onClick={() => setMobileMenuOpen(false)}
              className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl lp-btn-primary px-4 py-2.5 text-sm"
            >
              Get the App
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        )}
      </header>

      <main id="top" className="relative z-10 flex-1">
        {/* 2. Hero Section */}
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-12 pb-16 sm:pt-16 sm:pb-24 lg:pt-20 lg:pb-28">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            {/* Left Copy */}
            <div className="lg:col-span-7 text-center lg:text-left">
              <motion.div
                initial={prefersReduced ? false : { opacity: 0, y: 18 }}
                animate={heroReady ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 }}
                transition={{ duration: 0.48, delay: 0.04, ease: slideEase }}
                className="inline-flex items-center gap-2 rounded-full lp-live-badge px-3.5 py-1 text-xs font-bold tracking-wide mb-6"
              >
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-[#FF8A3D] opacity-75 animate-ping" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[#FF8A3D]" />
                </span>
                LIVE • 4 matches in progress
              </motion.div>

              <motion.h1
                initial={prefersReduced ? false : { opacity: 0, y: 26 }}
                animate={heroReady ? { opacity: 1, y: 0 } : { opacity: 0, y: 26 }}
                transition={{ duration: 0.56, delay: 0.12, ease: slideEase }}
                className="lp-display text-5xl sm:text-6xl lg:text-[72px] font-extrabold tracking-[-0.04em] leading-[1.03] text-white"
              >
                Every ball.{' '}
                <span className="text-[#22E57A] lp-glow-text">Live.</span>
              </motion.h1>

              <motion.p
                initial={prefersReduced ? false : { opacity: 0, y: 20 }}
                animate={heroReady ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
                transition={{ duration: 0.52, delay: 0.24, ease: slideEase }}
                className="mt-6 max-w-xl mx-auto lg:mx-0 text-base sm:text-lg text-[#9AA7C7] leading-relaxed"
              >
                Real-time cricket scores, instant commentary, smart wicket alerts, and live fan
                predictions — built to update in under a second on every screen.
              </motion.p>

              {/* Two CTA Buttons */}
              <motion.div
                initial={prefersReduced ? false : { opacity: 0, y: 18 }}
                animate={heroReady ? { opacity: 1, y: 0 } : { opacity: 0, y: 18 }}
                transition={{ duration: 0.5, delay: 0.36, ease: slideEase }}
                className="mt-9 flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3.5"
              >
                <button
                  type="button"
                  onClick={onOpenLiveApp}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl lp-btn-primary px-7 py-3.5 text-sm sm:text-[15px] cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Watch Live Scores
                </button>
                <a
                  href="#download"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl lp-btn-secondary px-7 py-3.5 text-sm sm:text-[15px] font-semibold"
                >
                  <Download className="h-4 w-4 text-[#22E57A]" />
                  Get the App
                </a>
              </motion.div>

              {/* Lightweight Trust Row */}
              <motion.div
                initial={prefersReduced ? false : { opacity: 0 }}
                animate={heroReady ? { opacity: 1 } : { opacity: 0 }}
                transition={{ duration: 0.5, delay: 0.48 }}
                className="mt-10 flex flex-wrap items-center justify-center lg:justify-start gap-x-8 gap-y-3 text-xs text-[#9AA7C7]"
              >
                <span className="inline-flex items-center gap-2">
                  <Activity className="h-4 w-4 text-[#22E57A]" />
                  <strong className="text-white font-semibold">&lt; 1s</strong> live latency
                </span>
                <span className="inline-flex items-center gap-2">
                  <Radio className="h-4 w-4 text-[#FF8A3D]" />
                  Zero-loss replay
                </span>
                <span className="inline-flex items-center gap-2">
                  <Smartphone className="h-4 w-4 text-[#22E57A]" />
                  Offline-ready PWA
                </span>
              </motion.div>
            </div>

            {/* Right Phone Mockup */}
            <motion.div
              className="lg:col-span-5 py-6"
              initial={prefersReduced ? false : { opacity: 0, y: 38, scale: 0.95 }}
              animate={
                heroReady
                  ? { opacity: 1, y: 0, scale: 1 }
                  : { opacity: 0, y: 38, scale: 0.95 }
              }
              transition={{ duration: 0.68, delay: 0.42, ease: slideEase }}
            >
              <PhoneMockup />
            </motion.div>
          </div>
        </section>

        {/* 3. Live Match Ticker Strip */}
        <section
          aria-label="Live match ticker"
          className="border-y border-white/[0.08] bg-[#0D1328]/70 backdrop-blur-md py-3.5 lp-marquee-wrap overflow-hidden"
        >
          <div className="lp-marquee-track gap-4 pr-4">
            {[...TICKER_MATCHES, ...TICKER_MATCHES].map((m, idx) => (
              <button
                key={`${m.id}-${idx}`}
                type="button"
                onClick={onOpenLiveApp}
                className="inline-flex items-center gap-3.5 rounded-2xl border border-white/[0.08] bg-white/[0.035] hover:border-[#22E57A]/40 px-4 py-2.5 text-left transition cursor-pointer shrink-0"
              >
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wider ${
                    m.status === 'LIVE'
                      ? 'lp-live-badge'
                      : 'bg-white/[0.07] text-[#9AA7C7] border border-white/10'
                  }`}
                >
                  {m.status === 'LIVE' && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#FF8A3D] animate-pulse" />
                  )}
                  {m.status}
                </span>
                <div className="text-xs">
                  <div className="flex items-center gap-2 font-semibold text-white whitespace-nowrap">
                    <span>{m.teamA}</span>
                    <span className="font-mono text-[#22E57A]">{m.scoreA}</span>
                    <span className="text-[#6F7DA1]">vs</span>
                    <span>{m.teamB}</span>
                  </div>
                  <div className="text-[11px] text-[#9AA7C7] whitespace-nowrap">
                    {m.league} • {m.note}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* 4. Six Feature Cards */}
        <section id="features" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-20 sm:py-28">
          <div className="max-w-2xl mx-auto text-center mb-14">
            <span className="inline-block rounded-full border border-[#22E57A]/30 bg-[#22E57A]/10 px-3.5 py-1 text-[11px] font-bold uppercase tracking-widest text-[#22E57A] mb-4">
              Built for Matchday
            </span>
            <h2 className="lp-display text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-[-0.03em] text-white">
              Everything fans check, in one place.
            </h2>
            <p className="mt-4 text-sm sm:text-base text-[#9AA7C7] leading-relaxed">
              No clutter, no delayed refreshes — just fast, crisp cricket coverage crafted for
              every over.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
            {FEATURES.map((feat, i) => {
              const Icon = feat.icon;
              return (
                <motion.article
                  key={feat.title}
                  initial={prefersReduced ? false : { opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.45, delay: i * 0.05, ease: slideEase }}
                  className="lp-glass-card rounded-3xl p-6 sm:p-7 hover:-translate-y-1"
                >
                  <span
                    className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl border mb-5 ${feat.glow} ${feat.accent}`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="lp-display text-lg font-bold text-white mb-2">
                    {feat.title}
                  </h3>
                  <p className="text-sm text-[#9AA7C7] leading-relaxed">{feat.desc}</p>
                </motion.article>
              );
            })}
          </div>
        </section>

        {/* 5. How It Works (3 Steps) */}
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pb-20 sm:pb-28">
          <div className="max-w-2xl mx-auto text-center mb-14">
            <span className="inline-block rounded-full border border-[#FF8A3D]/30 bg-[#FF8A3D]/10 px-3.5 py-1 text-[11px] font-bold uppercase tracking-widest text-[#FF8A3D] mb-4">
              How It Works
            </span>
            <h2 className="lp-display text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-white">
              From toss to final over in 3 steps.
            </h2>
          </div>

          <div className="relative grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Subtle connecting line on desktop */}
            <div
              className="hidden md:block pointer-events-none absolute top-11 left-[16%] right-[16%] h-px bg-gradient-to-r from-[#22E57A]/10 via-[#22E57A]/45 to-[#22E57A]/10"
              aria-hidden="true"
            />

            {STEPS.map((step, i) => (
              <motion.div
                key={step.num}
                initial={prefersReduced ? false : { opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.45, delay: i * 0.08, ease: slideEase }}
                className="relative lp-glass-card rounded-3xl p-7 text-center md:text-left"
              >
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0A0F1F] border border-[#22E57A]/45 font-mono text-sm font-bold text-[#22E57A] shadow-[0_0_24px_-8px_rgba(34,229,122,0.55)] mb-5">
                  {step.num}
                </span>
                <h3 className="lp-display text-lg font-bold text-white mb-2">
                  {step.title}
                </h3>
                <p className="text-sm text-[#9AA7C7] leading-relaxed">{step.desc}</p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* 6. Download Call-to-Action */}
        <section id="download" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pb-20 sm:pb-24">
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 22 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.5, ease: slideEase }}
            className="relative overflow-hidden rounded-[32px] border border-[#22E57A]/28 bg-gradient-to-br from-[#0F1B35]/90 via-[#0C1429]/92 to-[#0B1F1E]/85 backdrop-blur-2xl px-6 py-12 sm:px-12 sm:py-16 text-center shadow-[0_28px_80px_-28px_rgba(0,0,0,0.85),0_0_90px_-36px_rgba(34,229,122,0.35)]"
          >
            <div
              className="pointer-events-none absolute -top-28 left-1/2 -translate-x-1/2 h-64 w-96 rounded-full bg-[#22E57A]/18 blur-[90px]"
              aria-hidden="true"
            />
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#22E57A]/35 bg-[#22E57A]/12 px-3.5 py-1 text-[11px] font-bold uppercase tracking-widest text-[#22E57A] mb-5">
              <Download className="h-3.5 w-3.5" />
              Ready for every innings
            </span>
            <h2 className="lp-display text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] text-white max-w-2xl mx-auto leading-tight">
              Never miss a wicket again.
            </h2>
            <p className="mt-4 max-w-lg mx-auto text-sm sm:text-base text-[#A8B5D4]">
              Install Krikbuzz on your phone or launch the live web match centre directly in your
              browser — instant scores, zero lag.
            </p>

            <div className="mt-9 flex flex-col sm:flex-row items-center justify-center gap-3.5">
              <button
                type="button"
                onClick={onOpenLiveApp}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl lp-btn-primary px-7 py-3.5 text-sm font-bold cursor-pointer"
              >
                Launch Live Match Centre
                <ChevronRight className="h-4 w-4" />
              </button>
              <a
                href="#top"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenLiveApp();
                }}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 rounded-2xl lp-btn-secondary px-6 py-3.5 text-sm font-semibold"
              >
                <Smartphone className="h-4 w-4 text-[#22E57A]" />
                App Store &amp; Google Play
              </a>
            </div>
          </motion.div>
        </section>
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/[0.08] bg-[#080C1A]/80 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex flex-col items-center sm:items-start gap-2">
            <KrikbuzzLogo />
            <p className="text-xs text-[#7F8DB2]">
              Live cricket scores, commentary &amp; matchday alerts.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6 text-xs font-medium text-[#9AA7C7]">
            <a href="#features" className="hover:text-white transition">
              Features
            </a>
            <button
              type="button"
              onClick={onOpenLiveApp}
              className="hover:text-[#22E57A] transition cursor-pointer"
            >
              Live Scores
            </button>
            <a href="#download" className="hover:text-white transition">
              Download
            </a>
          </div>

          <p className="text-xs text-[#6F7DA1]">
            © {new Date().getFullYear()} Krikbuzz. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
};
