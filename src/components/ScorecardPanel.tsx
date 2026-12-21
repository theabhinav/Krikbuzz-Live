import React, { useState } from 'react';
import { BarChart3 } from 'lucide-react';
import type { Scorecard } from '../types';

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
      <div className="flex items-center gap-2">
        {scorecard.innings.map((i) => (
          <button
            key={i.innings}
            type="button"
            onClick={() => setSelectedInn(i.innings)}
            className={`flex-1 rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer tabular-nums ${
              selectedInn === i.innings
                ? 'bg-[#10B981]/15 border-[#10B981]/50 text-[#4edea3]'
                : 'bg-[#111827] border-[#1F2937] text-slate-400 hover:text-white'
            }`}
          >
            Inn {i.innings}: {i.battingTeam.code} {i.runs}/{i.wickets} ({i.overs})
          </button>
        ))}
      </div>

      {/* Batting Table */}
      <div className="rounded-2xl bg-[#111827] border border-[#1F2937] overflow-hidden">
        <div className="border-b border-[#1F2937] px-4 py-3 flex items-center justify-between">
          <h3 className="font-display text-sm font-semibold text-white">
            {inn.battingTeam.name} Batting
          </h3>
          <span className="text-xs font-semibold text-slate-400 tabular-nums">
            Extras {inn.extras.total} (wd {inn.extras.wd}, nb {inn.extras.nb}, b {inn.extras.b}, lb {inn.extras.lb})
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#1F2937] text-[10px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-2 font-semibold">Batter</th>
                <th className="px-2 py-2 font-semibold text-right">R</th>
                <th className="px-2 py-2 font-semibold text-right">B</th>
                <th className="px-2 py-2 font-semibold text-right">4s</th>
                <th className="px-2 py-2 font-semibold text-right">6s</th>
                <th className="px-4 py-2 font-semibold text-right">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1F2937]/70">
              {inn.batters.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                    Innings has not started yet.
                  </td>
                </tr>
              ) : (
                inn.batters.map((b) => (
                  <tr key={b.name} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-2.5">
                      <div className={`font-medium ${b.isOut ? 'text-slate-300' : 'text-white'}`}>
                        {b.name}
                        {!b.isOut && <span className="ml-1 text-[#10B981]">*</span>}
                      </div>
                      <div className="text-[10px] text-slate-500">{b.dismissal}</div>
                    </td>
                    <td className="px-2 py-2.5 text-right font-display font-bold text-white tabular-nums">
                      {b.runs}
                    </td>
                    <td className="px-2 py-2.5 text-right text-slate-400 tabular-nums">{b.balls}</td>
                    <td className="px-2 py-2.5 text-right text-slate-400 tabular-nums">{b.fours}</td>
                    <td className="px-2 py-2.5 text-right text-[#FBBF24] tabular-nums">{b.sixes}</td>
                    <td className="px-4 py-2.5 text-right text-slate-300 tabular-nums">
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
      <div className="rounded-2xl bg-[#111827] border border-[#1F2937] overflow-hidden">
        <div className="border-b border-[#1F2937] px-4 py-3">
          <h3 className="font-display text-sm font-semibold text-white">
            {inn.bowlingTeam.name} Bowling
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#1F2937] text-[10px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-2 font-semibold">Bowler</th>
                <th className="px-2 py-2 font-semibold text-right">O</th>
                <th className="px-2 py-2 font-semibold text-right">R</th>
                <th className="px-2 py-2 font-semibold text-right">W</th>
                <th className="px-4 py-2 font-semibold text-right">Econ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1F2937]/70">
              {inn.bowlers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                    No bowling figures recorded yet.
                  </td>
                </tr>
              ) : (
                inn.bowlers.map((bw) => (
                  <tr key={bw.name} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-2.5 font-medium text-white">{bw.name}</td>
                    <td className="px-2 py-2.5 text-right text-slate-300 tabular-nums">{bw.overs}</td>
                    <td className="px-2 py-2.5 text-right text-slate-300 tabular-nums">{bw.runs}</td>
                    <td className="px-2 py-2.5 text-right font-display font-bold text-[#EF4444] tabular-nums">
                      {bw.wickets}
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-300 tabular-nums">
                      {bw.economy.toFixed(2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Manhattan Chart (Over-by-Over Runs) */}
      <div className="rounded-2xl bg-[#111827] border border-[#1F2937] p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-display text-sm font-semibold text-white flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
            Over-by-Over Runs (Manhattan)
          </h3>
          <span className="text-[10px] text-slate-400">Red dot = wicket over</span>
        </div>

        {inn.oversSummary.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">No completed overs yet.</p>
        ) : (
          <div className="flex items-end gap-2 overflow-x-auto pb-2 h-36">
            {inn.oversSummary.map((o) => {
              const pct = Math.max(8, (o.runs / maxOverRuns) * 100);
              const color =
                o.bucket === '11+'
                  ? 'bg-[#F59E0B]'
                  : o.bucket === '6-10'
                    ? 'bg-[#10B981]'
                    : 'bg-slate-600';
              return (
                <div key={o.over} className="flex flex-col items-center gap-1 min-w-[26px] h-full justify-end">
                  {o.wickets > 0 && (
                    <span className="h-2 w-2 rounded-full bg-[#EF4444]" title={`${o.wickets} wicket(s)`} />
                  )}
                  <span className="text-[10px] font-bold text-slate-300 tabular-nums">{o.runs}</span>
                  <div
                    className={`w-5 rounded-t-md transition-all duration-300 ${color}`}
                    style={{ height: `${Math.min(72, pct * 0.72)}%` }}
                    title={`Over ${o.over}: ${o.runs} runs (${o.bucket})`}
                  />
                  <span className="text-[10px] text-slate-500 tabular-nums">{o.over}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Fall of Wickets */}
      {inn.fallOfWickets.length > 0 && (
        <div className="rounded-2xl bg-[#111827] border border-[#1F2937] p-4">
          <h3 className="font-display text-sm font-semibold text-white mb-2">Fall of Wickets</h3>
          <div className="flex flex-wrap gap-2">
            {inn.fallOfWickets.map((f) => (
              <span
                key={f.wicket}
                className="rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-[11px] text-slate-200 tabular-nums"
              >
                <strong className="text-red-300">
                  {f.wicket}-{f.runs}
                </strong>{' '}
                {f.batter} ({f.over})
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
