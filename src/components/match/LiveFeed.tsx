import React, { useEffect, useState } from 'react';
import { Award, ChevronDown, ChevronUp, Sparkles } from 'lucide-react';
import type { BallEvent, InningsSummary } from '../../types';
import { BallChip } from './BallChip';

const INITIAL_VISIBLE_BALLS = 10;
const LOAD_MORE_STEP = 10;

interface LiveFeedProps {
  balls: BallEvent[];
  summaries: InningsSummary[];
}

export const LiveFeed: React.FC<LiveFeedProps> = ({ balls, summaries }) => {
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_BALLS);
  const latestBall = balls[0];

  // Reset pagination neatly when a fresh match starts
  useEffect(() => {
    if (balls.length === 0) {
      setVisibleCount(INITIAL_VISIBLE_BALLS);
    }
  }, [balls.length]);

  const visibleBalls = balls.slice(0, visibleCount);
  const remainingCount = Math.max(0, balls.length - visibleBalls.length);

  return (
    <div className="space-y-4">
      {/* AI Match Pulse Card */}
      {latestBall && (
        <div className="rounded-2xl kb-card-pulse p-4 sm:p-5 flex items-start gap-3.5">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#6366F1] to-[#4338CA] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_8px_18px_-6px_rgba(79,70,229,0.5)]">
            <Sparkles className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-bold text-[var(--kb-text)]">
                  AI Match Pulse
                </span>
                <span className="rounded-full kb-pill-indigo px-2 py-0.5 text-[10px] font-semibold">
                  {latestBall.commentarySource === 'gemini' ? 'Gemini AI' : 'Grounded AI'}
                </span>
              </div>
              <span className="font-mono-num text-[11px] text-[var(--kb-text-muted)]">
                {latestBall.overLabel} • #{latestBall.seq}
              </span>
            </div>
            <p className="text-[13.5px] sm:text-[14px] text-[var(--kb-text-secondary)] leading-relaxed">
              {latestBall.commentary || latestBall.rawSummary}
            </p>
          </div>
        </div>
      )}

      {/* G2 Innings Summaries */}
      {summaries.map((sum) => (
        <div
          key={sum.id}
          className="rounded-2xl kb-card p-5 border-l-4 border-l-[#C99A2E]"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--kb-gold)]">
              <Award className="h-4 w-4" aria-hidden="true" />
              Innings {sum.innings} Summary
            </span>
            <span className="rounded-full bg-[var(--kb-surface-soft)] border border-[var(--kb-border)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--kb-text-muted)]">
              {sum.source}
            </span>
          </div>
          <p className="text-base font-bold text-[var(--kb-text)] mb-2.5">{sum.headline}</p>
          <ul className="space-y-1.5 text-[13px] text-[var(--kb-text-secondary)] leading-relaxed">
            {sum.highlights.map((h, i) => (
              <li key={i} className="flex items-start gap-2.5">
                <span className="font-mono-num text-[11px] font-bold text-[var(--kb-indigo)] mt-0.5 shrink-0">
                  0{i + 1}
                </span>
                <span>{h}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}

      {/* Ball-by-Ball Commentary */}
      <div className="rounded-2xl kb-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--kb-border)] px-5 py-3.5">
          <h2 className="text-sm font-bold text-[var(--kb-text)]">Ball-by-Ball Commentary</h2>
          <span className="font-mono-num text-[11px] text-[var(--kb-text-muted)]">
            {balls.length > visibleBalls.length
              ? `${visibleBalls.length} of ${balls.length} balls`
              : `${balls.length} deliveries`}
          </span>
        </div>

        {balls.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-[var(--kb-text-muted)]">
            Waiting for the first delivery…
          </div>
        ) : (
          <>
            <ul
              className="divide-y divide-[var(--kb-border)]"
              aria-live="polite"
              aria-relevant="additions"
            >
              {visibleBalls.map((ball, idx) => {
              const titleColor = ball.isWicket
                ? 'text-[var(--kb-crimson)]'
                : ball.runsBatter === 6
                  ? 'text-[var(--kb-gold)]'
                  : ball.runsBatter === 4
                    ? 'text-[var(--kb-indigo)]'
                    : 'text-[var(--kb-text)]';
              return (
                <li
                  key={ball.seq}
                  className={`flex items-start gap-3.5 px-5 py-4 transition-colors hover:bg-white/40 dark:hover:bg-white/[0.04] ${
                    idx === 0 ? 'animate-ball-pop bg-[var(--kb-indigo-soft)]/35' : ''
                  }`}
                >
                  <div className="flex flex-col items-center gap-1.5 pt-0.5 shrink-0 w-10">
                    <span className="font-mono-num text-[11px] font-semibold text-[var(--kb-text-secondary)]">
                      {ball.overLabel}
                    </span>
                    <BallChip eventCode={ball.eventCode} isWicket={ball.isWicket} size="sm" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <span className={`text-[13px] font-bold truncate ${titleColor}`}>
                        {ball.isWicket
                          ? `OUT! ${ball.bowler} to ${ball.batter}`
                          : ball.runsBatter === 6
                            ? `SIX! ${ball.bowler} to ${ball.batter}`
                            : ball.runsBatter === 4
                              ? `FOUR! ${ball.bowler} to ${ball.batter}`
                              : `${ball.bowler} to ${ball.batter}`}
                      </span>
                      <span className="font-mono-num text-[10px] text-[var(--kb-text-muted)] shrink-0">
                        #{ball.seq}
                      </span>
                    </div>
                    <p className="text-[13px] text-[var(--kb-text-secondary)] leading-relaxed">
                      {ball.commentary || (
                        <span className="text-[var(--kb-text-muted)] italic">
                          {ball.rawSummary} — generating commentary…
                        </span>
                      )}
                    </p>
                    {ball.replayed && (
                      <span className="mt-1.5 inline-block rounded-full bg-[var(--kb-gold-soft)] border border-[var(--kb-gold-fill)]/35 px-2 py-0.5 text-[10px] font-semibold text-[var(--kb-gold)]">
                        Replayed on reconnect
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

            {balls.length > INITIAL_VISIBLE_BALLS && (
              <div className="border-t border-[var(--kb-border)] px-5 py-3 flex items-center justify-center gap-2.5">
                {remainingCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setVisibleCount((c) => c + LOAD_MORE_STEP)}
                    className="inline-flex items-center gap-1.5 rounded-xl kb-pill-indigo px-4 py-2 text-xs font-semibold hover:brightness-95 transition cursor-pointer"
                  >
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    See more ({Math.min(LOAD_MORE_STEP, remainingCount)} of {remainingCount} older)
                  </button>
                )}
                {visibleCount > INITIAL_VISIBLE_BALLS && (
                  <button
                    type="button"
                    onClick={() => setVisibleCount(INITIAL_VISIBLE_BALLS)}
                    className="inline-flex items-center gap-1.5 rounded-xl kb-glass-pill px-4 py-2 text-xs font-semibold text-[var(--kb-text-secondary)] hover:text-[var(--kb-indigo)] transition cursor-pointer"
                  >
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                    Show less
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
