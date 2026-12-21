import React from 'react';
import { Sparkles, Trophy, Radio } from 'lucide-react';
import type { BallEvent, InningsSummary } from '../types';
import { BallChip } from './BallChip';

interface LiveFeedProps {
  balls: BallEvent[];
  summaries: InningsSummary[];
}

export const LiveFeed: React.FC<LiveFeedProps> = ({ balls, summaries }) => {
  const latestBall = balls[0];

  return (
    <div className="space-y-3">
      {/* AI Match Pulse Card */}
      {latestBall && (
        <div className="rounded-2xl border border-[#10B981]/35 bg-gradient-to-br from-[#10B981]/10 via-[#111827] to-[#111827] p-3.5 sm:p-4">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#4edea3]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              AI Match Pulse
            </span>
            <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium text-slate-300 tabular-nums">
              #{latestBall.seq} • {latestBall.overLabel}
            </span>
          </div>
          <p className="text-sm text-slate-100 leading-relaxed">
            {latestBall.commentary || latestBall.rawSummary}
          </p>
        </div>
      )}

      {/* G2 Innings Summaries */}
      {summaries.map((sum) => (
        <div
          key={sum.id}
          className="rounded-2xl border border-[#F59E0B]/40 bg-gradient-to-br from-[#F59E0B]/10 via-[#111827] to-[#111827] p-4"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#FBBF24]">
              <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
              Innings {sum.innings} AI Summary
            </span>
            <span className="rounded-full bg-[#F59E0B]/15 px-2 py-0.5 text-[10px] font-semibold text-[#FBBF24]">
              {sum.source}
            </span>
          </div>
          <p className="font-display text-sm font-bold text-white mb-2">{sum.headline}</p>
          <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4">
            {sum.highlights.map((h, i) => (
              <li key={i}>{h}</li>
            ))}
          </ul>
        </div>
      ))}

      {/* Vertical Ball-by-Ball Timeline */}
      <div className="rounded-2xl bg-[#111827] border border-[#1F2937] overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#1F2937] px-4 py-3">
          <h2 className="font-display text-sm font-semibold text-white flex items-center gap-2">
            <Radio className="h-3.5 w-3.5 text-[#10B981]" aria-hidden="true" />
            Ball-by-Ball Feed
          </h2>
          <span className="text-[11px] text-slate-400 tabular-nums">
            {balls.length} recent balls
          </span>
        </div>

        {balls.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm text-slate-400">
            Waiting for the first delivery...
          </div>
        ) : (
          <ul className="divide-y divide-[#1F2937]" aria-live="polite" aria-relevant="additions">
            {balls.map((ball, idx) => (
              <li
                key={ball.seq}
                className={`flex items-start gap-3 px-4 py-3 transition-colors hover:bg-white/[0.02] ${
                  idx === 0 ? 'animate-ball-pop bg-white/[0.02]' : ''
                }`}
              >
                <div className="flex flex-col items-center gap-1 pt-0.5 shrink-0 w-10">
                  <span className="font-display text-xs font-bold text-slate-300 tabular-nums">
                    {ball.overLabel}
                  </span>
                  <BallChip eventCode={ball.eventCode} isWicket={ball.isWicket} size="sm" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <span className="text-xs font-semibold text-white truncate">
                      {ball.bowler} to {ball.batter}
                    </span>
                    <span className="text-[10px] text-slate-500 tabular-nums shrink-0">
                      seq {ball.seq}
                    </span>
                  </div>
                  <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed">
                    {ball.commentary || (
                      <span className="text-slate-400 italic">
                        {ball.rawSummary} — generating AI commentary...
                      </span>
                    )}
                  </p>
                  <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-500">
                    {ball.commentarySource && (
                      <span className="inline-flex items-center gap-1 text-[#4edea3]/80">
                        <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                        {ball.commentarySource === 'gemini' ? 'Gemini AI' : 'Grounded AI'}
                      </span>
                    )}
                    {ball.replayed && (
                      <span className="rounded bg-amber-500/15 px-1.5 py-0.2 text-[#FBBF24]">
                        replayed
                      </span>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
