import React from 'react';
import { Flame, TrendingUp, MapPin } from 'lucide-react';
import type { Scorecard } from '../types';
import { BallChip } from './BallChip';

interface ScoreboardProps {
  scorecard: Scorecard;
  flash: 'none' | 'score' | 'wicket' | 'boundary';
}

const RunRateSparkline: React.FC<{ scorecard: Scorecard }> = ({ scorecard }) => {
  const activeInn = scorecard.innings[scorecard.activeInnings - 1];
  const points = activeInn?.oversSummary || [];
  if (points.length < 2) {
    return (
      <div className="flex h-12 items-center justify-center rounded-lg bg-white/[0.02] border border-[#1F2937] px-3 text-[11px] text-slate-500">
        Run-rate trend builds after over 2
      </div>
    );
  }

  const width = 260;
  const height = 44;
  const maxRR = Math.max(12, ...points.map((p) => p.runRate)) + 1;
  const stepX = width / Math.max(1, points.length - 1);

  const coords = points.map((p, i) => {
    const x = i * stepX;
    const y = height - Math.max(2, (p.runRate / maxRR) * (height - 8));
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const areaPath = `M 0,${height} L ${coords.join(' L ')} L ${width},${height} Z`;
  const linePath = `M ${coords.join(' L ')}`;

  return (
    <div className="rounded-lg bg-white/[0.025] border border-[#1F2937] px-2.5 py-2">
      <div className="flex items-center justify-between mb-1">
        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
          <TrendingUp className="h-3 w-3 text-[#10B981]" />
          Run Rate Curve
        </span>
        <span className="text-[10px] font-semibold text-[#4edea3] tabular-nums">
          CRR {scorecard.runRate.toFixed(2)}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-10 overflow-visible"
        role="img"
        aria-label={`Run rate progression reaching ${scorecard.runRate.toFixed(2)}`}
      >
        <defs>
          <linearGradient id="rrArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10B981" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill="url(#rrArea)" />
        <path d={linePath} fill="none" stroke="#10B981" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        {points.map((p, i) =>
          p.wickets > 0 ? (
            <circle
              key={p.over}
              cx={i * stepX}
              cy={height - Math.max(2, (p.runRate / maxRR) * (height - 8))}
              r="3"
              fill="#EF4444"
              stroke="#090D16"
              strokeWidth="1"
            />
          ) : null
        )}
      </svg>
    </div>
  );
};

export const Scoreboard: React.FC<ScoreboardProps> = ({ scorecard, flash }) => {
  const activeInn = scorecard.innings[scorecard.activeInnings - 1];
  const prevInn = scorecard.activeInnings === 2 ? scorecard.innings[0] : null;
  const flashClass =
    flash === 'wicket'
      ? 'animate-wicket-flash border-[#EF4444]/60'
      : flash === 'boundary'
        ? 'animate-boundary-flash border-[#F59E0B]/60'
        : flash === 'score'
          ? 'animate-score-flash border-[#10B981]/50'
          : 'border-[#1F2937]';

  const probA = scorecard.winProbability[scorecard.teamA.code] ?? 50;
  const probB = scorecard.winProbability[scorecard.teamB.code] ?? 50;

  return (
    <section
      aria-label="Live Match Scoreboard"
      className={`rounded-2xl bg-[#111827] border p-4 sm:p-5 transition-colors duration-300 stadium-glow ${flashClass}`}
    >
      {/* Meta Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#10B981]/12 border border-[#10B981]/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#4edea3]">
            {scorecard.status === 'completed' ? 'FINAL' : `INN ${scorecard.activeInnings}`} • {scorecard.format}
          </span>
          <span className="truncate text-xs text-slate-400">{scorecard.series}</span>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
          <MapPin className="h-3 w-3 text-slate-500" aria-hidden="true" />
          <span className="truncate max-w-[200px]">{scorecard.venue}</span>
        </span>
      </div>

      {/* Main Scoreline */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <span
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg font-display text-xs font-bold text-[#090D16]"
              style={{ backgroundColor: activeInn.battingTeam.color }}
              aria-hidden="true"
            >
              {activeInn.battingTeam.code}
            </span>
            <h1 className="font-display text-[32px] sm:text-[42px] font-bold leading-none tracking-tight text-white tabular-nums">
              {scorecard.runs}
              <span className="text-slate-400 font-semibold">/</span>
              {scorecard.wickets}
            </h1>
            <span className="font-display text-base sm:text-xl font-semibold text-slate-400 tabular-nums pt-1">
              ({scorecard.overs} ov)
            </span>
          </div>

          <p className="mt-2 text-xs sm:text-sm font-medium text-[#4edea3] flex items-center gap-1.5">
            <Flame className="h-3.5 w-3.5 shrink-0 text-[#F59E0B]" aria-hidden="true" />
            <span>{scorecard.statusText}</span>
          </p>
        </div>

        {/* Stat pills */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="rounded-lg bg-white/[0.04] border border-[#1F2937] px-2.5 py-1.5 text-center min-w-[66px]">
            <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">CRR</div>
            <div className="font-display text-sm font-bold text-white tabular-nums">
              {scorecard.runRate.toFixed(2)}
            </div>
          </div>
          {scorecard.target !== null && (
            <div className="rounded-lg bg-white/[0.04] border border-[#1F2937] px-2.5 py-1.5 text-center min-w-[66px]">
              <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">Target</div>
              <div className="font-display text-sm font-bold text-[#FBBF24] tabular-nums">
                {scorecard.target}
              </div>
            </div>
          )}
          {scorecard.requiredRunRate !== null && (
            <div className="rounded-lg bg-white/[0.04] border border-[#1F2937] px-2.5 py-1.5 text-center min-w-[66px]">
              <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">RRR</div>
              <div className="font-display text-sm font-bold text-[#F59E0B] tabular-nums">
                {scorecard.requiredRunRate.toFixed(2)}
              </div>
            </div>
          )}
          {prevInn && (
            <div className="rounded-lg bg-white/[0.04] border border-[#1F2937] px-2.5 py-1.5 text-center">
              <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                {prevInn.battingTeam.code}
              </div>
              <div className="font-display text-sm font-bold text-slate-300 tabular-nums">
                {prevInn.runs}/{prevInn.wickets}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Win Probability Strip */}
      <div className="mt-4">
        <div className="flex items-center justify-between text-[11px] font-semibold mb-1 tabular-nums">
          <span style={{ color: scorecard.teamA.color }}>
            {scorecard.teamA.code} {probA}%
          </span>
          <span className="text-[10px] uppercase tracking-wider text-slate-500">
            Live Win Prob
          </span>
          <span style={{ color: scorecard.teamB.color }}>
            {probB}% {scorecard.teamB.code}
          </span>
        </div>
        <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full transition-all duration-500"
            style={{ width: `${probA}%`, backgroundColor: scorecard.teamA.color }}
          />
          <div
            className="h-full transition-all duration-500"
            style={{ width: `${probB}%`, backgroundColor: scorecard.teamB.color }}
          />
        </div>
      </div>

      {/* Current Over Strip */}
      <div className="mt-4 rounded-xl bg-white/[0.03] border border-[#1F2937] px-3 py-2.5">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Over {scorecard.currentOver.over}
          </span>
          <span className="text-xs font-semibold text-slate-300 tabular-nums">
            {scorecard.currentOver.runs} runs
          </span>
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {scorecard.currentOver.balls.length === 0 ? (
            <span className="text-xs text-slate-500">Waiting for first delivery of the over...</span>
          ) : (
            scorecard.currentOver.balls.map((b) => (
              <BallChip key={b.seq} eventCode={b.eventCode} isWicket={b.isWicket} size="md" />
            ))
          )}
          {Array.from({ length: Math.max(0, 6 - scorecard.currentOver.legalBalls) }).map((_, idx) => (
            <span
              key={`empty-${idx}`}
              className="inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full border border-dashed border-slate-700 text-[10px] text-slate-600"
              aria-hidden="true"
            >
              •
            </span>
          ))}
        </div>
      </div>

      {/* Active Batters, Current Bowler, Sparkline */}
      <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {/* Batters */}
        <div className="rounded-xl bg-white/[0.025] border border-[#1F2937] p-3">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
            <span>Batters</span>
            <span>R (B) • SR</span>
          </div>
          <div className="space-y-1.5">
            {scorecard.activeBatters.map((bat) => (
              <div key={bat.name} className="flex items-center justify-between text-xs gap-2">
                <span className="font-medium text-slate-100 truncate">
                  {bat.name}
                  {bat.onStrike && (
                    <span className="ml-1 text-[#10B981] font-bold" aria-label="on strike">
                      *
                    </span>
                  )}
                </span>
                <span className="font-display font-bold text-white tabular-nums shrink-0">
                  {bat.runs}
                  <span className="font-sans font-normal text-slate-400"> ({bat.balls})</span>
                  <span className="ml-1.5 font-sans text-[10px] text-slate-500">
                    {bat.strikeRate.toFixed(0)}
                  </span>
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Bowler */}
        <div className="rounded-xl bg-white/[0.025] border border-[#1F2937] p-3 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
            <span>Bowling</span>
            <span>O-R-W • Econ</span>
          </div>
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="font-medium text-slate-100 truncate">
              {scorecard.currentBowler.name}
            </span>
            <span className="font-display font-bold text-white tabular-nums shrink-0">
              {scorecard.currentBowler.overs}-{scorecard.currentBowler.runs}-
              <span className="text-[#EF4444]">{scorecard.currentBowler.wickets}</span>
            </span>
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
            <span>Dots: {scorecard.currentBowler.dots}</span>
            <span>Econ {scorecard.currentBowler.economy.toFixed(2)}</span>
          </div>
        </div>

        {/* Run Rate Sparkline */}
        <RunRateSparkline scorecard={scorecard} />
      </div>
    </section>
  );
};
