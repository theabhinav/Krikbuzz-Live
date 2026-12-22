import React, { useRef, useState } from 'react';
import { ArrowUp, Ban, Mic, MicOff, ShieldCheck, Sparkles } from 'lucide-react';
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
          answer: err instanceof ApiError ? err.message : 'Unable to reach analyst.',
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
        setVoiceNote('Could not capture audio. Please check microphone permissions.');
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
    <div className="rounded-2xl paper-card border-[#B08D3B]/35 p-5 sm:p-6 space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-serif-display text-lg font-bold text-[#112240] flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#B08D3B]" aria-hidden="true" />
            Almanac Analyst
          </h2>
          <p className="text-xs text-[#78716C] mt-0.5">
            Answers drawn exclusively from recorded match statistics.
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#0B3D2E]/8 border border-[#0B3D2E]/20 px-2.5 py-0.5 text-[10px] font-semibold text-[#0B3D2E] shrink-0">
          <ShieldCheck className="h-3 w-3" />
          Verified
        </span>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(question);
        }}
        className="flex items-center gap-2 rounded-full border border-[#D8D0BE] bg-[#FAF7F0] pl-4 pr-1.5 py-1.5 focus-within:border-[#0B3D2E] transition"
      >
        <label htmlFor="ask-ai-input" className="sr-only">
          Ask a question about the match
        </label>
        <input
          id="ask-ai-input"
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about top scorer, run rate, wickets, or extras…"
          className="flex-1 bg-transparent py-1 text-[13px] text-[#112240] placeholder:text-[#94A3B8] focus:outline-none"
        />
        <button
          type="button"
          onClick={toggleVoice}
          className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition cursor-pointer ${
            listening
              ? 'bg-[#9E222B] border-[#9E222B] text-white animate-pulse'
              : 'border-[#D8D0BE] bg-white text-[#57534E] hover:text-[#0B3D2E]'
          }`}
          aria-label={listening ? 'Stop voice question' : 'Ask with voice'}
          title="Voice query"
        >
          {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
        </button>
        <button
          type="submit"
          disabled={loading || !question.trim()}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0B3D2E] text-[#F6F3EC] hover:bg-[#14533F] disabled:opacity-30 transition cursor-pointer"
          aria-label="Submit question"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      </form>

      {voiceNote && <p className="text-[11px] font-medium text-[#0B3D2E] -mt-2">{voiceNote}</p>}

      <div className="flex flex-wrap gap-1.5">
        {QUICK_PROMPTS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => void ask(p)}
            className="rounded-full border border-[#DFD8C8] bg-[#FAF7F0] px-3 py-1 text-[11px] font-medium text-[#334155] hover:border-[#0B3D2E] hover:text-[#0B3D2E] transition cursor-pointer"
          >
            {p}
          </button>
        ))}
      </div>

      <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
        {history.length === 0 ? (
          <div className="border-t border-[#EDE7DA] pt-6 pb-2 text-center font-serif-editorial italic text-[16px] text-[#78716C]">
            Select an inquiry above or speak via microphone. Questions outside match records are politely declined.
          </div>
        ) : (
          history.map((item) => (
            <div key={item.id} className="border-t border-[#EDE7DA] pt-4 first:pt-2">
              <div className="text-xs font-semibold text-[#78716C] mb-1">{item.question}</div>
              <p className="font-serif-editorial text-[19px] text-[#112240] leading-snug flex items-start gap-2">
                {item.refused && (
                  <Ban className="h-4 w-4 shrink-0 text-[#B08D3B] mt-1" aria-label="Declined" />
                )}
                <span>{item.answer}</span>
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-[10px] text-[#78716C]">
                <span className="uppercase tracking-[0.1em] font-semibold text-[#0B3D2E]">
                  {item.mode}
                </span>
                {item.refused && (
                  <span className="uppercase tracking-[0.1em] text-[#8C6D23] font-semibold">
                    Out of scope
                  </span>
                )}
                {item.sources.slice(0, 2).map((s) => (
                  <span key={s} className="font-mono-num">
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
