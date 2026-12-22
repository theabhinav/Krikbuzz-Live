import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, ShieldAlert, ShieldCheck } from 'lucide-react';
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
          setErrorBanner({ kind: 'mod', text: `Moderation (422): ${err.message}` });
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
    <div className="rounded-2xl paper-card flex flex-col h-[500px] sm:h-[520px] overflow-hidden">
      <div className="flex items-center justify-between border-b border-[#E4DED0] bg-[#FAF7F0] px-5 py-3">
        <h2 className="font-serif-display text-sm font-bold text-[#112240]">
          Members Lounge
        </h2>
        <span
          className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#0B3D2E]"
          title="AI moderation active • 5 messages per 10 seconds"
        >
          <ShieldCheck className="h-3 w-3 text-[#B08D3B]" aria-hidden="true" />
          Moderated • 5/10s
        </span>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5" aria-live="polite">
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center font-serif-editorial italic text-[16px] text-[#78716C] px-6">
            The pavilion lounge awaits your commentary.
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="flex items-start gap-3">
              <span
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0B3D2E]/10 border border-[#0B3D2E]/20 text-[10px] font-bold text-[#0B3D2E] uppercase mt-0.5"
                aria-hidden="true"
              >
                {m.userName.slice(0, 1)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="text-xs font-semibold text-[#112240] flex items-center gap-1.5">
                    {m.userName}
                    {m.userRole === 'admin' && (
                      <span className="rounded bg-[#B08D3B]/20 px-1.5 py-0.2 text-[8px] font-bold uppercase tracking-wider text-[#8C6D23]">
                        Mod
                      </span>
                    )}
                  </span>
                  <span className="text-[10px] text-[#A8A29E]">{formatTimeAgo(m.createdAt)}</span>
                </div>
                <p className="text-[13px] text-[#334155] leading-relaxed break-words">{m.text}</p>
              </div>
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>

      {errorBanner && (
        <div
          role="alert"
          className={`mx-4 mb-2.5 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
            errorBanner.kind === 'mod'
              ? 'border-[#9E222B]/35 bg-[#9E222B]/[0.07] text-[#9E222B]'
              : 'border-[#B08D3B]/40 bg-[#B08D3B]/10 text-[#7A5D1A]'
          }`}
        >
          <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{errorBanner.text}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="border-t border-[#E4DED0] bg-[#FAF7F0] p-3.5">
        {user ? (
          <div className="flex items-center gap-2 rounded-full border border-[#D8D0BE] bg-white pl-4 pr-1.5 py-1 focus-within:border-[#0B3D2E] transition">
            <label htmlFor="fan-chat-input" className="sr-only">
              Fan chat message
            </label>
            <input
              id="fan-chat-input"
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={`Share a remark (${remaining} left)`}
              maxLength={320}
              className="flex-1 bg-transparent py-1.5 text-[13px] text-[#112240] placeholder:text-[#9CA3AF] focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0B3D2E] text-[#F6F3EC] hover:bg-[#14533F] disabled:opacity-30 transition cursor-pointer"
              aria-label="Send message"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenAuth}
            className="w-full rounded-full bg-[#0B3D2E] py-2.5 text-xs font-semibold tracking-wide text-[#F6F3EC] hover:bg-[#14533F] transition cursor-pointer"
          >
            Sign in to join the Members Lounge
          </button>
        )}
      </form>
    </div>
  );
};
