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
    <div className="space-y-5">
      {/* Innings Switcher with Flags */}
      <div className="flex flex-wrap items-center gap-3">
        {scorecard.innings.map((i) => {
          const active = selectedInn === i.innings;
          return (
            <button
              key={i.innings}
              type="button"
              onClick={() => setSelectedInn(i.innings)}
              className={`inline-flex items-center gap-2.5 rounded-full border px-4 py-2 text-xs font-semibold transition cursor-pointer font-mono-num ${
                active
                  ? 'bg-[#0B3D2E] border-[#0B3D2E] text-[#F6F3EC] shadow-sm'
                  : 'bg-white border-[#DFD8C8] text-[#334155] hover:border-[#0B3D2E]'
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

      {/* Batting Ledger */}
      <div className="rounded-2xl paper-card overflow-hidden">
        <div className="border-b border-[#E4DED0] bg-[#FAF7F0] px-5 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <TeamFlag code={inn.battingTeam.code} size="sm" />
            <h3 className="font-serif-display text-[15px] font-bold text-[#112240]">
              {inn.battingTeam.name} Batting
            </h3>
          </div>
          <span className="font-mono-num text-[11px] text-[#78716C]">
            Extras {inn.extras.total} (wd {inn.extras.wd}, nb {inn.extras.nb}, b {inn.extras.b}, lb {inn.extras.lb})
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-[#EDE7DA] text-[10px] font-semibold uppercase tracking-[0.14em] text-[#78716C]">
              <tr>
                <th className="px-5 sm:px-6 py-2.5">Batter</th>
                <th className="px-2.5 py-2.5 text-right">R</th>
                <th className="px-2.5 py-2.5 text-right">B</th>
                <th className="px-2.5 py-2.5 text-right">4s</th>
                <th className="px-2.5 py-2.5 text-right">6s</th>
                <th className="px-5 sm:px-6 py-2.5 text-right">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EBE0]">
              {inn.batters.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center font-serif-editorial italic text-base text-[#78716C]">
                    Innings has not commenced.
                  </td>
                </tr>
              ) : (
                inn.batters.map((b) => (
                  <tr key={b.name} className="hover:bg-[#FAF7F0] transition-colors">
                    <td className="px-5 sm:px-6 py-3">
                      <div className={`font-semibold ${b.isOut ? 'text-[#475569]' : 'text-[#112240]'}`}>
                        {b.name}
                        {!b.isOut && <span className="ml-1 text-[#9E222B]">*</span>}
                      </div>
                      <div className="text-[11px] text-[#78716C] mt-0.5">{b.dismissal}</div>
                    </td>
                    <td className="px-2.5 py-3 text-right font-mono-num font-bold text-[#112240]">
                      {b.runs}
                    </td>
                    <td className="px-2.5 py-3 text-right font-mono-num text-[#78716C]">{b.balls}</td>
                    <td className="px-2.5 py-3 text-right font-mono-num text-[#0B3D2E] font-medium">
                      {b.fours}
                    </td>
                    <td className="px-2.5 py-3 text-right font-mono-num text-[#B08D3B] font-semibold">
                      {b.sixes}
                    </td>
                    <td className="px-5 sm:px-6 py-3 text-right font-mono-num text-[#57534E]">
                      {b.strikeRate.toFixed(1)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bowling Ledger */}
      <div className="rounded-2xl paper-card overflow-hidden">
        <div className="border-b border-[#E4DED0] bg-[#FAF7F0] px-5 sm:px-6 py-3.5 flex items-center gap-2.5">
          <TeamFlag code={inn.bowlingTeam.code} size="sm" />
          <h3 className="font-serif-display text-[15px] font-bold text-[#112240]">
            {inn.bowlingTeam.name} Bowling
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-[#EDE7DA] text-[10px] font-semibold uppercase tracking-[0.14em] text-[#78716C]">
              <tr>
                <th className="px-5 sm:px-6 py-2.5">Bowler</th>
                <th className="px-2.5 py-2.5 text-right">O</th>
                <th className="px-2.5 py-2.5 text-right">R</th>
                <th className="px-2.5 py-2.5 text-right">W</th>
                <th className="px-5 sm:px-6 py-2.5 text-right">Econ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EBE0]">
              {inn.bowlers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-10 text-center font-serif-editorial italic text-base text-[#78716C]">
                    No bowling figures recorded.
                  </td>
                </tr>
              ) : (
                inn.bowlers.map((bw) => (
                  <tr key={bw.name} className="hover:bg-[#FAF7F0] transition-colors">
                    <td className="px-5 sm:px-6 py-3 font-semibold text-[#112240]">{bw.name}</td>
                    <td className="px-2.5 py-3 text-right font-mono-num text-[#334155]">{bw.overs}</td>
                    <td className="px-2.5 py-3 text-right font-mono-num text-[#57534E]">{bw.runs}</td>
                    <td className="px-2.5 py-3 text-right font-mono-num font-bold text-[#9E222B]">
                      {bw.wickets}
                    </td>
                    <td className="px-5 sm:px-6 py-3 text-right font-mono-num text-[#0B3D2E] font-medium">
                      {bw.economy.toFixed(2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Heritage Manhattan Chart */}
      <div className="rounded-2xl paper-card p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-serif-display text-[15px] font-bold text-[#112240]">
            Runs per Over (Manhattan)
          </h3>
          <span className="text-[11px] text-[#78716C] inline-flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-[#B08D3B]" /> 11+
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-[#0B3D2E]" /> 6–10
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#9E222B]" /> Wicket
            </span>
          </span>
        </div>

        {inn.oversSummary.length === 0 ? (
          <p className="text-xs text-[#78716C] py-8 text-center">No overs completed.</p>
        ) : (
          <div className="flex items-end gap-2.5 overflow-x-auto pb-2 h-40">
            {inn.oversSummary.map((o) => {
              const pct = Math.max(10, (o.runs / maxOverRuns) * 100);
              const color =
                o.bucket === '11+'
                  ? 'bg-[#C9A44C]'
                  : o.bucket === '6-10'
                    ? 'bg-[#0B3D2E]'
                    : 'bg-[#C9C1AF]';
              return (
                <div
                  key={o.over}
                  className="flex flex-col items-center gap-1.5 min-w-[26px] h-full justify-end"
                >
                  {o.wickets > 0 && (
                    <span
                      className="h-2 w-2 rounded-full bg-[#9E222B]"
                      title={`${o.wickets} wicket(s)`}
                    />
                  )}
                  <span className="font-mono-num text-[10px] font-semibold text-[#112240]">
                    {o.runs}
                  </span>
                  <div
                    className={`w-5 rounded-t-[4px] transition-all duration-300 ${color}`}
                    style={{ height: `${Math.min(72, pct * 0.72)}%` }}
                    title={`Over ${o.over}: ${o.runs} runs (${o.bucket})`}
                  />
                  <span className="font-mono-num text-[10px] text-[#78716C]">{o.over}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {inn.fallOfWickets.length > 0 && (
        <div className="rounded-2xl paper-card px-5 sm:px-6 py-4">
          <h3 className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#78716C] mb-2.5">
            Fall of Wickets
          </h3>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs font-mono-num text-[#334155]">
            {inn.fallOfWickets.map((f) => (
              <span key={f.wicket}>
                <span className="font-bold text-[#9E222B]">
                  {f.wicket}-{f.runs}
                </span>{' '}
                <span className="font-sans font-medium text-[#112240]">{f.batter}</span>{' '}
                <span className="text-[#78716C]">({f.over})</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
