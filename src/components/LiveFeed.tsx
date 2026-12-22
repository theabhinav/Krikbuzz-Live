import React from 'react';
import { Award, Sparkles } from 'lucide-react';
import type { BallEvent, InningsSummary } from '../types';
import { BallChip } from './BallChip';

interface LiveFeedProps {
  balls: BallEvent[];
  summaries: InningsSummary[];
}

export const LiveFeed: React.FC<LiveFeedProps> = ({ balls, summaries }) => {
  const latestBall = balls[0];

  return (
    <div className="space-y-5">
      {/* Match Pulse — Heritage Forest & Brass Callout */}
      {latestBall && (
        <div className="rounded-2xl paper-card border-l-[4px] border-l-[#0B3D2E] px-5 sm:px-6 py-4 sm:py-5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#0B3D2E]">
              <Sparkles className="h-3.5 w-3.5 text-[#B08D3B]" aria-hidden="true" />
              Editorial Match Pulse
            </span>
            <span className="font-mono-num text-[11px] text-[#78716C]">
              {latestBall.overLabel} • seq {latestBall.seq}
            </span>
          </div>
          <p className="font-serif-editorial text-[20px] sm:text-[22px] font-medium text-[#112240] leading-snug">
            {latestBall.commentary || latestBall.rawSummary}
          </p>
        </div>
      )}

      {/* G2 Innings Summaries */}
      {summaries.map((sum) => (
        <div
          key={sum.id}
          className="rounded-2xl paper-card border-[#B08D3B]/45 bg-[#FCF9F0] px-5 sm:px-6 py-5"
        >
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#8C6D23]">
              <Award className="h-4 w-4" aria-hidden="true" />
              Innings {sum.innings} Summary
            </span>
            <span className="rounded-full bg-white border border-[#E4DED0] px-2.5 py-0.5 text-[10px] font-medium text-[#57534E]">
              {sum.source}
            </span>
          </div>
          <p className="font-serif-display text-xl font-bold text-[#112240] mb-3">
            {sum.headline}
          </p>
          <ul className="space-y-2 text-[13px] text-[#334155] leading-relaxed">
            {sum.highlights.map((h, i) => (
              <li key={i} className="flex items-start gap-3">
                <span className="font-mono-num text-[11px] font-semibold text-[#B08D3B] mt-0.5 shrink-0">
                  0{i + 1}
                </span>
                <span>{h}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}

      {/* Ball-by-Ball Almanac Ledger */}
      <div className="rounded-2xl paper-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#E4DED0] bg-[#FAF7F0] px-5 sm:px-6 py-3.5">
          <h2 className="font-serif-display text-[15px] font-bold text-[#112240]">
            Ball-by-Ball Commentary
          </h2>
          <span className="font-mono-num text-[11px] font-medium text-[#78716C]">
            {balls.length} deliveries
          </span>
        </div>

        {balls.length === 0 ? (
          <div className="px-6 py-14 text-center font-serif-editorial italic text-lg text-[#78716C]">
            Awaiting the opening delivery.
          </div>
        ) : (
          <ul className="divide-y divide-[#EDE7DA]" aria-live="polite" aria-relevant="additions">
            {balls.map((ball, idx) => (
              <li
                key={ball.seq}
                className={`flex items-start gap-4 px-5 sm:px-6 py-4 transition-colors hover:bg-[#FAF7F0] ${
                  idx === 0 ? 'animate-ball-pop bg-[#FAF7F0]/70' : ''
                }`}
              >
                <div className="flex flex-col items-center gap-1.5 pt-0.5 shrink-0 w-10">
                  <span className="font-mono-num text-[11px] font-semibold text-[#57534E]">
                    {ball.overLabel}
                  </span>
                  <BallChip eventCode={ball.eventCode} isWicket={ball.isWicket} size="sm" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[13px] font-semibold text-[#112240] truncate">
                      {ball.bowler}{' '}
                      <span className="font-serif-editorial italic font-normal text-[#78716C]">
                        to
                      </span>{' '}
                      {ball.batter}
                    </span>
                    <span className="font-mono-num text-[10px] text-[#A8A29E] shrink-0">
                      #{ball.seq}
                    </span>
                  </div>
                  <p className="text-[13.5px] text-[#334155] leading-relaxed">
                    {ball.commentary || (
                      <span className="text-[#78716C] italic">
                        {ball.rawSummary} — preparing commentary…
                      </span>
                    )}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[10px]">
                    {ball.commentarySource && (
                      <span className="inline-flex items-center gap-1 font-medium text-[#0B3D2E]/80">
                        <Sparkles className="h-2.5 w-2.5 text-[#B08D3B]" aria-hidden="true" />
                        {ball.commentarySource === 'gemini' ? 'Gemini AI' : 'Grounded AI'}
                      </span>
                    )}
                    {ball.shotZone && (
                      <span className="text-[#78716C] capitalize">{ball.shotZone}</span>
                    )}
                    {ball.replayed && (
                      <span className="rounded-full bg-[#B08D3B]/15 px-2 py-0.5 font-semibold text-[#8C6D23] uppercase tracking-wider">
                        Replayed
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
