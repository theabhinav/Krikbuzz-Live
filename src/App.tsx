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
          title: `Over ${payload.over} settled • +${mine.points} pts`,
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
        ? 'You will receive alerts whenever a wicket falls.'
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
    if (toast.kind === 'wicket') return 'border-[#9E222B] bg-[#9E222B] text-white';
    if (toast.kind === 'boundary') return 'border-[#B08D3B] bg-[#0B3D2E] text-[#F6F3EC]';
    if (toast.kind === 'prediction') return 'border-[#0B3D2E] bg-white text-[#0B3D2E]';
    return 'border-[#DFD8C8] bg-white text-[#112240]';
  };

  return (
    <div className="min-h-screen heritage-bg text-[#112240] flex flex-col">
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

      {connection === 'offline' && (
        <div
          role="status"
          className="border-b border-[#B08D3B]/35 bg-[#FCF8EE] px-4 py-2 text-center text-xs font-medium text-[#7A5D1A] flex items-center justify-center gap-2"
        >
          <WifiOff className="h-3.5 w-3.5" />
          Offline — showing cached scorecard. Missed deliveries replay automatically on reconnect.
        </div>
      )}

      {toast && (
        <div
          role="status"
          aria-live="assertive"
          className="fixed top-20 right-4 sm:right-6 z-50 w-[calc(100%-32px)] max-w-sm"
        >
          <div
            className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3.5 shadow-xl animate-ball-pop ${renderToastStyle()}`}
          >
            <div className="min-w-0">
              <div className="font-serif-display text-sm font-bold leading-snug">
                {toast.title}
              </div>
              <div className="text-xs opacity-90 mt-0.5">{toast.body}</div>
            </div>
            <button
              type="button"
              onClick={clearToast}
              className="rounded-full p-1 hover:bg-black/10 cursor-pointer shrink-0"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      <main className="mx-auto w-full max-w-[1300px] flex-1 px-4 sm:px-6 lg:px-10 py-6 sm:py-8 pb-24 lg:pb-12">
        {loading && !scorecard ? (
          <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading match centre">
            <div className="h-80 rounded-3xl bg-white border border-[#E4DED0]" />
            <div className="h-10 rounded-xl bg-white border border-[#E4DED0]" />
            <div className="h-80 rounded-2xl bg-white border border-[#E4DED0]" />
          </div>
        ) : error && !scorecard ? (
          <div className="rounded-2xl paper-card border-[#9E222B]/35 p-8 text-center max-w-md mx-auto mt-12">
            <AlertTriangle className="h-7 w-7 text-[#9E222B] mx-auto mb-3" />
            <h2 className="font-serif-display text-lg font-bold text-[#112240] mb-1">
              Broadcast unavailable
            </h2>
            <p className="text-xs text-[#57534E] mb-5">{error}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-full bg-[#0B3D2E] px-5 py-2 text-xs font-semibold text-[#F6F3EC] cursor-pointer"
            >
              Reconnect
            </button>
          </div>
        ) : scorecard ? (
          <div className="space-y-6">
            <Scoreboard scorecard={scorecard} balls={balls} flash={lastFlash} />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-8 space-y-5">
                {/* Editorial Underline Tabs */}
                <nav
                  aria-label="Match Centre sections"
                  className="hidden lg:flex items-center gap-7 border-b border-[#DED7C7]"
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
                        className={`inline-flex items-center gap-2 pb-3 text-[12px] font-semibold uppercase tracking-[0.1em] border-b-2 transition cursor-pointer ${
                          selected
                            ? 'border-[#0B3D2E] text-[#0B3D2E]'
                            : 'border-transparent text-[#78716C] hover:text-[#112240]'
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

      {/* Mobile Editorial Floating Dock */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-3 left-3 right-3 z-40"
      >
        <div className="mx-auto max-w-md editorial-dock rounded-full p-1.5 flex items-center justify-between gap-1">
          {tabs.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={selected ? 'page' : undefined}
                onClick={() => setActiveTab(tab.id)}
                className={`flex flex-1 flex-col items-center justify-center gap-1 rounded-full py-2 px-1 text-[9px] font-semibold uppercase tracking-[0.06em] transition cursor-pointer ${
                  selected
                    ? 'bg-[#0B3D2E] text-[#F6F3EC]'
                    : 'text-[#78716C] hover:text-[#112240]'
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
            body: `Signed in with ${authedUser.role} privileges.`,
          });
        }}
      />
    </div>
  );
};
