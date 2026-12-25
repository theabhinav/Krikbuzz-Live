import React, { Suspense, lazy, useState } from 'react';
import type { BallEvent, Scorecard } from '../../types';
import type { ThemeMode } from '../../hooks/useTheme';
import { BallChip } from './BallChip';
import { TeamFlag } from './TeamFlag';
import { FieldRadar } from './FieldRadar';

const Stadium3DModal = lazy(() => import('./Stadium3DModal'));

interface ScoreboardProps {
  scorecard: Scorecard;
  balls: BallEvent[];
  flash: 'none' | 'score' | 'wicket' | 'boundary';
  theme: ThemeMode;
}

export const Scoreboard: React.FC<ScoreboardProps> = ({ scorecard, balls, flash, theme }) => {
  const [open3D, setOpen3D] = useState(false);
  const activeInn = scorecard.innings[scorecard.activeInnings - 1];
  const prevInn = scorecard.activeInnings === 2 ? scorecard.innings[0] : null;
  const probA = scorecard.winProbability[scorecard.teamA.code] ?? 50;
  const probB = scorecard.winProbability[scorecard.teamB.code] ?? 50;

  const flashClass =
    flash === 'wicket'
      ? 'animate-wicket-flash'
      : flash === 'boundary'
        ? 'animate-boundary-flash'
        : 'animate-score-flash';

  return (
    <section
      aria-label="Live Match Scoreboard"
      className={`rounded-3xl kb-hero p-5 sm:p-6 lg:p-7 ${flashClass}`}
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Left Broadcast Scoreline */}
        <div className="lg:col-span-8 space-y-4">
          {/* Top Metadata Row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--kb-indigo-soft)] border border-[var(--kb-indigo-border)] px-2 py-0.5 font-bold text-[11px] text-[var(--kb-indigo)]">
                <TeamFlag code={scorecard.teamA.code} size="sm" />
                {scorecard.teamA.code}
              </span>
              <span className="text-[var(--kb-text-muted)] font-medium">vs</span>
              <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--kb-gold-soft)] border border-[var(--kb-gold-fill)]/35 px-2 py-0.5 font-bold text-[11px] text-[var(--kb-gold)]">
                <TeamFlag code={scorecard.teamB.code} size="sm" />
                {scorecard.teamB.code}
              </span>
              <span className="text-[var(--kb-text-muted)]">•</span>
              <span className="text-[var(--kb-text-secondary)] font-medium">
                {scorecard.series} • {scorecard.venue}
              </span>
            </div>
            <span className="rounded-full kb-pill-indigo px-2.5 py-0.5 text-[11px] font-semibold">
              {scorecard.status === 'completed' ? 'Final' : `Innings ${scorecard.activeInnings}`}
            </span>
          </div>

          {/* Primary Score + Stat Pills */}
          <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-3">
            <div className="flex items-baseline gap-2.5 flex-nowrap">
              <h1 className="text-[40px] sm:text-[50px] font-extrabold tracking-[-0.03em] leading-none text-[var(--kb-text)] tabular-nums whitespace-nowrap">
                {activeInn.battingTeam.code}{' '}
                {scorecard.runs}
                <span className="text-[var(--kb-text-muted)] font-semibold">/</span>
                {scorecard.wickets}
              </h1>
              <span className="font-mono-num text-base sm:text-lg font-semibold text-[var(--kb-text-muted)] whitespace-nowrap">
                ({scorecard.overs})
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full kb-glass-pill px-3 py-1 font-mono-num text-[11px] font-semibold text-[var(--kb-text)]">
                CRR {scorecard.runRate.toFixed(2)}
              </span>
              {scorecard.requiredRunRate !== null && (
                <span className="rounded-full kb-glass-pill px-3 py-1 font-mono-num text-[11px] font-semibold text-[var(--kb-text)]">
                  RRR {scorecard.requiredRunRate.toFixed(2)}
                </span>
              )}
              {scorecard.target !== null && (
                <span className="rounded-full kb-pill-indigo px-3 py-1 font-mono-num text-[11px] font-semibold">
                  Target {scorecard.target}
                </span>
              )}
              {prevInn && (
                <span className="rounded-full kb-glass-pill px-3 py-1 font-mono-num text-[11px] font-medium text-[var(--kb-text-secondary)]">
                  {prevInn.battingTeam.code} {prevInn.runs}/{prevInn.wickets}
                </span>
              )}
            </div>
          </div>

          <p className="text-xs sm:text-[13px] font-medium text-[var(--kb-indigo)]">
            {scorecard.statusText}
          </p>

          {/* Win Probability Bar */}
          <div>
            <div className="flex items-center justify-between text-[11px] font-semibold mb-1.5">
              <span className="font-mono-num text-[var(--kb-indigo)]">
                {scorecard.teamA.code} {probA}%
              </span>
              <span className="text-[var(--kb-text-muted)] font-medium">Win Probability</span>
              <span className="font-mono-num text-[var(--kb-gold)]">
                {scorecard.teamB.code} {probB}%
              </span>
            </div>
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--kb-glass-track)] p-[2px] border border-[var(--kb-border)]">
              <div
                className="h-full rounded-l-full bg-gradient-to-r from-[#4338CA] to-[#6366F1] dark:from-[#6366F1] dark:to-[#818CF8] transition-all duration-700"
                style={{ width: `${probA}%` }}
              />
              <div
                className="h-full rounded-r-full bg-gradient-to-r from-[#D97706] to-[#F59E0B] transition-all duration-700"
                style={{ width: `${probB}%` }}
              />
            </div>
          </div>

          {/* This Over */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
            <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--kb-text-muted)] shrink-0">
                This Over
              </span>
              <div className="flex items-center gap-1.5">
                {scorecard.currentOver.balls.length === 0 ? (
                  <span className="text-xs text-[var(--kb-text-muted)]">Waiting for ball 1…</span>
                ) : (
                  scorecard.currentOver.balls.map((b) => (
                    <BallChip key={b.seq} eventCode={b.eventCode} isWicket={b.isWicket} size="md" />
                  ))
                )}
                {Array.from({ length: Math.max(0, 6 - scorecard.currentOver.legalBalls) }).map((_, idx) => (
                  <span
                    key={`slot-${idx}`}
                    className="inline-flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-full border border-dashed border-[var(--kb-border-strong)]"
                    aria-hidden="true"
                  />
                ))}
              </div>
            </div>
            <span className="font-mono-num text-xs font-semibold text-[var(--kb-text-secondary)]">
              {scorecard.currentOver.runs} runs
            </span>
          </div>

          {/* 3 Clean Horizontal Glass Stat Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
            {scorecard.activeBatters.map((bat) => (
              <div
                key={bat.name}
                className="rounded-2xl kb-soft-tile px-3.5 py-2.5 flex items-center justify-between gap-2 hover:-translate-y-0.5"
              >
                <div className="min-w-0">
                  <div className="text-[13px] font-bold text-[var(--kb-text)] truncate">
                    {bat.name}
                    {bat.onStrike && (
                      <span className="ml-1 text-[var(--kb-indigo)]" aria-label="on strike">
                        *
                      </span>
                    )}
                  </div>
                  <div className="font-mono-num text-[11px] text-[var(--kb-text-muted)]">
                    SR {bat.strikeRate.toFixed(1)}
                  </div>
                </div>
                <div className="font-mono-num text-sm font-bold text-[var(--kb-indigo)] shrink-0">
                  {bat.runs}
                  <span className="text-[11px] font-medium text-[var(--kb-text-muted)] ml-0.5">
                    ({bat.balls})
                  </span>
                </div>
              </div>
            ))}

            <div className="rounded-2xl kb-soft-tile px-3.5 py-2.5 flex items-center justify-between gap-2 hover:-translate-y-0.5">
              <div className="min-w-0">
                <div className="text-[13px] font-bold text-[var(--kb-text)] truncate">
                  {scorecard.currentBowler.name}
                </div>
                <div className="font-mono-num text-[11px] text-[var(--kb-text-muted)]">
                  Econ {scorecard.currentBowler.economy.toFixed(2)}
                </div>
              </div>
              <div className="font-mono-num text-xs font-bold text-[var(--kb-text)] shrink-0">
                {scorecard.currentBowler.overs}-{scorecard.currentBowler.runs}-
                <span className="text-[var(--kb-crimson)]">{scorecard.currentBowler.wickets}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Photorealistic Aerial Wagon Wheel + 3D View */}
        <div className="lg:col-span-4 flex flex-col items-center justify-center lg:border-l border-[var(--kb-border)] lg:pl-6">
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
            theme={theme}
          />
        </Suspense>
      )}
    </section>
  );
};
