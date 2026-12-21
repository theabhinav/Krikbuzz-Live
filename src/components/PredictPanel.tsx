import React, { useEffect, useState } from 'react';
import { Lock, Target, Trophy, CheckCircle2, Clock, Sparkles } from 'lucide-react';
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
  { value: '0-5', label: '0–5 runs', hint: 'Tight over / wicket' },
  { value: '6-10', label: '6–10 runs', hint: 'Steady rotation' },
  { value: '11+', label: '11+ runs', hint: 'Big hitting over' },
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
        text: `Locked in "${bucket}" for Innings ${target.innings}, Over ${target.over}!`,
      });
      onNotify(
        'Prediction Placed',
        `Over ${target.over}: ${bucket} runs (+10 exact, +3 adjacent)`
      );
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Could not place prediction.';
      setFeedback({ kind: 'err', text: msg });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Prediction Card */}
      <div className="rounded-2xl bg-[#111827] border border-[#1F2937] p-4">
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
              <Target className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
              Predict Over {target.over} (Innings {target.innings})
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              10 pts exact bucket • 3 pts adjacent bucket • locks on first ball
            </p>
          </div>
          {target.open ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#10B981]/15 border border-[#10B981]/40 px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#4edea3] shrink-0">
              <Clock className="h-3 w-3" />
              {target.ballsLeftInCurrentOver} ball{target.ballsLeftInCurrentOver === 1 ? '' : 's'} left
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 border border-red-500/40 px-2.5 py-0.5 text-[10px] font-bold uppercase text-red-300 shrink-0">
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
                className={`flex flex-col items-center justify-center rounded-xl border px-2 py-3 text-center transition cursor-pointer disabled:cursor-not-allowed ${
                  selected
                    ? 'bg-[#10B981]/20 border-[#10B981] text-[#4edea3]'
                    : disabled
                      ? 'bg-white/[0.02] border-[#1F2937] text-slate-500'
                      : 'bg-white/[0.03] border-[#1F2937] text-white hover:border-[#10B981]/60 hover:bg-[#10B981]/10'
                }`}
              >
                <span className="font-display text-sm sm:text-base font-bold tabular-nums">
                  {b.label}
                </span>
                <span className="text-[10px] text-slate-400 mt-0.5">{b.hint}</span>
                {selected && (
                  <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-[#4edea3]">
                    <CheckCircle2 className="h-3 w-3" /> Picked
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {!user && (
          <div className="mt-3 flex items-center justify-between rounded-xl bg-white/[0.03] border border-[#1F2937] px-3 py-2 text-xs text-slate-300">
            <span>Sign in to lock predictions & climb the leaderboard.</span>
            <button
              type="button"
              onClick={onOpenAuth}
              className="ml-2 rounded-lg bg-[#10B981] px-2.5 py-1 text-[11px] font-bold text-[#090D16] shrink-0 cursor-pointer"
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
                ? 'border-[#10B981]/40 bg-[#10B981]/10 text-[#4edea3]'
                : 'border-red-500/40 bg-red-500/10 text-red-300'
            }`}
          >
            {feedback.text}
          </div>
        )}
      </div>

      {/* Live Leaderboard */}
      <div className="rounded-2xl bg-[#111827] border border-[#1F2937] overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#1F2937] px-4 py-3">
          <h3 className="font-display text-sm font-semibold text-white flex items-center gap-2">
            <Trophy className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
            Live Fan Leaderboard
          </h3>
          <span className="text-[11px] text-slate-400">{leaderboard.length} predictors</span>
        </div>

        {leaderboard.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-slate-400">
            No predictions scored yet — be the first to predict Over {target.over}!
          </div>
        ) : (
          <ul className="divide-y divide-[#1F2937]">
            {leaderboard.map((row) => {
              const isMe = user?.id === row.userId;
              const rankColor =
                row.rank === 1
                  ? 'bg-[#F59E0B]/20 text-[#FBBF24] border-[#F59E0B]/50'
                  : row.rank === 2
                    ? 'bg-slate-400/20 text-slate-200 border-slate-400/40'
                    : row.rank === 3
                      ? 'bg-amber-800/30 text-amber-300 border-amber-700/50'
                      : 'bg-white/[0.04] text-slate-400 border-[#1F2937]';
              return (
                <li
                  key={row.userId}
                  className={`flex items-center justify-between px-4 py-2.5 text-sm ${
                    isMe ? 'bg-[#10B981]/10' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border font-display text-xs font-bold tabular-nums ${rankColor}`}
                    >
                      {row.rank}
                    </span>
                    <div className="min-w-0">
                      <div className="font-medium text-white truncate">
                        {row.name}
                        {isMe && (
                          <span className="ml-1.5 text-[10px] font-bold text-[#4edea3]">(You)</span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 tabular-nums">
                        {row.exactHits} exact • {row.closeHits} close • {row.totalPredictions} picks
                      </div>
                    </div>
                  </div>
                  <div className="font-display text-base font-bold text-[#FBBF24] tabular-nums">
                    {row.points}
                    <span className="ml-0.5 text-[10px] font-sans text-slate-400">pts</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* User Prediction History */}
      {user && myPredictions.length > 0 && (
        <div className="rounded-2xl bg-[#111827] border border-[#1F2937] overflow-hidden">
          <div className="flex items-center gap-2 border-b border-[#1F2937] px-4 py-3">
            <Sparkles className="h-3.5 w-3.5 text-[#4edea3]" aria-hidden="true" />
            <h3 className="font-display text-sm font-semibold text-white">Your Predictions</h3>
          </div>
          <ul className="divide-y divide-[#1F2937]">
            {myPredictions.slice(0, 10).map((p) => (
              <li key={p.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                <div>
                  <span className="font-semibold text-white tabular-nums">
                    Inn {p.innings} • Over {p.over}
                  </span>
                  <span className="ml-2 rounded bg-white/[0.06] px-1.5 py-0.5 font-display text-slate-200">
                    {p.bucket}
                  </span>
                </div>
                {p.status === 'pending' ? (
                  <span className="text-slate-400">Pending</span>
                ) : (
                  <span
                    className={`font-display font-bold tabular-nums ${
                      p.pointsAwarded === 10
                        ? 'text-[#4edea3]'
                        : p.pointsAwarded === 3
                          ? 'text-[#FBBF24]'
                          : 'text-slate-400'
                    }`}
                  >
                    {p.actualRuns} runs (+{p.pointsAwarded})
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
