import React, { useRef, useState } from 'react';
import { Ban, Mic, MicOff, Send, ShieldCheck, Sparkles } from 'lucide-react';
import { api, ApiError } from '../api';

interface AskAiPanelProps {
  matchId: string;
}

interface QaItem {
  id: string;
  question: string;
  answer: string;
  refused: boolean;
  mode: string;
  sources: string[];
}

const QUICK_PROMPTS = [
  'Who is the top scorer?',
  'Who is the best bowler?',
  'What is the current run rate?',
  'How many sixes and fours so far?',
  'Last 6 balls summary?',
  'What is the weather tomorrow?',
];

export const AskAiPanel: React.FC<AskAiPanelProps> = ({ matchId }) => {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [history, setHistory] = useState<QaItem[]>([]);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  const ask = async (q: string) => {
    const clean = q.trim();
    if (!clean || loading) return;
    setLoading(true);
    setQuestion('');
    setVoiceNote(null);

    try {
      const res = await api.askMatch(matchId, clean);
      setHistory((prev) => [
        {
          id: `${Date.now()}`,
          question: clean,
          answer: res.answer,
          refused: res.refused,
          mode: res.mode,
          sources: res.sources || [],
        },
        ...prev,
      ]);
    } catch (err) {
      setHistory((prev) => [
        {
          id: `${Date.now()}`,
          question: clean,
          answer: err instanceof ApiError ? err.message : 'Unable to reach AI analyst.',
          refused: true,
          mode: 'error',
          sources: [],
        },
        ...prev,
      ]);
    } finally {
      setLoading(false);
    }
  };

  const toggleVoice = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };

    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceNote('Voice recognition is unavailable in this browser.');
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'en-IN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = event.results[0]?.[0]?.transcript || '';
        if (transcript) {
          setQuestion(transcript);
          void ask(transcript);
        }
      };
      rec.onerror = () => {
        setVoiceNote('Could not capture audio. Check microphone permissions.');
        setListening(false);
      };
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      setListening(true);
      setVoiceNote('Listening…');
      rec.start();
    } catch {
      setVoiceNote('Voice recognition could not start.');
      setListening(false);
    }
  };

  return (
    <div className="rounded-2xl kb-card p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--kb-indigo-soft)] border border-[var(--kb-indigo-border)] text-[var(--kb-indigo)]">
            <Sparkles className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-[var(--kb-text)]">Ask the Match Analyst</h2>
            <p className="text-xs text-[var(--kb-text-muted)] mt-0.5">
              Grounded strictly in recorded ball-by-ball statistics — never invents numbers.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--kb-emerald-soft)] border border-[#10B981]/30 px-2.5 py-0.5 text-[10px] font-bold text-[var(--kb-emerald)] shrink-0">
          <ShieldCheck className="h-3 w-3" />
          Verified
        </span>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(question);
        }}
        className="flex items-center gap-2"
      >
        <label htmlFor="ask-ai-input" className="sr-only">
          Ask a question about the match
        </label>
        <input
          id="ask-ai-input"
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask e.g. Who is the top scorer?"
          className="flex-1 rounded-xl border border-[var(--kb-border)] bg-[var(--kb-surface-muted)] px-3.5 py-2.5 text-xs sm:text-[13px] text-[var(--kb-text)] placeholder:text-[var(--kb-text-muted)] focus:border-[#4F46E5] focus:outline-none"
        />
        <button
          type="button"
          onClick={toggleVoice}
          className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition cursor-pointer ${
            listening
              ? 'bg-[#BE123C] border-[#BE123C] text-white animate-pulse'
              : 'border-[var(--kb-border)] bg-[var(--kb-surface-muted)] text-[var(--kb-text-secondary)] hover:border-[#4F46E5] hover:text-[var(--kb-indigo)]'
          }`}
          aria-label={listening ? 'Stop voice question' : 'Ask with voice'}
          title="Voice ask (Web Speech API)"
        >
          {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="inline-flex h-10 px-4 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#4338CA] dark:bg-[#6366F1] text-xs font-semibold text-white hover:bg-[#3730A3] disabled:opacity-35 transition cursor-pointer"
        >
          <Send className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{loading ? '…' : 'Ask'}</span>
        </button>
      </form>

      {voiceNote && <p className="text-[11px] font-semibold text-[var(--kb-indigo)]">{voiceNote}</p>}

      <div className="flex flex-wrap gap-1.5">
        {QUICK_PROMPTS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => void ask(p)}
            className="rounded-full border border-[var(--kb-border)] bg-[var(--kb-surface-muted)] px-3 py-1 text-[11px] font-medium text-[var(--kb-text-secondary)] hover:border-[var(--kb-indigo-border)] hover:text-[var(--kb-indigo)] hover:bg-[var(--kb-indigo-soft)] transition cursor-pointer"
          >
            {p}
          </button>
        ))}
      </div>

      <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
        {history.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--kb-border-strong)] px-4 py-6 text-center text-xs text-[var(--kb-text-muted)]">
            Tap any quick prompt or use the microphone. Try asking about tomorrow&apos;s weather to see the anti-hallucination guardrail refuse it!
          </div>
        ) : (
          history.map((item) => (
            <div
              key={item.id}
              className={`rounded-xl border p-3.5 ${
                item.refused
                  ? 'border-[var(--kb-gold-fill)]/40 bg-[var(--kb-gold-soft)]'
                  : 'border-[var(--kb-border)] bg-[var(--kb-surface-muted)]'
              }`}
            >
              <div className="text-xs font-bold text-[var(--kb-text)] mb-1">{item.question}</div>
              <p className="text-[13px] text-[var(--kb-text-secondary)] leading-relaxed flex items-start gap-2">
                {item.refused && (
                  <Ban className="h-4 w-4 shrink-0 text-[var(--kb-gold)] mt-0.5" aria-label="Refused" />
                )}
                <span>{item.answer}</span>
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px]">
                <span className="rounded-full kb-pill-indigo px-2 py-0.5 font-semibold">
                  {item.mode}
                </span>
                {item.refused && (
                  <span className="rounded-full bg-white/70 dark:bg-black/20 px-2 py-0.5 font-semibold text-[var(--kb-gold)]">
                    Guardrail Refusal
                  </span>
                )}
                {item.sources.slice(0, 2).map((s) => (
                  <span key={s} className="font-mono-num text-[var(--kb-text-muted)]">
                    {s}
                  </span>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
