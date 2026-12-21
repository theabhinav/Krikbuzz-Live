import React, { useRef, useState } from 'react';
import { Mic, MicOff, Send, Sparkles, ShieldCheck, Ban } from 'lucide-react';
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
      const msg = err instanceof ApiError ? err.message : 'Unable to reach AI analyst.';
      setHistory((prev) => [
        {
          id: `${Date.now()}`,
          question: clean,
          answer: msg,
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

  // Bonus: Voice "Ask the match" using Web Speech API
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
      setVoiceNote('Voice input is not supported in this browser — type your question below.');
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
      setVoiceNote('Listening... ask about scores, batters, or wickets.');
      rec.start();
    } catch {
      setVoiceNote('Voice recognition failed to start.');
      setListening(false);
    }
  };

  return (
    <div className="rounded-2xl bg-[#111827] border border-[#1F2937] p-4 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#4edea3]" aria-hidden="true" />
            Ask the Match (Grounded AI)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Answers strictly from stored ball-by-ball stats — never invents a number.
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#10B981]/12 border border-[#10B981]/30 px-2 py-0.5 text-[10px] font-semibold text-[#4edea3] shrink-0">
          <ShieldCheck className="h-3 w-3" />
          Verified
        </span>
      </div>

      {/* Input + Voice */}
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
          className="flex-1 rounded-xl border border-[#1F2937] bg-[#090D16] px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#10B981] focus:outline-none"
        />
        <button
          type="button"
          onClick={toggleVoice}
          className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition cursor-pointer ${
            listening
              ? 'bg-[#EF4444] border-red-400 text-white animate-pulse'
              : 'bg-white/[0.04] border-[#1F2937] text-slate-300 hover:text-white'
          }`}
          aria-label={listening ? 'Stop voice question' : 'Ask with voice'}
          title="Voice Ask (Web Speech API)"
        >
          {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="inline-flex h-10 px-3.5 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#10B981] text-xs font-bold text-[#090D16] hover:bg-[#34D399] disabled:opacity-40 transition cursor-pointer"
        >
          <Send className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{loading ? 'Thinking' : 'Ask'}</span>
        </button>
      </form>

      {voiceNote && (
        <p className="text-[11px] text-[#4edea3]">{voiceNote}</p>
      )}

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-1.5">
        {QUICK_PROMPTS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => void ask(p)}
            className="rounded-full border border-[#1F2937] bg-white/[0.03] px-2.5 py-1 text-[11px] text-slate-300 hover:border-[#10B981]/50 hover:text-white transition cursor-pointer"
          >
            {p}
          </button>
        ))}
      </div>

      {/* History */}
      <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
        {history.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#1F2937] px-4 py-6 text-center text-xs text-slate-400">
            Tap a quick prompt or use the mic to query live match records. Try asking about the weather to test our anti-hallucination guardrail!
          </div>
        ) : (
          history.map((item) => (
            <div
              key={item.id}
              className={`rounded-xl border p-3 ${
                item.refused
                  ? 'border-[#F59E0B]/40 bg-[#F59E0B]/8'
                  : 'border-[#1F2937] bg-white/[0.03]'
              }`}
            >
              <div className="text-xs font-semibold text-white mb-1">{item.question}</div>
              <p className="text-xs sm:text-[13px] text-slate-200 leading-relaxed flex items-start gap-2">
                {item.refused && (
                  <Ban className="h-4 w-4 shrink-0 text-[#FBBF24] mt-0.5" aria-label="Refused" />
                )}
                <span>{item.answer}</span>
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-slate-400">
                <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-semibold text-[#4edea3]">
                  {item.mode}
                </span>
                {item.refused && (
                  <span className="rounded bg-[#F59E0B]/15 px-1.5 py-0.5 font-semibold text-[#FBBF24]">
                    Guardrail Refusal
                  </span>
                )}
                {item.sources.slice(0, 2).map((s) => (
                  <span key={s} className="truncate max-w-[160px]">
                    src: {s}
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
