import React, { useState } from 'react';
import type { Scorecard } from '../types';
import { TeamFlag } from './TeamFlag';

interface ScorecardPanelProps {
  scorecard: Scorecard;
}

export const ScorecardPanel: React.FC<ScorecardPanelProps> = ({ scorecard }) => {
  const [selectedInn, setSelectedInn] = useState<number>(scorecard.activeInnings);
  const inn = scorecard.innings[selectedInn - 1] || scorecard.innings[0];
  const maxOverRuns = Math.max(12, ...inn.oversSummary.map((o) => o.runs));

  return (
    <div className="space-y-4">
      {/* Innings Switcher */}
      <div className="flex flex-wrap items-center gap-2.5">
        {scorecard.innings.map((i) => {
          const active = selectedInn === i.innings;
          return (
            <button
              key={i.innings}
              type="button"
              onClick={() => setSelectedInn(i.innings)}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition cursor-pointer font-mono-num ${
                active
                  ? 'bg-[#4338CA] dark:bg-[#6366F1] border-transparent text-white shadow-sm'
                  : 'bg-[var(--kb-surface)] border-[var(--kb-border)] text-[var(--kb-text-secondary)] hover:border-[var(--kb-indigo-border)]'
              }`}
            >
              <TeamFlag code={i.battingTeam.code} size="sm" />
              <span className="font-sans">{i.battingTeam.name}</span>
              <span>
                {i.runs}/{i.wickets} ({i.overs})
              </span>
            </button>
          );
        })}
      </div>

      {/* Batting Table */}
      <div className="rounded-2xl kb-card overflow-hidden">
        <div className="border-b border-[var(--kb-border)] px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <TeamFlag code={inn.battingTeam.code} size="sm" />
            <h3 className="text-sm font-bold text-[var(--kb-text)]">
              {inn.battingTeam.name} Batting
            </h3>
          </div>
          <span className="font-mono-num text-[11px] text-[var(--kb-text-muted)]">
            Extras {inn.extras.total} (wd {inn.extras.wd}, nb {inn.extras.nb}, b {inn.extras.b}, lb {inn.extras.lb})
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-[var(--kb-border)] text-[10px] font-bold uppercase tracking-wider text-[var(--kb-text-muted)]">
              <tr>
                <th className="px-5 py-2.5">Batter</th>
                <th className="px-2.5 py-2.5 text-right">R</th>
                <th className="px-2.5 py-2.5 text-right">B</th>
                <th className="px-2.5 py-2.5 text-right">4s</th>
                <th className="px-2.5 py-2.5 text-right">6s</th>
                <th className="px-5 py-2.5 text-right">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--kb-border)]">
              {inn.batters.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-xs text-[var(--kb-text-muted)]">
                    Innings has not started yet.
                  </td>
                </tr>
              ) : (
                inn.batters.map((b) => (
                  <tr key={b.name} className="hover:bg-[var(--kb-surface-muted)] transition-colors">
                    <td className="px-5 py-3">
                      <div className={`font-semibold ${b.isOut ? 'text-[var(--kb-text-secondary)]' : 'text-[var(--kb-text)]'}`}>
                        {b.name}
                        {!b.isOut && <span className="ml-1 text-[var(--kb-indigo)]">*</span>}
                      </div>
                      <div className="text-[11px] text-[var(--kb-text-muted)] mt-0.5">{b.dismissal}</div>
                    </td>
                    <td className="px-2.5 py-3 text-right font-mono-num font-bold text-[var(--kb-text)]">
                      {b.runs}
                    </td>
                    <td className="px-2.5 py-3 text-right font-mono-num text-[var(--kb-text-muted)]">{b.balls}</td>
                    <td className="px-2.5 py-3 text-right font-mono-num text-[var(--kb-indigo)] font-semibold">
                      {b.fours}
                    </td>
                    <td className="px-2.5 py-3 text-right font-mono-num text-[var(--kb-gold)] font-semibold">
                      {b.sixes}
                    </td>
                    <td className="px-5 py-3 text-right font-mono-num text-[var(--kb-text-secondary)]">
                      {b.strikeRate.toFixed(1)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bowling Table */}
      <div className="rounded-2xl kb-card overflow-hidden">
        <div className="border-b border-[var(--kb-border)] px-5 py-3.5 flex items-center gap-2.5">
          <TeamFlag code={inn.bowlingTeam.code} size="sm" />
          <h3 className="text-sm font-bold text-[var(--kb-text)]">
            {inn.bowlingTeam.name} Bowling
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-[var(--kb-border)] text-[10px] font-bold uppercase tracking-wider text-[var(--kb-text-muted)]">
              <tr>
                <th className="px-5 py-2.5">Bowler</th>
                <th className="px-2.5 py-2.5 text-right">O</th>
                <th className="px-2.5 py-2.5 text-right">R</th>
                <th className="px-2.5 py-2.5 text-right">W</th>
                <th className="px-5 py-2.5 text-right">Econ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--kb-border)]">
              {inn.bowlers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-10 text-center text-xs text-[var(--kb-text-muted)]">
                    No bowling figures recorded.
                  </td>
                </tr>
              ) : (
                inn.bowlers.map((bw) => (
                  <tr key={bw.name} className="hover:bg-[var(--kb-surface-muted)] transition-colors">
                    <td className="px-5 py-3 font-semibold text-[var(--kb-text)]">{bw.name}</td>
                    <td className="px-2.5 py-3 text-right font-mono-num text-[var(--kb-text-secondary)]">{bw.overs}</td>
                    <td className="px-2.5 py-3 text-right font-mono-num text-[var(--kb-text-muted)]">{bw.runs}</td>
                    <td className="px-2.5 py-3 text-right font-mono-num font-bold text-[var(--kb-crimson)]">
                      {bw.wickets}
                    </td>
                    <td className="px-5 py-3 text-right font-mono-num text-[var(--kb-text-secondary)]">
                      {bw.economy.toFixed(2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Runs per Over (Manhattan) */}
      <div className="rounded-2xl kb-card p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-bold text-[var(--kb-text)]">Runs per Over (Manhattan)</h3>
          <span className="text-[11px] text-[var(--kb-text-muted)] inline-flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-[#C99A2E]" /> 11+
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-[#4F46E5]" /> 6–10
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#BE123C]" /> Wicket
            </span>
          </span>
        </div>

        {inn.oversSummary.length === 0 ? (
          <p className="text-xs text-[var(--kb-text-muted)] py-8 text-center">No overs completed.</p>
        ) : (
          <div className="flex items-end gap-2.5 overflow-x-auto pb-2 h-40">
            {inn.oversSummary.map((o) => {
              const pct = Math.max(10, (o.runs / maxOverRuns) * 100);
              const color =
                o.bucket === '11+'
                  ? 'bg-[#C99A2E] dark:bg-[#F59E0B]'
                  : o.bucket === '6-10'
                    ? 'bg-[#4F46E5] dark:bg-[#818CF8]'
                    : 'bg-[var(--kb-border-strong)]';
              return (
                <div
                  key={o.over}
                  className="flex flex-col items-center gap-1.5 min-w-[26px] h-full justify-end"
                >
                  {o.wickets > 0 && (
                    <span
                      className="h-2 w-2 rounded-full bg-[#BE123C]"
                      title={`${o.wickets} wicket(s)`}
                    />
                  )}
                  <span className="font-mono-num text-[10px] font-semibold text-[var(--kb-text)]">
                    {o.runs}
                  </span>
                  <div
                    className={`w-5 rounded-t-[4px] transition-all duration-300 ${color}`}
                    style={{ height: `${Math.min(72, pct * 0.72)}%` }}
                    title={`Over ${o.over}: ${o.runs} runs (${o.bucket})`}
                  />
                  <span className="font-mono-num text-[10px] text-[var(--kb-text-muted)]">{o.over}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {inn.fallOfWickets.length > 0 && (
        <div className="rounded-2xl kb-card px-5 py-4">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--kb-text-muted)] mb-2.5">
            Fall of Wickets
          </h3>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs font-mono-num">
            {inn.fallOfWickets.map((f) => (
              <span key={f.wicket}>
                <span className="font-bold text-[var(--kb-crimson)]">
                  {f.wicket}-{f.runs}
                </span>{' '}
                <span className="font-sans font-semibold text-[var(--kb-text)]">{f.batter}</span>{' '}
                <span className="text-[var(--kb-text-muted)]">({f.over})</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
