import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  LogOut,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { api, ApiError } from '../../services/api';
import type { Scorecard, SocialCircle, SocialCircleMessage, User } from '../../types';
import { formatTimeAgo } from '../../utils';

interface SocialPanelProps {
  matchId: string;
  scorecard: Scorecard;
  user: User | null;
  circlePing: { circleId: string; ts: number } | null;
  onOpenAuth: () => void;
  onNotify: (title: string, body: string) => void;
}

export const SocialPanel: React.FC<SocialPanelProps> = ({
  matchId,
  scorecard,
  user,
  circlePing,
  onOpenAuth,
  onNotify,
}) => {
  const [circles, setCircles] = useState<SocialCircle[]>([]);
  const [activeCircleId, setActiveCircleId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SocialCircleMessage[]>([]);
  const [newName, setNewName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [chatText, setChatText] = useState('');
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const activeCircle = circles.find((c) => c.id === activeCircleId) || null;

  const loadCircles = useCallback(async () => {
    if (!user) {
      setCircles([]);
      setActiveCircleId(null);
      setMessages([]);
      return;
    }
    try {
      const res = await api.getCircles(matchId);
      setCircles(res.circles);
      setActiveCircleId((prev) => {
        if (prev && res.circles.some((c) => c.id === prev)) return prev;
        return res.circles[0]?.id ?? null;
      });
    } catch {
      // ignore transient errors
    }
  }, [matchId, user]);

  const loadMessages = useCallback(
    async (circleId: string) => {
      if (!user) return;
      try {
        const res = await api.getCircleMessages(matchId, circleId, 60);
        setMessages(res.messages);
      } catch {
        setMessages([]);
      }
    },
    [matchId, user]
  );

  useEffect(() => {
    void loadCircles();
  }, [loadCircles]);

  useEffect(() => {
    if (activeCircleId && user) {
      void loadMessages(activeCircleId);
    } else {
      setMessages([]);
    }
  }, [activeCircleId, user, loadMessages]);

  // Instant realtime refresh when WS emits privacy-safe circle_ping
  useEffect(() => {
    if (!circlePing || !user) return;
    void loadCircles();
    if (circlePing.circleId === activeCircleId) {
      void loadMessages(circlePing.circleId);
    }
  }, [circlePing, user, activeCircleId, loadCircles, loadMessages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    const clean = newName.trim();
    if (clean.length < 2) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.createCircle(matchId, clean);
      setNewName('');
      setCircles((prev) => [res.circle, ...prev]);
      setActiveCircleId(res.circle.id);
      setMessages([]);
      setFeedback({
        kind: 'ok',
        text: `Circle "${res.circle.name}" created! Share code ${res.circle.inviteCode} with friends.`,
      });
      onNotify('Circle Created', `Invite code: ${res.circle.inviteCode}`);
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Could not create circle.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    const clean = joinCode.trim().toUpperCase();
    if (!clean) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.joinCircle(matchId, clean);
      setJoinCode('');
      await loadCircles();
      setActiveCircleId(res.circle.id);
      setFeedback({
        kind: 'ok',
        text: res.alreadyMember
          ? `Already in "${res.circle.name}".`
          : `Joined "${res.circle.name}"!`,
      });
      onNotify('Joined Circle', `${res.circle.name} (${res.circle.memberCount} friends)`);
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to join circle.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCircle || !chatText.trim() || sending) return;
    setSending(true);
    setChatError(null);
    try {
      const res = await api.postCircleMessage(matchId, activeCircle.id, chatText.trim());
      setChatText('');
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
      void loadCircles();
    } catch (err) {
      setChatError(err instanceof ApiError ? err.message : 'Could not send message.');
    } finally {
      setSending(false);
    }
  };

  const handleLeave = async (circle: SocialCircle) => {
    try {
      await api.leaveCircle(matchId, circle.id);
      setFeedback({ kind: 'ok', text: `Left "${circle.name}".` });
      await loadCircles();
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Could not leave circle.',
      });
    }
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      // clipboard blocked
    }
  };

  if (!user) {
    return (
      <div className="rounded-2xl kb-card p-8 text-center space-y-4">
        <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#6366F1] to-[#4338CA] text-white shadow-[0_12px_28px_-8px_rgba(79,70,229,0.55)]">
          <Users className="h-6 w-6" />
        </span>
        <div>
          <h2 className="text-lg font-extrabold text-[var(--kb-text)]">
            Private Watch-Party Social Circles
          </h2>
          <p className="mt-1.5 max-w-md mx-auto text-xs sm:text-sm text-[var(--kb-text-secondary)] leading-relaxed">
            Create a private circle for 5–12 friends, share a 6-character invite code, and chat
            live while watching every ball together.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAuth}
          className="inline-flex items-center gap-2 rounded-xl kb-btn-primary px-6 py-2.5 text-xs sm:text-sm font-semibold cursor-pointer"
        >
          Sign in to create or join a circle
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Create & Join Controls */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <form onSubmit={handleCreate} className="rounded-2xl kb-card p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--kb-text)]">
            <Plus className="h-4 w-4 text-[var(--kb-indigo)]" />
            Create a Social Circle
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Hostel Squad"
              maxLength={40}
              className="flex-1 rounded-xl kb-input px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={busy || newName.trim().length < 2}
              className="rounded-xl kb-btn-primary px-4 py-2 text-xs font-semibold disabled:opacity-40 cursor-pointer shrink-0"
            >
              Create
            </button>
          </div>
        </form>

        <form onSubmit={handleJoin} className="rounded-2xl kb-card p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--kb-text)]">
            <UserPlus className="h-4 w-4 text-[var(--kb-emerald)]" />
            Join with Invite Code
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="e.g. K7M9P2"
              maxLength={10}
              className="flex-1 rounded-xl kb-input px-3 py-2 text-xs font-mono-num uppercase tracking-wider"
            />
            <button
              type="submit"
              disabled={busy || joinCode.trim().length < 4}
              className="rounded-xl kb-btn-primary px-4 py-2 text-xs font-semibold disabled:opacity-40 cursor-pointer shrink-0"
            >
              Join
            </button>
          </div>
        </form>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
            feedback.kind === 'ok'
              ? 'border-emerald-400/35 bg-[var(--kb-emerald-soft)] text-[var(--kb-emerald)]'
              : 'border-rose-400/35 bg-[var(--kb-crimson-soft)] text-[var(--kb-crimson)]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Circles List + Active Circle Chat */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        {/* Circle Switcher */}
        <div className="md:col-span-4 rounded-2xl kb-card overflow-hidden">
          <div className="border-b border-[var(--kb-border)] px-4 py-3 flex items-center justify-between">
            <span className="text-xs font-bold text-[var(--kb-text)] flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-[var(--kb-indigo)]" />
              Your Circles
            </span>
            <span className="font-mono-num text-[10px] text-[var(--kb-text-muted)]">
              {circles.length}
            </span>
          </div>

          {circles.length === 0 ? (
            <div className="p-5 text-center text-xs text-[var(--kb-text-muted)]">
              Create your first circle or paste a friend&apos;s invite code above.
            </div>
          ) : (
            <ul className="divide-y divide-[var(--kb-border)]">
              {circles.map((circle) => {
                const selected = circle.id === activeCircleId;
                return (
                  <li key={circle.id}>
                    <button
                      type="button"
                      onClick={() => setActiveCircleId(circle.id)}
                      className={`w-full text-left px-4 py-3 transition cursor-pointer ${
                        selected
                          ? 'bg-[var(--kb-indigo-soft)]'
                          : 'hover:bg-white/35 dark:hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[var(--kb-text)] truncate">
                          {circle.name}
                        </span>
                        <span className="font-mono-num text-[10px] font-semibold text-[var(--kb-indigo)] shrink-0">
                          {circle.memberCount}/{circle.maxMembers}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[10.5px] text-[var(--kb-text-muted)]">
                        <span className="truncate">
                          {circle.lastMessage
                            ? `${circle.lastMessage.userName}: ${circle.lastMessage.text}`
                            : `Code: ${circle.inviteCode}`}
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Active Circle Private Chat */}
        <div className="md:col-span-8 rounded-2xl kb-card flex flex-col h-[460px] overflow-hidden">
          {!activeCircle ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-xs text-[var(--kb-text-muted)] gap-2">
              <Users className="h-7 w-7 opacity-40" />
              Select or create a Social Circle to start chatting with friends.
            </div>
          ) : (
            <>
              {/* Circle Header + Invite Code + Live Score Mini-Badge */}
              <div className="border-b border-[var(--kb-border)] px-4 py-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[var(--kb-text)] truncate">
                      {activeCircle.name}
                    </h3>
                    <div className="flex items-center gap-2 text-[10.5px] text-[var(--kb-text-muted)] mt-0.5">
                      <span className="font-mono-num font-semibold text-[var(--kb-indigo)]">
                        {scorecard.innings[scorecard.activeInnings - 1]?.battingTeam.code}{' '}
                        {scorecard.runs}/{scorecard.wickets} ({scorecard.overs})
                      </span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1 text-[var(--kb-emerald)] font-semibold">
                        <ShieldCheck className="h-3 w-3" /> Private
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void copyCode(activeCircle.inviteCode)}
                      className="inline-flex items-center gap-1.5 rounded-lg kb-pill-indigo px-2.5 py-1 text-[10.5px] font-mono-num font-bold cursor-pointer"
                      title="Copy invite code to share with friends"
                    >
                      {copiedCode === activeCircle.inviteCode ? (
                        <>
                          <Check className="h-3 w-3" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" /> {activeCircle.inviteCode}
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleLeave(activeCircle)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg kb-icon-btn text-[var(--kb-text-muted)] hover:!text-[var(--kb-crimson)] cursor-pointer"
                      title="Leave circle"
                      aria-label="Leave circle"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Member Avatar Chips */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {activeCircle.members.map((m) => (
                    <span
                      key={m.id}
                      className="inline-flex items-center gap-1 rounded-full kb-glass-pill px-2 py-0.5 text-[10px] font-medium text-[var(--kb-text-secondary)]"
                    >
                      <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#4338CA] dark:bg-[#6366F1] text-[8.5px] font-bold text-white uppercase">
                        {m.name.slice(0, 1)}
                      </span>
                      {m.name}
                    </span>
                  ))}
                </div>
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5" aria-live="polite">
                {messages.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-center text-xs text-[var(--kb-text-muted)] px-6">
                    Share code <strong className="mx-1 text-[var(--kb-indigo)] font-mono-num">{activeCircle.inviteCode}</strong> with 5–6 friends and start the watch party!
                  </div>
                ) : (
                  messages.map((m) => {
                    const isMine = m.userId === user.id;
                    return (
                      <div
                        key={m.id}
                        className={`rounded-xl px-3.5 py-2.5 text-xs ${
                          isMine
                            ? 'bg-[var(--kb-indigo-soft)] border border-[var(--kb-indigo-border)] ml-8'
                            : 'kb-soft-tile mr-8'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <span className="font-bold text-[var(--kb-indigo)]">
                            {isMine ? 'You' : `@${m.userName}`}
                          </span>
                          <span className="text-[10px] text-[var(--kb-text-muted)]">
                            {formatTimeAgo(m.createdAt)}
                          </span>
                        </div>
                        <p className="text-[var(--kb-text-secondary)] leading-relaxed break-words">
                          {m.text}
                        </p>
                      </div>
                    );
                  })
                )}
                <div ref={endRef} />
              </div>

              {chatError && (
                <div
                  role="alert"
                  className="mx-3.5 mb-2 flex items-start gap-2 rounded-xl border border-rose-400/35 bg-[var(--kb-crimson-soft)] px-3 py-2 text-xs font-medium text-[var(--kb-crimson)]"
                >
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>{chatError}</span>
                </div>
              )}

              <form
                onSubmit={handleSend}
                className="border-t border-[var(--kb-border)] p-3 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder={`Message ${activeCircle.name}…`}
                  maxLength={320}
                  className="flex-1 rounded-xl kb-input px-3.5 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={sending || !chatText.trim()}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl kb-btn-primary disabled:opacity-35 cursor-pointer"
                  aria-label="Send circle message"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
