import React, { Suspense, lazy, useState } from 'react';
import { MapPin, Trophy } from 'lucide-react';
import type { BallEvent, Scorecard } from '../types';
import { BallChip } from './BallChip';
import { TeamFlag } from './TeamFlag';
import { FieldRadar } from './FieldRadar';

const Stadium3DModal = lazy(() => import('./Stadium3DModal'));

interface ScoreboardProps {
  scorecard: Scorecard;
  balls: BallEvent[];
  flash: 'none' | 'score' | 'wicket' | 'boundary';
}

const RunRateCurve: React.FC<{ scorecard: Scorecard }> = ({ scorecard }) => {
  const activeInn = scorecard.innings[scorecard.activeInnings - 1];
  const points = activeInn?.oversSummary || [];
  if (points.length < 2) {
    return (
      <div className="flex flex-col justify-center h-full py-2">
        <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#78716C] mb-1">
          Scoring Rate
        </div>
        <div className="text-xs text-[#78716C] font-serif-editorial italic text-[14px]">
          Curve unfolds after over 2
        </div>
      </div>
    );
  }

  const width = 260;
  const height = 54;
  const maxRR = Math.max(12, ...points.map((p) => p.runRate)) + 1;
  const stepX = width / Math.max(1, points.length - 1);

  const coords = points.map((p, i) => {
    const x = i * stepX;
    const y = height - Math.max(4, (p.runRate / maxRR) * (height - 10));
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const areaPath = `M 0,${height} L ${coords.join(' L ')} L ${width},${height} Z`;
  const linePath = `M ${coords.join(' L ')}`;

  return (
    <div className="flex flex-col justify-between h-full">
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#78716C]">
          Scoring Rate
        </span>
        <span className="font-mono-num text-[11px] font-semibold text-[#0B3D2E]">
          {scorecard.runRate.toFixed(2)} rpo
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-12 overflow-visible"
        role="img"
        aria-label={`Run rate progression reaching ${scorecard.runRate.toFixed(2)}`}
      >
        <defs>
          <linearGradient id="forestCurveFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0B3D2E" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#0B3D2E" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line
          x1="0"
          y1={height / 2}
          x2={width}
          y2={height / 2}
          stroke="#E4DED0"
          strokeDasharray="3 3"
        />
        <path d={areaPath} fill="url(#forestCurveFill)" />
        <path
          d={linePath}
          fill="none"
          stroke="#0B3D2E"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {points.map((p, i) =>
          p.wickets > 0 ? (
            <circle
              key={p.over}
              cx={i * stepX}
              cy={height - Math.max(4, (p.runRate / maxRR) * (height - 10))}
              r="3.2"
              fill="#9E222B"
              stroke="#FFFFFF"
              strokeWidth="1.4"
            />
          ) : null
        )}
      </svg>
    </div>
  );
};

export const Scoreboard: React.FC<ScoreboardProps> = ({ scorecard, balls, flash }) => {
  const [open3D, setOpen3D] = useState(false);
  const activeInn = scorecard.innings[scorecard.activeInnings - 1];
  const prevInn = scorecard.activeInnings === 2 ? scorecard.innings[0] : null;
  const probA = scorecard.winProbability[scorecard.teamA.code] ?? 50;
  const probB = scorecard.winProbability[scorecard.teamB.code] ?? 50;

  const flashClass =
    flash === 'wicket'
      ? 'animate-wicket-flash border-[#9E222B]/50'
      : flash === 'boundary'
        ? 'animate-boundary-flash border-[#B08D3B]/60'
        : 'animate-score-flash';

  return (
    <section
      aria-label="Live Match Scoreboard"
      className={`rounded-3xl paper-hero overflow-hidden ${flashClass}`}
    >
      {/* Wimbledon Racing Green Top Ribbon */}
      <div className="forest-banner px-5 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-2 text-[#F6F3EC]">
        <div className="flex items-center gap-2.5 text-[11px]">
          <Trophy className="h-3.5 w-3.5 text-[#D1B262]" aria-hidden="true" />
          <span className="font-semibold uppercase tracking-[0.14em] text-[#E6CF8E]">
            {scorecard.series}
          </span>
          <span className="text-white/30">•</span>
          <span className="uppercase tracking-[0.1em] text-white/80">
            {scorecard.format} • {scorecard.status === 'completed' ? 'Final' : `Innings ${scorecard.activeInnings}`}
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] text-white/85">
          <MapPin className="h-3 w-3 text-[#D1B262]" aria-hidden="true" />
          <span>{scorecard.venue}</span>
        </span>
      </div>
      <div className="h-[2px] w-full brass-rule" />

      {/* Main Split: Left Scoreline & Telemetry | Right Live Field & Wagon Radar */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left Score Area */}
        <div className="lg:col-span-8 p-5 sm:p-8 flex flex-col justify-between gap-6">
          {/* Team Clash with Authentic SVG Flags */}
          <div className="flex flex-wrap items-center gap-3.5">
            <div className="flex items-center gap-2.5">
              <TeamFlag code={scorecard.teamA.code} size="md" />
              <div>
                <div className="font-serif-display text-lg font-bold text-[#112240] leading-none">
                  {scorecard.teamA.name}
                </div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#78716C] mt-0.5">
                  {scorecard.teamA.code}
                </div>
              </div>
            </div>

            <span className="font-serif-editorial italic text-2xl text-[#B08D3B] px-1">
              vs
            </span>

            <div className="flex items-center gap-2.5">
              <TeamFlag code={scorecard.teamB.code} size="md" />
              <div>
                <div className="font-serif-display text-lg font-bold text-[#112240]/80 leading-none">
                  {scorecard.teamB.name}
                </div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#78716C] mt-0.5">
                  {scorecard.teamB.code}
                </div>
              </div>
            </div>
          </div>

          {/* Primary Scoreline & Executive KPIs */}
          <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-5">
            <div className="min-w-0">
              <div className="mb-2">
                <span className="inline-flex text-[10px] font-bold uppercase tracking-[0.18em] text-[#124234] bg-[#124234]/10 px-2.5 py-1 rounded-full">
                  {activeInn.battingTeam.code} Batting
                </span>
              </div>
              <div className="flex items-baseline gap-3 flex-nowrap">
                <h1 className="font-serif-display text-[50px] sm:text-[64px] font-bold leading-none tracking-[-0.02em] text-[#1A2942] tabular-nums whitespace-nowrap">
                  {scorecard.runs}
                  <span className="text-[#A88638] font-normal mx-0.5">/</span>
                  <span className="text-[#9E2D35]">{scorecard.wickets}</span>
                </h1>
                <span className="font-mono-num text-base sm:text-xl font-medium text-[#57534E] whitespace-nowrap">
                  ({scorecard.overs} ov)
                </span>
              </div>

              <p className="mt-2.5 font-serif-editorial italic text-[17px] text-[#124234]">
                {scorecard.statusText}
              </p>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:flex-nowrap items-end gap-x-5 gap-y-3 border-t xl:border-t-0 xl:border-l border-[#D9D1C0] pt-4 xl:pt-0 xl:pl-6 shrink-0">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#78716C]">
                  CRR
                </div>
                <div className="font-mono-num text-xl font-semibold text-[#1A2942] whitespace-nowrap">
                  {scorecard.runRate.toFixed(2)}
                </div>
              </div>
              {scorecard.target !== null && (
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#78716C]">
                    Target
                  </div>
                  <div className="font-mono-num text-xl font-semibold text-[#A88638] whitespace-nowrap">
                    {scorecard.target}
                  </div>
                </div>
              )}
              {scorecard.requiredRunRate !== null && (
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#78716C]">
                    RRR
                  </div>
                  <div className="font-mono-num text-xl font-semibold text-[#9E2D35] whitespace-nowrap">
                    {scorecard.requiredRunRate.toFixed(2)}
                  </div>
                </div>
              )}
              {prevInn && (
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#78716C] whitespace-nowrap">
                    {prevInn.battingTeam.code} 1st
                  </div>
                  <div className="font-mono-num text-xl font-semibold text-[#57534E] whitespace-nowrap">
                    {prevInn.runs}/{prevInn.wickets}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Win Probability Ribbon */}
          <div>
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.14em] mb-1.5">
              <span className="text-[#0B3D2E] font-mono-num">
                {scorecard.teamA.code} {probA}%
              </span>
              <span className="text-[#78716C]">Win Probability</span>
              <span className="text-[#9E7C2B] font-mono-num">
                {probB}% {scorecard.teamB.code}
              </span>
            </div>
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#ECE6D9]">
              <div
                className="h-full bg-[#0B3D2E] transition-all duration-700"
                style={{ width: `${probA}%` }}
              />
              <div
                className="h-full bg-[#C9A44C] transition-all duration-700"
                style={{ width: `${probB}%` }}
              />
            </div>
          </div>

          {/* Current Over Strip */}
          <div className="rounded-2xl bg-[#F8F5EE] border border-[#E4DED0] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 overflow-x-auto no-scrollbar">
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#0B3D2E] shrink-0">
                Over {scorecard.currentOver.over}
              </span>
              <div className="flex items-center gap-1.5">
                {scorecard.currentOver.balls.length === 0 ? (
                  <span className="text-xs text-[#78716C] italic">Awaiting opening ball</span>
                ) : (
                  scorecard.currentOver.balls.map((b) => (
                    <BallChip key={b.seq} eventCode={b.eventCode} isWicket={b.isWicket} size="md" />
                  ))
                )}
                {Array.from({ length: Math.max(0, 6 - scorecard.currentOver.legalBalls) }).map((_, idx) => (
                  <span
                    key={`slot-${idx}`}
                    className="inline-flex h-[33px] w-[33px] shrink-0 items-center justify-center rounded-full border border-dashed border-[#CFC6B2] bg-white/50"
                    aria-hidden="true"
                  />
                ))}
              </div>
            </div>
            <span className="font-mono-num text-xs font-semibold text-[#112240] shrink-0">
              {scorecard.currentOver.runs}{' '}
              <span className="font-sans font-normal text-[#78716C]">runs this over</span>
            </span>
          </div>
        </div>

        {/* Right Live Field & Wagon Radar */}
        <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-[#D9D1C0] bg-[#EFEADF] p-5 sm:p-6 flex items-center justify-center">
          <FieldRadar balls={balls} onOpen3D={() => setOpen3D(true)} />
        </div>
      </div>

      {open3D && (
        <Suspense fallback={null}>
          <Stadium3DModal
            open={open3D}
            onClose={() => setOpen3D(false)}
            scorecard={scorecard}
            balls={balls}
          />
        </Suspense>
      )}

      {/* Bottom 3-Column Stat Rail */}
      <div className="grid grid-cols-1 md:grid-cols-3 border-t border-[#D9D1C0] divide-y md:divide-y-0 md:divide-x divide-[#D9D1C0] bg-[#F8F5EE]">
        {/* At the Crease */}
        <div className="px-5 sm:px-8 py-4">
          <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.14em] text-[#78716C] mb-2.5">
            <span>At the Crease</span>
            <span>R (B) • SR</span>
          </div>
          <div className="space-y-2">
            {scorecard.activeBatters.map((bat) => (
              <div key={bat.name} className="flex items-center justify-between text-[13px] gap-2">
                <span className="font-semibold text-[#112240] truncate flex items-center gap-1.5">
                  <span
                    className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                      bat.onStrike ? 'bg-[#9E222B]' : 'bg-transparent'
                    }`}
                    aria-label={bat.onStrike ? 'on strike' : undefined}
                  />
                  <span className="truncate">{bat.name}</span>
                </span>
                <span className="font-mono-num text-xs text-[#112240] shrink-0">
                  <span className="font-bold text-[13px]">{bat.runs}</span>
                  <span className="text-[#78716C] ml-1">({bat.balls})</span>
                  <span className="text-[#78716C] ml-2 text-[11px]">
                    {bat.strikeRate.toFixed(0)}
                  </span>
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Bowling */}
        <div className="px-5 sm:px-8 py-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.14em] text-[#78716C] mb-2.5">
            <span>Bowling</span>
            <span>O–R–W</span>
          </div>
          <div>
            <div className="flex items-center justify-between text-[13px] gap-2">
              <span className="font-semibold text-[#112240] truncate">
                {scorecard.currentBowler.name}
              </span>
              <span className="font-mono-num text-[13px] font-bold text-[#112240] shrink-0">
                {scorecard.currentBowler.overs}–{scorecard.currentBowler.runs}–
                <span className="text-[#9E222B]">{scorecard.currentBowler.wickets}</span>
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between font-mono-num text-[11px] text-[#78716C]">
              <span>{scorecard.currentBowler.dots} dots</span>
              <span>Econ {scorecard.currentBowler.economy.toFixed(2)}</span>
            </div>
          </div>
        </div>

        {/* Scoring Rate Curve */}
        <div className="px-5 sm:px-8 py-4">
          <RunRateCurve scorecard={scorecard} />
        </div>
      </div>
    </section>
  );
};
