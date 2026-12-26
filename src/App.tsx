import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart2,
  MessageSquare,
  Shield,
  Sparkles,
  Target,
  UserCheck,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { api, clearAuth, getStoredUser } from './services/api';
import type { ActiveTab, User } from './types';
import { useMatchStream } from './hooks/useMatchStream';
import { useTheme } from './hooks/useTheme';
import {
  playToneCue,
  requestWicketNotifications,
  sendWicketPushNotification,
} from './utils';
import { Header } from './components/layout/Header';
import { Scoreboard } from './components/match/Scoreboard';
import { LiveFeed } from './components/match/LiveFeed';
import { PredictPanel } from './components/social/PredictPanel';
import { ChatPanel } from './components/social/ChatPanel';
import { SocialPanel } from './components/social/SocialPanel';
import { AskAiPanel } from './components/ai/AskAiPanel';
import { ScorecardPanel } from './components/match/ScorecardPanel';
import { SquadsPanel } from './components/match/SquadsPanel';
import { AdminPanel } from './components/auth/AdminPanel';
import { AuthModal } from './components/auth/AuthModal';
import { LandingPage } from './components/landing/LandingPage';
import { LandingPreloader } from './components/landing/LandingPreloader';
import './styles/landing.css';

const DEMO_MATCH_ID = 'demo';
const PRELOADER_SESSION_KEY = 'krikbuzz_preloader_seen';

