import React, { useEffect, useRef, useState } from 'react';
import { Send, ShieldAlert, ShieldCheck } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import type { ChatMessage, User } from '../../types';
import { formatTimeAgo } from '../../utils';

interface ChatPanelProps {
  matchId: string;
  messages: ChatMessage[];
  user: User | null;
  onOpenAuth: () => void;
  onMessageAccepted?: (msg: ChatMessage) => void;
}

export const ChatPanel: React.FC<ChatPanelProps> = ({
  matchId,
  messages,
  user,
  onOpenAuth,
  onMessageAccepted,
}) => {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [remaining, setRemaining] = useState<number>(5);
  const [errorBanner, setErrorBanner] = useState<{ kind: 'mod' | 'rate' | 'err'; text: string } | null>(null);
  const sentTimestampsRef = useRef<number[]>([]);
  const refillTimerRef = useRef<number | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const syncRemainingWindow = () => {
    if (refillTimerRef.current) {
      window.clearTimeout(refillTimerRef.current);
      refillTimerRef.current = null;
    }
    const now = Date.now();
    sentTimestampsRef.current = sentTimestampsRef.current.filter((t) => now - t < 10_000);
    setRemaining(Math.max(0, 5 - sentTimestampsRef.current.length));
    if (sentTimestampsRef.current.length > 0) {
      const oldest = sentTimestampsRef.current[0];
      const waitMs = Math.max(100, 10_050 - (now - oldest));
      refillTimerRef.current = window.setTimeout(syncRemainingWindow, waitMs);
    }
  };

  useEffect(() => {
    return () => {
      if (refillTimerRef.current) window.clearTimeout(refillTimerRef.current);
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    const clean = text.trim();
    if (!clean) return;
    setSending(true);
    setErrorBanner(null);

    try {
      const res = await api.postChat(matchId, clean);
      setText('');
      sentTimestampsRef.current = [...sentTimestampsRef.current, Date.now()];
      syncRemainingWindow();
      setRemaining(res.rateLimitRemaining);
      onMessageAccepted?.(res.message);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 422) {
          setErrorBanner({ kind: 'mod', text: `Blocked by AI moderation (422): ${err.message}` });
        } else if (err.status === 429) {
          setErrorBanner({ kind: 'rate', text: err.message });
        } else {
          setErrorBanner({ kind: 'err', text: err.message });
        }
      } else {
        setErrorBanner({ kind: 'err', text: 'Unable to post message.' });
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="rounded-2xl kb-card flex flex-col h-[480px] sm:h-[500px] overflow-hidden">
      <div className="flex items-center justify-between border-b border-[var(--kb-border)] px-5 py-3.5">
        <h2 className="text-sm font-bold text-[var(--kb-text)]">Supporters Lounge</h2>
        <span
          className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--kb-emerald)]"
          title="AI moderation active • 5 messages per 10 seconds"
        >
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          AI Moderated • 5/10s
        </span>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-2.5" aria-live="polite">
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center text-xs text-[var(--kb-text-muted)] px-6">
            The lounge is quiet — drop your first reaction!
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className="rounded-xl kb-soft-tile px-3.5 py-2.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2 mb-0.5">
                <span className="font-bold text-[var(--kb-indigo)] flex items-center gap-1.5">
                  @{m.userName}
                  {m.userRole === 'admin' && (
                    <span className="rounded bg-[var(--kb-gold-soft)] px-1.5 py-0.2 text-[9px] font-bold uppercase text-[var(--kb-gold)]">
                      Mod
                    </span>
                  )}
                </span>
                <span className="text-[10px] text-[var(--kb-text-muted)]">
                  {formatTimeAgo(m.createdAt)}
                </span>
              </div>
              <p className="text-[var(--kb-text-secondary)] leading-relaxed break-words">
                {m.text}
              </p>
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>

      {errorBanner && (
        <div
          role="alert"
          className={`mx-3.5 mb-2 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
            errorBanner.kind === 'mod'
              ? 'border-[#BE123C]/35 bg-[var(--kb-crimson-soft)] text-[var(--kb-crimson)]'
              : 'border-[var(--kb-gold-fill)]/40 bg-[var(--kb-gold-soft)] text-[var(--kb-gold)]'
          }`}
        >
          <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{errorBanner.text}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="border-t border-[var(--kb-border)] p-3">
        {user ? (
          <div className="flex items-center gap-2">
            <label htmlFor="fan-chat-input" className="sr-only">
              Fan chat message
            </label>
            <input
              id="fan-chat-input"
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={
                remaining < 5
                  ? `Drop a reaction (${remaining}/5 left in 10s)…`
                  : 'Drop a reaction…'
              }
              maxLength={320}
              className="flex-1 rounded-xl kb-input px-3.5 py-2 text-xs placeholder:text-[var(--kb-text-muted)]"
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl kb-btn-primary disabled:opacity-35 cursor-pointer"
              aria-label="Send message"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenAuth}
            className="w-full rounded-xl kb-btn-primary py-2.5 text-xs font-semibold cursor-pointer"
          >
            Sign in to join the Supporters Lounge
          </button>
        )}
      </form>
    </div>
  );
};
