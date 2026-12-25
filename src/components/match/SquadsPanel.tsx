import React, { useState } from 'react';
import { Award, Shield, Sparkles, UserCheck } from 'lucide-react';
import type { BatterStats, BowlerStats, Scorecard } from '../../types';
import { TeamFlag } from './TeamFlag';

interface SquadsPanelProps {
  scorecard: Scorecard;
}

interface PlayerProfile {
  fullName: string;
  role: 'Batter' | 'All-Rounder' | 'Wicketkeeper' | 'Bowler';
  batStyle: string;
  bowlStyle: string;
  tag?: 'C' | 'WK' | 'C • WK';
}

const PLAYER_PROFILES: Record<string, PlayerProfile> = {
  // India (IND)
  'R. Sharma': { fullName: 'Rohit Sharma', role: 'Batter', batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak', tag: 'C' },
  'Y. Jaiswal': { fullName: 'Yashasvi Jaiswal', role: 'Batter', batStyle: 'Left-hand bat', bowlStyle: 'Legbreak googly' },
  'V. Kohli': { fullName: 'Virat Kohli', role: 'Batter', batStyle: 'Right-hand bat', bowlStyle: 'Right-arm medium' },
  'S. Yadav': { fullName: 'Suryakumar Yadav', role: 'Batter', batStyle: 'Right-hand bat', bowlStyle: 'Right-arm medium' },
  'R. Pant': { fullName: 'Rishabh Pant', role: 'Wicketkeeper', batStyle: 'Left-hand bat', bowlStyle: 'Wicketkeeper', tag: 'WK' },
  'H. Pandya': { fullName: 'Hardik Pandya', role: 'All-Rounder', batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast-medium' },
  'R. Jadeja': { fullName: 'Ravindra Jadeja', role: 'All-Rounder', batStyle: 'Left-hand bat', bowlStyle: 'Slow left-arm orthodox' },
  'A. Patel': { fullName: 'Axar Patel', role: 'All-Rounder', batStyle: 'Left-hand bat', bowlStyle: 'Slow left-arm orthodox' },
  'J. Bumrah': { fullName: 'Jasprit Bumrah', role: 'Bowler', batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast' },
  'M. Siraj': { fullName: 'Mohammed Siraj', role: 'Bowler', batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast' },
  'A. Singh': { fullName: 'Arshdeep Singh', role: 'Bowler', batStyle: 'Left-hand bat', bowlStyle: 'Left-arm fast-medium' },

  // Australia (AUS)
  'T. Head': { fullName: 'Travis Head', role: 'Batter', batStyle: 'Left-hand bat', bowlStyle: 'Right-arm offbreak' },
  'M. Marsh': { fullName: 'Mitchell Marsh', role: 'All-Rounder', batStyle: 'Right-hand bat', bowlStyle: 'Right-arm medium', tag: 'C' },
  'J. Inglis': { fullName: 'Josh Inglis', role: 'Wicketkeeper', batStyle: 'Right-hand bat', bowlStyle: 'Wicketkeeper', tag: 'WK' },
  'G. Maxwell': { fullName: 'Glenn Maxwell', role: 'All-Rounder', batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
  'M. Stoinis': { fullName: 'Marcus Stoinis', role: 'All-Rounder', batStyle: 'Right-hand bat', bowlStyle: 'Right-arm medium' },
  'T. David': { fullName: 'Tim David', role: 'Batter', batStyle: 'Right-hand bat', bowlStyle: 'Right-arm offbreak' },
  'M. Wade': { fullName: 'Matthew Wade', role: 'Wicketkeeper', batStyle: 'Left-hand bat', bowlStyle: 'Wicketkeeper' },
  'P. Cummins': { fullName: 'Pat Cummins', role: 'Bowler', batStyle: 'Right-hand bat', bowlStyle: 'Right-arm fast' },
  'M. Starc': { fullName: 'Mitchell Starc', role: 'Bowler', batStyle: 'Left-hand bat', bowlStyle: 'Left-arm fast' },
  'A. Zampa': { fullName: 'Adam Zampa', role: 'Bowler', batStyle: 'Right-hand bat', bowlStyle: 'Right-arm legbreak' },
  'J. Hazlewood': { fullName: 'Josh Hazlewood', role: 'Bowler', batStyle: 'Left-hand bat', bowlStyle: 'Right-arm fast-medium' },
};

const ROLE_STYLES: Record<PlayerProfile['role'], string> = {
  Batter: 'bg-[var(--kb-indigo-soft)] border-[var(--kb-indigo-border)] text-[var(--kb-indigo)]',
  'All-Rounder': 'bg-[var(--kb-gold-soft)] border-[var(--kb-gold-fill)]/35 text-[var(--kb-gold)]',
  Wicketkeeper: 'bg-[var(--kb-emerald-soft)] border-emerald-500/30 text-[var(--kb-emerald)]',
  Bowler: 'bg-sky-500/12 border-sky-500/30 text-sky-700 dark:text-sky-300',
};

function getInitials(name: string): string {
  const parts = name.replace(/\./g, '').trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || parts[0]?.[1] || '')).toUpperCase();
}

export const SquadsPanel: React.FC<SquadsPanelProps> = ({ scorecard }) => {
  const [filter, setFilter] = useState<'both' | string>('both');

  const squads = scorecard.squads || {};
  const teams = [scorecard.teamA, scorecard.teamB];

  // Index live stats by player name across both innings
  const batByName = new Map<string, BatterStats>();
  const bowlByName = new Map<string, BowlerStats>();
  for (const inn of scorecard.innings) {
    for (const b of inn.batters) batByName.set(b.name, b);
    for (const bw of inn.bowlers) bowlByName.set(bw.name, bw);
  }

  const activeBatterNames = new Set(scorecard.activeBatters.map((b) => b.name));
  const currentBowlerName = scorecard.currentBowler?.name;
  const visibleTeams = filter === 'both' ? teams : teams.filter((t) => t.code === filter);

  return (
    <div className="space-y-4">
      {/* Header + Team Filter */}
      <div className="rounded-2xl kb-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#6366F1] to-[#4338CA] text-white shadow-[0_8px_18px_-6px_rgba(79,70,229,0.5)]">
            <UserCheck className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[var(--kb-text)]">
              Playing XI &amp; Squad Details
            </h2>
            <p className="text-[11px] sm:text-xs text-[var(--kb-text-muted)]">
              Separated by team with player roles, styles &amp; live match stats.
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl kb-nav-track p-1">
          <button
            type="button"
            onClick={() => setFilter('both')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              filter === 'both' ? 'kb-nav-pill-active' : 'text-[var(--kb-text-muted)] hover:text-[var(--kb-text)]'
            }`}
          >
            Both
          </button>
          {teams.map((t) => (
            <button
              key={t.code}
              type="button"
              onClick={() => setFilter(t.code)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                filter === t.code ? 'kb-nav-pill-active' : 'text-[var(--kb-text-muted)] hover:text-[var(--kb-text)]'
              }`}
            >
              <TeamFlag code={t.code} size="sm" />
              {t.code}
            </button>
          ))}
        </div>
      </div>

      {/* Team Squad Columns */}
      <div className={`grid grid-cols-1 ${visibleTeams.length > 1 ? 'xl:grid-cols-2' : ''} gap-4`}>
        {visibleTeams.map((team) => {
          const players = squads[team.code] || [];
          const isTeamA = team.code === scorecard.teamA.code;

          return (
            <section
              key={team.code}
              aria-label={`${team.name} squad`}
              className="rounded-2xl kb-card overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-[var(--kb-border)] px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <TeamFlag code={team.code} size="md" />
                  <div>
                    <h3 className="text-sm font-extrabold text-[var(--kb-text)] flex items-center gap-2">
                      {team.name}
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold border ${
                          isTeamA
                            ? 'bg-[var(--kb-indigo-soft)] border-[var(--kb-indigo-border)] text-[var(--kb-indigo)]'
                            : 'bg-[var(--kb-gold-soft)] border-[var(--kb-gold-fill)]/35 text-[var(--kb-gold)]'
                        }`}
                      >
                        {team.code}
                      </span>
                    </h3>
                    <p className="text-[11px] text-[var(--kb-text-muted)]">
                      Official Playing XI • {scorecard.format}
                    </p>
                  </div>
                </div>
                <span className="rounded-full kb-glass-pill px-2.5 py-0.5 font-mono-num text-[10.5px] font-semibold text-[var(--kb-text-secondary)]">
                  {players.length} Players
                </span>
              </div>

              <ul className="divide-y divide-[var(--kb-border)]">
                {players.map((shortName, idx) => {
                  const prof = PLAYER_PROFILES[shortName] || {
                    fullName: shortName,
                    role: 'Batter',
                    batStyle: 'Right-hand bat',
                    bowlStyle: '—',
                  };
                  const bat = batByName.get(shortName);
                  const bowl = bowlByName.get(shortName);
                  const isBattingNow =
                    activeBatterNames.has(shortName) && scorecard.status !== 'completed';
                  const isBowlingNow =
                    currentBowlerName === shortName && scorecard.status !== 'completed';

                  return (
                    <li
                      key={shortName}
                      className={`px-4 sm:px-5 py-3 flex items-center justify-between gap-3 transition-colors hover:bg-white/35 dark:hover:bg-white/[0.04] ${
                        isBattingNow || isBowlingNow ? 'bg-[var(--kb-indigo-soft)]/30' : ''
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[11px] font-extrabold border shadow-sm ${
                            isTeamA
                              ? 'bg-[#4338CA]/12 dark:bg-[#6366F1]/22 border-[var(--kb-indigo-border)] text-[var(--kb-indigo)]'
                              : 'bg-[#D97706]/12 dark:bg-[#F59E0B]/20 border-[var(--kb-gold-fill)]/35 text-[var(--kb-gold)]'
                          }`}
                        >
                          {getInitials(prof.fullName)}
                        </span>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[13px] font-bold text-[var(--kb-text)] truncate">
                              {prof.fullName}
                            </span>
                            {prof.tag && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-[var(--kb-gold-soft)] border border-[var(--kb-gold-fill)]/40 px-1.5 py-0 text-[9.5px] font-bold text-[var(--kb-gold)]">
                                {prof.tag === 'C' ? <Award className="h-2.5 w-2.5" /> : <Shield className="h-2.5 w-2.5" />}
                                {prof.tag}
                              </span>
                            )}
                            {isBattingNow && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-[var(--kb-emerald-soft)] border border-emerald-500/30 px-1.5 py-0 text-[9px] font-bold text-[var(--kb-emerald)]">
                                <Sparkles className="h-2.5 w-2.5" /> Batting
                              </span>
                            )}
                            {isBowlingNow && (
                              <span className="inline-flex items-center gap-0.5 rounded-full kb-pill-indigo px-1.5 py-0 text-[9px] font-bold">
                                Bowling
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-[var(--kb-text-muted)]">
                            <span
                              className={`inline-block rounded-full border px-1.5 py-0 text-[9.5px] font-semibold ${ROLE_STYLES[prof.role]}`}
                            >
                              {prof.role}
                            </span>
                            <span>{prof.batStyle}</span>
                            {prof.role !== 'Batter' && (
                              <>
                                <span>•</span>
                                <span>{prof.bowlStyle}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Live Match Stats */}
                      <div className="text-right shrink-0 font-mono-num">
                        {bat && (
                          <div className="text-xs font-bold text-[var(--kb-text)]">
                            {bat.runs}
                            {!bat.isOut && <span className="text-[var(--kb-indigo)]">*</span>}{' '}
                            <span className="text-[10.5px] font-normal text-[var(--kb-text-muted)]">
                              ({bat.balls})
                            </span>
                          </div>
                        )}
                        {bowl && (
                          <div className="text-[10.5px] font-semibold text-[var(--kb-text-secondary)]">
                            {bowl.wickets}/{bowl.runs}{' '}
                            <span className="font-normal text-[var(--kb-text-muted)]">
                              ({bowl.overs})
                            </span>
                          </div>
                        )}
                        {!bat && !bowl && (
                          <span className="text-[10px] font-sans text-[var(--kb-text-muted)]">
                            #{idx + 1} XI
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
};
