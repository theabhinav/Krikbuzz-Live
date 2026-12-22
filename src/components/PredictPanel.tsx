import React, { useEffect, useState } from 'react';
import { Check, Clock, Lock, Trophy } from 'lucide-react';
import { api, ApiError } from '../api';
import type { LeaderboardEntry, PredictionRecord, Scorecard, User } from '../types';

interface PredictPanelProps {
  matchId: string;
  scorecard: Scorecard;
  leaderboard: LeaderboardEntry[];
  user: User | null;
  onOpenAuth: () => void;
  onNotify: (title: string, body: string) => void;
}

const BUCKETS: Array<{ value: '0-5' | '6-10' | '11+'; label: string; hint: string }> = [
  { value: '0-5', label: '0–5', hint: 'Tight' },
  { value: '6-10', label: '6–10', hint: 'Par over' },
  { value: '11+', label: '11+', hint: 'Big over' },
];

export const PredictPanel: React.FC<PredictPanelProps> = ({
  matchId,
  scorecard,
  leaderboard,
  user,
  onOpenAuth,
  onNotify,
}) => {
  const [myPredictions, setMyPredictions] = useState<PredictionRecord[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const target = scorecard.predictionTarget;

  useEffect(() => {
    if (!user) {
      setMyPredictions([]);
      return;
    }
    let active = true;
    api
      .getMyPredictions(matchId)
      .then((res) => {
        if (active) setMyPredictions(res.predictions);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [matchId, user, scorecard.currentOver.over, scorecard.lastSeq]);

  const existingForTarget = myPredictions.find(
    (p) => p.innings === target.innings && p.over === target.over
  );

  const handlePredict = async (bucket: '0-5' | '6-10' | '11+') => {
    if (!user) {
      onOpenAuth();
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await api.placePrediction(matchId, {
        innings: target.innings,
        over: target.over,
        bucket,
      });
      setMyPredictions((prev) => [res.prediction, ...prev]);
      setFeedback({
        kind: 'ok',
        text: `Selection saved — ${bucket} runs for Over ${target.over} (Innings ${target.innings}).`,
      });
      onNotify('Prediction Recorded', `Over ${target.over}: ${bucket} runs`);
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to submit prediction.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl paper-card p-5">
        <div className="flex items-start justify-between gap-2 mb-3.5">
          <div>
            <h2 className="font-serif-display text-base font-bold text-[#112240]">
              Over {target.over} Forecast
            </h2>
            <p className="text-[11px] text-[#78716C] mt-0.5">
              10 pts exact • 3 pts adjacent • locks on first ball
            </p>
          </div>
          {target.open ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#0B3D2E]/8 border border-[#0B3D2E]/20 px-2.5 py-0.5 font-mono-num text-[10px] font-semibold text-[#0B3D2E] shrink-0">
              <Clock className="h-3 w-3" />
              {target.ballsLeftInCurrentOver} left
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#9E222B]/10 border border-[#9E222B]/25 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#9E222B] shrink-0">
              <Lock className="h-3 w-3" />
              Locked
            </span>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2">
          {BUCKETS.map((b) => {
            const selected = existingForTarget?.bucket === b.value;
            const disabled = !target.open || Boolean(existingForTarget) || submitting;
            return (
              <button
                key={b.value}
                type="button"
                disabled={disabled}
                onClick={() => handlePredict(b.value)}
                className={`flex flex-col items-center justify-center rounded-xl border px-2 py-3.5 text-center transition cursor-pointer disabled:cursor-not-allowed ${
                  selected
                    ? 'bg-[#0B3D2E] border-[#0B3D2E] text-[#F6F3EC] shadow-sm'
                    : disabled
                      ? 'bg-[#F8F5EE] border-[#E8E2D4] text-[#A8A29E]'
                      : 'bg-[#FCFBF8] border-[#DFD8C8] text-[#112240] hover:border-[#0B3D2E] hover:bg-[#0B3D2E]/[0.04]'
                }`}
              >
                <span className="font-mono-num text-lg font-semibold">{b.label}</span>
                <span
                  className={`text-[10px] mt-0.5 ${
                    selected ? 'text-[#E6CF8E]' : 'text-[#78716C]'
                  }`}
                >
                  {b.hint}
                </span>
                {selected && (
                  <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-[#F6F3EC]">
                    <Check className="h-3 w-3" /> Locked
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {!user && (
          <div className="mt-3.5 flex items-center justify-between border-t border-[#EDE7DA] pt-3 text-xs text-[#57534E]">
            <span>Sign in to lock predictions.</span>
            <button
              type="button"
              onClick={onOpenAuth}
              className="ml-2 rounded-full bg-[#0B3D2E] px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#F6F3EC] cursor-pointer"
            >
              Sign In
            </button>
          </div>
        )}

        {feedback && (
          <div
            role="status"
            className={`mt-3 rounded-xl border px-3 py-2 text-xs font-medium ${
              feedback.kind === 'ok'
                ? 'border-[#0B3D2E]/25 bg-[#0B3D2E]/[0.06] text-[#0B3D2E]'
                : 'border-[#9E222B]/30 bg-[#9E222B]/[0.07] text-[#9E222B]'
            }`}
          >
            {feedback.text}
          </div>
        )}
      </div>

      {/* Clubhouse Standings */}
      <div className="rounded-2xl paper-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#E4DED0] bg-[#FAF7F0] px-5 py-3">
          <h3 className="font-serif-display text-sm font-bold text-[#112240] flex items-center gap-2">
            <Trophy className="h-3.5 w-3.5 text-[#B08D3B]" aria-hidden="true" />
            Clubhouse Standings
          </h3>
          <span className="font-mono-num text-[10px] font-medium text-[#78716C]">
            {leaderboard.length} ranked
          </span>
        </div>

        {leaderboard.length === 0 ? (
          <div className="px-5 py-8 text-center font-serif-editorial italic text-[15px] text-[#78716C]">
            No predictions settled yet.
          </div>
        ) : (
          <ul className="divide-y divide-[#EDE7DA]">
            {leaderboard.map((row) => {
              const isMe = user?.id === row.userId;
              return (
                <li
                  key={row.userId}
                  className={`flex items-center justify-between px-5 py-3 text-sm ${
                    isMe ? 'bg-[#0B3D2E]/[0.05]' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`font-mono-num text-xs font-semibold w-5 text-center shrink-0 ${
                        row.rank === 1 ? 'text-[#B08D3B]' : 'text-[#78716C]'
                      }`}
                    >
                      {String(row.rank).padStart(2, '0')}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-[#112240] truncate">
                        {row.name}
                        {isMe && (
                          <span className="ml-1.5 text-[10px] font-semibold text-[#0B3D2E]">
                            (You)
                          </span>
                        )}
                      </div>
                      <div className="font-mono-num text-[10px] text-[#78716C]">
                        {row.exactHits} exact • {row.closeHits} adjacent
                      </div>
                    </div>
                  </div>
                  <div className="font-mono-num text-sm font-bold text-[#0B3D2E]">
                    {row.points}
                    <span className="ml-0.5 text-[10px] font-normal text-[#78716C]">pts</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {user && myPredictions.length > 0 && (
        <div className="rounded-2xl paper-card overflow-hidden">
          <div className="border-b border-[#E4DED0] bg-[#FAF7F0] px-5 py-2.5">
            <h3 className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#57534E]">
              Your Ledger
            </h3>
          </div>
          <ul className="divide-y divide-[#EDE7DA]">
            {myPredictions.slice(0, 8).map((p) => (
              <li key={p.id} className="flex items-center justify-between px-5 py-2.5 text-xs">
                <div className="flex items-center gap-2 font-mono-num">
                  <span className="font-semibold text-[#112240]">
                    I{p.innings} • Ov {p.over}
                  </span>
                  <span className="text-[#78716C]">{p.bucket}</span>
                </div>
                {p.status === 'pending' ? (
                  <span className="text-[11px] text-[#78716C]">Pending</span>
                ) : (
                  <span
                    className={`font-mono-num font-bold ${
                      p.pointsAwarded === 10
                        ? 'text-[#0B3D2E]'
                        : p.pointsAwarded === 3
                          ? 'text-[#B08D3B]'
                          : 'text-[#94A3B8]'
                    }`}
                  >
                    {p.actualRuns}r (+{p.pointsAwarded})
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