export const App: React.FC = () => {
  const [showPreloader, setShowPreloader] = useState<boolean>(() => {
    try {
      return !sessionStorage.getItem(PRELOADER_SESSION_KEY);
    } catch {
      return true;
    }
  });
  const [heroReady, setHeroReady] = useState<boolean>(() => !showPreloader);

  const handlePreloaderExit = useCallback(() => {
    try {
      sessionStorage.setItem(PRELOADER_SESSION_KEY, '1');
    } catch {
      // ignore
    }
    setHeroReady(true);
  }, []);

  const handlePreloaderDone = useCallback(() => {
    try {
      sessionStorage.setItem(PRELOADER_SESSION_KEY, '1');
    } catch {
      // ignore
    }
    setShowPreloader(false);
    setHeroReady(true);
  }, []);

  const [showLanding, setShowLanding] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return !window.location.search.includes('view=live');
  });

  useEffect(() => {
    const onPop = () => {
      setShowLanding(!window.location.search.includes('view=live'));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const openLiveApp = useCallback(() => {
    setShowLanding(false);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('view', 'live');
      window.history.pushState({}, '', url.toString());
    } catch {
      // ignore history errors
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const { theme, toggleTheme } = useTheme();
  const [user, setUser] = useState<User | null>(() => getStoredUser());
  const [activeTab, setActiveTab] = useState<ActiveTab>('live');
  const [authOpen, setAuthOpen] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(
    () => typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted'
  );
  const [soundEnabled, setSoundEnabled] = useState(false);

  useEffect(() => {
    if (!user) return;
    api
      .me()
      .then((res) => setUser(res.user))
      .catch(() => {
        clearAuth();
        setUser(null);
      });
  }, []);

  const handleWicket = useCallback(
    (ball: { dismissedBatter: string | null; batter: string; bowler: string; overLabel: string }) => {
      if (notificationsEnabled) {
        sendWicketPushNotification(
          `WICKET — ${ball.dismissedBatter || ball.batter}`,
          `Out off ${ball.bowler} at ${ball.overLabel}`
        );
      }
      if (soundEnabled) playToneCue('wicket');
    },
    [notificationsEnabled, soundEnabled]
  );

  const handleBoundary = useCallback(() => {
    if (soundEnabled) playToneCue('boundary');
  }, [soundEnabled]);

  const {
    scorecard,
    balls,
    chat,
    leaderboard,
    summaries,
    viewerCount,
    socketCount,
    instanceId,
    connection,
    replayedCount,
    lastFlash,
    error,
    loading,
    toast,
    clearToast,
    pushToast,
    setChat,
    circlePing,
    predictionVersion,
    simulateDropAndCatchUp,
  } = useMatchStream({
    matchId: DEMO_MATCH_ID,
    onWicket: handleWicket,
    onBoundary: handleBoundary,
    onPredictionScored: (payload) => {
      if (!user) return;
      const mine = payload.results.find((r) => r.userId === user.id);
      if (mine) {
        pushToast({
          kind: 'prediction',
          title: `Over ${payload.over} scored • +${mine.points} pts`,
          body: `Actual ${mine.actualRuns} runs (${mine.actualBucket}).`,
        });
      }
    },
  });

  const handleToggleNotifications = async () => {
    if (notificationsEnabled) {
      setNotificationsEnabled(false);
      return;
    }
    const granted = await requestWicketNotifications();
    setNotificationsEnabled(granted);
    pushToast({
      kind: 'info',
      title: granted ? 'Wicket alerts enabled' : 'Notifications unavailable',
      body: granted
        ? 'You will receive alerts when a wicket falls.'
        : 'Browser permission denied or not supported.',
    });
  };

  const handleLogout = () => {
    clearAuth();
    setUser(null);
    if (activeTab === 'admin') setActiveTab('live');
  };

  const tabs: Array<{ id: ActiveTab; label: string; icon: React.ReactNode }> = [
    { id: 'live', label: 'Live', icon: <Activity className="h-3.5 w-3.5" /> },
    { id: 'predict', label: 'Forecast', icon: <Target className="h-3.5 w-3.5" /> },
    { id: 'chat', label: 'Lounge', icon: <MessageSquare className="h-3.5 w-3.5" /> },
    { id: 'social', label: 'Social', icon: <Users className="h-3.5 w-3.5" /> },
    { id: 'ask', label: 'Analyst', icon: <Sparkles className="h-3.5 w-3.5" /> },
    { id: 'scorecard', label: 'Scorecard', icon: <BarChart2 className="h-3.5 w-3.5" /> },
    { id: 'squads', label: 'Squads', icon: <UserCheck className="h-3.5 w-3.5" /> },
    ...(user?.role === 'admin'
      ? [{ id: 'admin' as ActiveTab, label: 'Director', icon: <Shield className="h-3.5 w-3.5" /> }]
      : []),
  ];

  const renderToastStyle = () => {
    if (!toast) return '';
    if (toast.kind === 'wicket') {
      return 'border-rose-400/50 bg-[#BE123C]/90 text-white shadow-[0_14px_34px_-10px_rgba(190,18,60,0.55)]';
    }
    if (toast.kind === 'boundary') {
      return 'border-indigo-300/45 bg-[#4338CA]/90 text-white shadow-[0_14px_34px_-10px_rgba(67,56,202,0.55)]';
    }
    if (toast.kind === 'prediction') {
      return 'border-emerald-400/40 bg-[var(--kb-glass)] text-[var(--kb-emerald)] shadow-[0_14px_34px_-12px_rgba(16,185,129,0.28)]';
    }
    return 'border-[var(--kb-border-strong)] bg-[var(--kb-glass)] text-[var(--kb-text)]';
  };

  if (showLanding) {
    return (
      <>
        {showPreloader && (
          <LandingPreloader
            onExitStart={handlePreloaderExit}
            onComplete={handlePreloaderDone}
          />
        )}
        <LandingPage onOpenLiveApp={openLiveApp} heroReady={heroReady} />
      </>
    );
  }

  return (
    <div className="min-h-screen kb-bg text-[var(--kb-text)] flex flex-col overflow-x-clip">
      {showPreloader && (
        <LandingPreloader
          onExitStart={handlePreloaderExit}
          onComplete={handlePreloaderDone}
        />
      )}
      {/* Subtle Ambient SaaS Glow Orbs (behind frosted glass surfaces) */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0" aria-hidden="true">
        <div className="animate-orb absolute -top-28 -left-24 h-[420px] w-[420px] rounded-full bg-indigo-500/20 dark:bg-indigo-500/22 blur-[110px]" />
        <div className="animate-orb-slow absolute top-16 -right-24 h-[380px] w-[380px] rounded-full bg-sky-400/18 dark:bg-sky-500/14 blur-[110px]" />
        <div className="animate-orb absolute bottom-0 left-1/3 h-[340px] w-[440px] rounded-full bg-violet-400/15 dark:bg-violet-500/14 blur-[120px]" />
      </div>

      <Header
        viewerCount={viewerCount}
        socketCount={socketCount}
        connection={connection}
        replayedCount={replayedCount}
        user={user}
        notificationsEnabled={notificationsEnabled}
        soundEnabled={soundEnabled}
        instanceId={instanceId}
        theme={theme}
        activeTab={activeTab}
        tabs={tabs}
        onSelectTab={setActiveTab}
        onToggleTheme={toggleTheme}
        onToggleNotifications={handleToggleNotifications}
        onToggleSound={() => setSoundEnabled((v) => !v)}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={handleLogout}
        onSimulateReconnect={simulateDropAndCatchUp}
      />

      {connection === 'offline' && (
        <div
          role="status"
          className="border-b border-[var(--kb-gold-fill)]/35 bg-[var(--kb-gold-soft)] px-4 py-2 text-center text-xs font-medium text-[var(--kb-gold)] flex items-center justify-center gap-2"
        >
          <WifiOff className="h-3.5 w-3.5" />
          Offline — displaying cached scorecard. Missed deliveries replay automatically on reconnect.
        </div>
      )}

      {toast && (
        <div
          role="status"
          aria-live="assertive"
          className="fixed bottom-24 lg:bottom-6 right-4 sm:right-6 z-50 w-[calc(100%-32px)] max-w-sm"
        >
          <div
            className={`flex items-start justify-between gap-3 rounded-2xl border backdrop-blur-xl px-4 py-3 shadow-2xl animate-toast-in ${renderToastStyle()}`}
          >
            <div className="min-w-0">
              <div className="text-xs font-bold leading-snug">{toast.title}</div>
              <div className="text-[11px] opacity-90 mt-0.5">{toast.body}</div>
            </div>
            <button
              type="button"
              onClick={clearToast}
              className="rounded-lg p-1 hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer shrink-0 transition"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      <main className="relative z-10 mx-auto w-full max-w-[1280px] flex-1 px-4 sm:px-6 lg:px-8 py-4 sm:py-5 pb-24 lg:pb-10">
        {loading && !scorecard ? (
          <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Loading match centre">
            <div className="h-72 rounded-2xl kb-card" />
            <div className="h-80 rounded-2xl kb-card" />
          </div>
        ) : error && !scorecard ? (
          <div className="rounded-2xl kb-card p-8 text-center max-w-md mx-auto mt-12">
            <AlertTriangle className="h-7 w-7 text-[var(--kb-crimson)] mx-auto mb-3" />
            <h2 className="text-base font-bold text-[var(--kb-text)] mb-1">
              Match feed unavailable
            </h2>
            <p className="text-xs text-[var(--kb-text-muted)] mb-5">{error}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-xl bg-[#4338CA] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Retry Connection
            </button>
          </div>
        ) : scorecard ? (
          <div className="space-y-5">
            <Scoreboard scorecard={scorecard} balls={balls} flash={lastFlash} theme={theme} />

            {/* Two-column layout matching Concept 1 */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-8">
                {activeTab === 'live' && <LiveFeed balls={balls} summaries={summaries} />}
                {activeTab === 'predict' && (
                  <PredictPanel
                    matchId={DEMO_MATCH_ID}
                    scorecard={scorecard}
                    leaderboard={leaderboard}
                    user={user}
                    predictionVersion={predictionVersion}
                    onOpenAuth={() => setAuthOpen(true)}
                    onNotify={(title, body) => pushToast({ kind: 'prediction', title, body })}
                  />
                )}
                {activeTab === 'chat' && (
                  <ChatPanel
                    matchId={DEMO_MATCH_ID}
                    messages={chat}
                    user={user}
                    onOpenAuth={() => setAuthOpen(true)}
                    onMessageAccepted={(msg) =>
                      setChat((prev) =>
                        prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
                      )
                    }
                  />
                )}
                {activeTab === 'social' && (
                  <SocialPanel
                    matchId={DEMO_MATCH_ID}
                    scorecard={scorecard}
                    user={user}
                    circlePing={circlePing}
                    onOpenAuth={() => setAuthOpen(true)}
                    onNotify={(title, body) => pushToast({ kind: 'info', title, body })}
                  />
                )}
                {activeTab === 'ask' && <AskAiPanel matchId={DEMO_MATCH_ID} />}
                {activeTab === 'scorecard' && <ScorecardPanel scorecard={scorecard} />}
                {activeTab === 'squads' && <SquadsPanel scorecard={scorecard} />}
                {activeTab === 'admin' && user?.role === 'admin' && (
                  <AdminPanel matchId={DEMO_MATCH_ID} />
                )}
              </div>

              {/* Right Rail */}
              <aside className="hidden lg:block lg:col-span-4 space-y-5">
                {activeTab !== 'predict' && (
                  <PredictPanel
                    matchId={DEMO_MATCH_ID}
                    scorecard={scorecard}
                    leaderboard={leaderboard}
                    user={user}
                    predictionVersion={predictionVersion}
                    onOpenAuth={() => setAuthOpen(true)}
                    onNotify={(title, body) => pushToast({ kind: 'prediction', title, body })}
                  />
                )}
                {activeTab !== 'chat' && (
                  <ChatPanel
                    matchId={DEMO_MATCH_ID}
                    messages={chat}
                    user={user}
                    onOpenAuth={() => setAuthOpen(true)}
                    onMessageAccepted={(msg) =>
                      setChat((prev) =>
                        prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]
                      )
                    }
                  />
                )}
                {activeTab === 'predict' && <AskAiPanel matchId={DEMO_MATCH_ID} />}
              </aside>
            </div>
          </div>
        ) : null}
      </main>

      {/* Mobile Floating Dock */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-3 left-3 right-3 z-40"
      >
        <div className="mx-auto max-w-md kb-dock rounded-2xl p-1.5 flex items-center justify-between gap-1">
          {tabs.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={selected ? 'page' : undefined}
                onClick={() => setActiveTab(tab.id)}
                className={`flex flex-1 flex-col items-center justify-center gap-1 rounded-xl py-2 px-1 text-[9px] font-semibold transition cursor-pointer ${
                  selected
                    ? 'bg-[var(--kb-indigo-soft)] text-[var(--kb-indigo)]'
                    : 'text-[var(--kb-text-muted)] hover:text-[var(--kb-text)]'
                }`}
              >
                {tab.icon}
                <span className="leading-none truncate max-w-full">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={(authedUser) => {
          setUser(authedUser);
          pushToast({
            kind: 'info',
            title: `Welcome, ${authedUser.name}`,
            body: `Signed in with ${authedUser.role} access.`,
          });
        }}
      />
    </div>
  );
};
