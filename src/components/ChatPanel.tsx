import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, ShieldAlert, ShieldCheck } from 'lucide-react';
import { api, ApiError } from '../api';
import type { ChatMessage, User } from '../types';
import { formatTimeAgo } from '../utils';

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
  const endRef = useRef<HTMLDivElement>(null);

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
        setErrorBanner({ kind: 'err', text: 'Failed to send message.' });
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="rounded-2xl bg-[#111827] border border-[#1F2937] flex flex-col h-[500px] sm:h-[540px] overflow-hidden">
      <div className="flex items-center justify-between border-b border-[#1F2937] px-4 py-3">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
          <h2 className="font-display text-sm font-semibold text-white">Live Fan Chat</h2>
        </div>
        <span
          className="inline-flex items-center gap-1 rounded-full bg-[#10B981]/12 border border-[#10B981]/30 px-2 py-0.5 text-[10px] font-semibold text-[#4edea3]"
          title="AI moderation active; rate limit 5 msgs / 10s"
        >
          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
          AI Moderated • 5/10s
        </span>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5" aria-live="polite">
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center text-xs text-slate-400">
            Stadium chat is quiet. Kick off the banter!
          </div>
        ) : (
          messages.map((m) => {
            const isMine = user?.id === m.userId;
            return (
              <div
                key={m.id}
                className={`rounded-xl px-3 py-2 text-xs border ${
                  isMine
                    ? 'bg-[#10B981]/12 border-[#10B981]/30 ml-6'
                    : 'bg-white/[0.03] border-[#1F2937] mr-4'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-0.5">
                  <span className="font-semibold text-white flex items-center gap-1.5">
                    {m.userName}
                    {m.userRole === 'admin' && (
                      <span className="rounded bg-[#F59E0B]/20 px-1 py-0.2 text-[9px] font-bold uppercase text-[#FBBF24]">
                        MOD
                      </span>
                    )}
                  </span>
                  <span className="text-[10px] text-slate-500">{formatTimeAgo(m.createdAt)}</span>
                </div>
                <p className="text-slate-200 leading-relaxed break-words">{m.text}</p>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {/* Error / Moderation Banner */}
      {errorBanner && (
        <div
          role="alert"
          className={`mx-3 mb-2 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
            errorBanner.kind === 'mod'
              ? 'border-red-500/50 bg-red-500/15 text-red-200'
              : 'border-[#F59E0B]/50 bg-[#F59E0B]/15 text-[#FDE68A]'
          }`}
        >
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{errorBanner.text}</span>
        </div>
      )}

      {/* Composer */}
      <form onSubmit={handleSubmit} className="border-t border-[#1F2937] p-3">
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
              placeholder={`Cheer live (${remaining} left in window)...`}
              maxLength={320}
              className="flex-1 rounded-xl border border-[#1F2937] bg-[#090D16] px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#10B981] focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#10B981] text-[#090D16] hover:bg-[#34D399] disabled:opacity-40 transition cursor-pointer"
              aria-label="Send chat message"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenAuth}
            className="w-full rounded-xl bg-[#10B981] py-2.5 text-xs font-bold text-[#090D16] hover:bg-[#34D399] transition cursor-pointer"
          >
            Sign in to join live fan chat
          </button>
        )}
      </form>
    </div>
  );
};
