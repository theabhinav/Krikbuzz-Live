import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart2,
  MessageSquare,
  Shield,
  Sparkles,
  Target,
  WifiOff,
  X,
  AlertTriangle,
} from 'lucide-react';
import { api, clearAuth, getStoredUser } from './api';
import type { ActiveTab, User } from './types';
import { useMatchStream } from './useMatchStream';
import {
  playToneCue,
  requestWicketNotifications,
  sendWicketPushNotification,
} from './utils';
import { Header } from './components/Header';
import { Scoreboard } from './components/Scoreboard';
import { LiveFeed } from './components/LiveFeed';
import { PredictPanel } from './components/PredictPanel';
import { ChatPanel } from './components/ChatPanel';
import { AskAiPanel } from './components/AskAiPanel';
import { ScorecardPanel } from './components/ScorecardPanel';
import { AdminPanel } from './components/AdminPanel';
import { AuthModal } from './components/AuthModal';

const DEMO_MATCH_ID = 'demo';

export const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(() => getStoredUser());
  const [activeTab, setActiveTab] = useState<ActiveTab>('live');
  const [authOpen, setAuthOpen] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(
    () => typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted'
  );
  const [soundEnabled, setSoundEnabled] = useState(false);

  // Verify stored token silently on boot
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
          `WICKET! ${ball.dismissedBatter || ball.batter}`,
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
          title: `Over ${payload.over} Scored: +${mine.points} pts`,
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
        ? 'You will receive push notifications whenever a wicket falls.'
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
    { id: 'predict', label: 'Predict', icon: <Target className="h-3.5 w-3.5" /> },
    { id: 'chat', label: 'Chat', icon: <MessageSquare className="h-3.5 w-3.5" /> },
    { id: 'ask', label: 'Ask AI', icon: <Sparkles className="h-3.5 w-3.5" /> },
    { id: 'scorecard', label: 'Scorecard', icon: <BarChart2 className="h-3.5 w-3.5" /> },
    ...(user?.role === 'admin'
      ? [{ id: 'admin' as ActiveTab, label: 'Admin', icon: <Shield className="h-3.5 w-3.5" /> }]
      : []),
  ];

  const renderToastStyle = () => {
    if (!toast) return '';
    if (toast.kind === 'wicket') return 'border-[#EF4444]/60 bg-[#EF4444]/20 text-white';
    if (toast.kind === 'boundary') return 'border-[#F59E0B]/60 bg-[#F59E0B]/20 text-[#FEF3C7]';
    if (toast.kind === 'prediction') return 'border-[#10B981]/60 bg-[#10B981]/20 text-[#ECFDF5]';
    if (toast.kind === 'summary') return 'border-[#F59E0B]/60 bg-[#111827] text-[#FDE68A]';
    return 'border-[#10B981]/40 bg-[#111827] text-slate-100';
  };

  return (
    <div className="min-h-screen bg-[#090D16] text-slate-100 flex flex-col">
      <Header
        viewerCount={viewerCount}
        connection={connection}
        replayedCount={replayedCount}
        user={user}
        notificationsEnabled={notificationsEnabled}
        soundEnabled={soundEnabled}
        instanceId={instanceId}
        onToggleNotifications={handleToggleNotifications}
        onToggleSound={() => setSoundEnabled((v) => !v)}
        onOpenAuth={() => setAuthOpen(true)}
        onLogout={handleLogout}
        onSimulateReconnect={simulateDropAndCatchUp}
      />

      {/* Offline Banner (Bonus PWA) */}
      {connection === 'offline' && (
        <div
          role="status"
          className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-2 text-center text-xs font-medium text-amber-200 flex items-center justify-center gap-2"
        >
          <WifiOff className="h-3.5 w-3.5" />
          Offline mode — displaying your last cached scorecard. Will replay missed balls when back online.
        </div>
      )}

      {/* Floating Live Toast */}
      {toast && (
        <div
          role="status"
          aria-live="assertive"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-24px)] max-w-md"
        >
          <div
            className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 shadow-2xl backdrop-blur-md animate-ball-pop ${renderToastStyle()}`}
          >
            <div className="min-w-0">
              <div className="font-display text-sm font-bold leading-snug">{toast.title}</div>
              <div className="text-xs opacity-90 mt-0.5">{toast.body}</div>
            </div>
            <button
              type="button"
              onClick={clearToast}
              className="rounded-lg p-1 hover:bg-white/10 cursor-pointer shrink-0"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-3 sm:px-5 lg:px-8 py-4 sm:py-6 pb-20 lg:pb-8">
        {loading && !scorecard ? (
          <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading match centre">
            <div className="h-56 rounded-2xl bg-[#111827] border border-[#1F2937]" />
            <div className="h-12 rounded-xl bg-[#111827] border border-[#1F2937]" />
            <div className="h-80 rounded-2xl bg-[#111827] border border-[#1F2937]" />
          </div>
        ) : error && !scorecard ? (
          <div className="rounded-2xl border border-red-500/40 bg-red-500/10 p-6 text-center max-w-md mx-auto mt-10">
            <AlertTriangle className="h-8 w-8 text-red-400 mx-auto mb-2" />
            <h2 className="font-display text-lg font-bold text-white mb-1">
              Match feed unavailable
            </h2>
            <p className="text-sm text-red-200 mb-4">{error}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-xl bg-[#10B981] px-4 py-2 text-xs font-bold text-[#090D16] cursor-pointer"
            >
              Retry Connection
            </button>
          </div>
        ) : scorecard ? (
          <div className="space-y-4">
            {/* Hero Live Scoreboard */}
            <Scoreboard scorecard={scorecard} flash={lastFlash} />

            {/* Desktop 12-col Split / Mobile Segmented Tabs */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Primary Match Column */}
              <div className="lg:col-span-8 space-y-4">
                <nav
                  aria-label="Match Centre sections"
                  className="flex items-center gap-1 overflow-x-auto no-scrollbar rounded-xl bg-[#111827] border border-[#1F2937] p-1"
                  role="tablist"
                >
                  {tabs.map((tab) => {
                    const selected = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        role="tab"
                        aria-selected={selected}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`inline-flex flex-1 min-w-[78px] items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                          selected
                            ? 'bg-[#10B981] text-[#090D16] shadow-sm'
                            : 'text-slate-400 hover:text-white hover:bg-white/[0.04]'
                        }`}
                      >
                        {tab.icon}
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </nav>

                <div>
                  {activeTab === 'live' && <LiveFeed balls={balls} summaries={summaries} />}
                  {activeTab === 'predict' && (
                    <PredictPanel
                      matchId={DEMO_MATCH_ID}
                      scorecard={scorecard}
                      leaderboard={leaderboard}
                      user={user}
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
                  {activeTab === 'ask' && <AskAiPanel matchId={DEMO_MATCH_ID} />}
                  {activeTab === 'scorecard' && <ScorecardPanel scorecard={scorecard} />}
                  {activeTab === 'admin' && user?.role === 'admin' && (
                    <AdminPanel matchId={DEMO_MATCH_ID} />
                  )}
                </div>
              </div>

              {/* Desktop Persistent Right Rail (Predict Mini + Live Chat) */}
              <aside className="hidden lg:block lg:col-span-4 space-y-4">
                {activeTab !== 'predict' && (
                  <PredictPanel
                    matchId={DEMO_MATCH_ID}
                    scorecard={scorecard}
                    leaderboard={leaderboard}
                    user={user}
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

      {/* Mobile Floating Mini Prediction Pill */}
      {scorecard && activeTab === 'live' && scorecard.predictionTarget.open && (
        <div className="lg:hidden fixed bottom-3 left-3 right-3 z-30">
          <button
            type="button"
            onClick={() => setActiveTab('predict')}
            className="w-full glass-bar border border-[#10B981]/45 rounded-2xl px-4 py-2.5 shadow-2xl flex items-center justify-between gap-2 text-left cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#10B981]/20 text-[#4edea3]">
                <Target className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="font-display text-xs font-bold text-white truncate">
                  Predict Over {scorecard.predictionTarget.over}
                </div>
                <div className="text-[10px] text-[#4edea3]">
                  0–5 • 6–10 • 11+ ({scorecard.predictionTarget.ballsLeftInCurrentOver} balls left)
                </div>
              </div>
            </div>
            <span className="rounded-lg bg-[#10B981] px-2.5 py-1 text-[11px] font-bold text-[#090D16] shrink-0">
              Pick
            </span>
          </button>
        </div>
      )}

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={(authedUser) => {
          setUser(authedUser);
          pushToast({
            kind: 'info',
            title: `Welcome, ${authedUser.name}!`,
            body: `Signed in with role: ${authedUser.role}`,
          });
        }}
      />
    </div>
  );
};
