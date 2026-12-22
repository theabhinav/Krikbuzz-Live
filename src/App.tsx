import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart2,
  MessageSquare,
  Shield,
  Sparkles,
  Target,
  WifiOff,
  X,
} from 'lucide-react';
import { api, clearAuth, getStoredUser } from './api';
import type { ActiveTab, User } from './types';
import { useMatchStream } from './useMatchStream';
import { useTheme } from './useTheme';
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
    { id: 'ask', label: 'Analyst', icon: <Sparkles className="h-3.5 w-3.5" /> },
    { id: 'scorecard', label: 'Scorecard', icon: <BarChart2 className="h-3.5 w-3.5" /> },
    ...(user?.role === 'admin'
      ? [{ id: 'admin' as ActiveTab, label: 'Director', icon: <Shield className="h-3.5 w-3.5" /> }]
      : []),
  ];

  const renderToastStyle = () => {
    if (!toast) return '';
    if (toast.kind === 'wicket') return 'border-[#BE123C] bg-[#BE123C] text-white';
    if (toast.kind === 'boundary') return 'border-[#4338CA] bg-[#4338CA] text-white';
    if (toast.kind === 'prediction') return 'border-[#10B981]/50 bg-[var(--kb-surface)] text-[var(--kb-emerald)]';
    return 'border-[var(--kb-border-strong)] bg-[var(--kb-surface)] text-[var(--kb-text)]';
  };

  return (
    <div className="min-h-screen kb-bg text-[var(--kb-text)] flex flex-col">
      <Header
        viewerCount={viewerCount}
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
          className="fixed top-20 right-4 sm:right-6 z-50 w-[calc(100%-32px)] max-w-sm"
        >
          <div
            className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 shadow-xl animate-ball-pop ${renderToastStyle()}`}
          >
            <div className="min-w-0">
              <div className="text-xs font-bold leading-snug">{toast.title}</div>
              <div className="text-[11px] opacity-90 mt-0.5">{toast.body}</div>
            </div>
            <button
              type="button"
              onClick={clearToast}
              className="rounded-md p-1 hover:bg-black/10 cursor-pointer shrink-0"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 sm:px-6 lg:px-8 py-5 sm:py-6 pb-24 lg:pb-10">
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

              {/* Right Rail */}
              <aside className="hidden lg:block lg:col-span-4 space-y-5">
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
