import React, { useEffect, useState } from 'react';
import { Check, Clock, Lock, Trophy } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import type { LeaderboardEntry, PredictionRecord, Scorecard, User } from '../../types';

interface PredictPanelProps {
  matchId: string;
  scorecard: Scorecard;
  leaderboard: LeaderboardEntry[];
  user: User | null;
  predictionVersion?: number;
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
  predictionVersion = 0,
  onOpenAuth,
  onNotify,
}) => {
  const [myPredictions, setMyPredictions] = useState<PredictionRecord[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const target = scorecard.predictionTarget;

  useEffect(() => {
    if (scorecard.lastSeq === 0) {
      setFeedback(null);
      setMyPredictions([]);
    }
  }, [scorecard.lastSeq]);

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
  }, [
    matchId,
    user,
    scorecard.activeInnings,
    scorecard.currentOver.over,
    scorecard.status,
    scorecard.lastSeq === 0,
    predictionVersion,
  ]);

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
        text: `Locked "${bucket}" for Over ${target.over} (Innings ${target.innings}).`,
      });
      onNotify('Forecast Locked', `Over ${target.over}: ${bucket} runs`);
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to submit forecast.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const topTen = leaderboard.slice(0, 10);
  const myEntryOutsideTopTen =
    user && !topTen.some((r) => r.userId === user.id)
      ? leaderboard.find((r) => r.userId === user.id) || null
      : null;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl kb-card p-5">
        <div className="flex items-start justify-between gap-2 mb-3.5">
          <div>
            <h2 className="text-sm font-bold text-[var(--kb-text)]">
              {scorecard.status === 'completed'
                ? 'Match Complete'
                : `Over ${target.over} Forecast`}
              {scorecard.status !== 'completed' && target.innings !== scorecard.activeInnings && (
                <span className="ml-1.5 rounded-md bg-[var(--kb-indigo-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--kb-indigo)] align-middle">
                  Inn {target.innings}
                </span>
              )}
            </h2>
            <p className="text-[11px] text-[var(--kb-text-muted)] mt-0.5">
              {scorecard.status === 'completed'
                ? 'New match starting shortly…'
                : '10 pts exact • 3 pts adjacent • locks on ball 1'}
            </p>
          </div>
          {target.open ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--kb-surface-soft)] border border-[var(--kb-border)] px-2.5 py-0.5 font-mono-num text-[10px] font-semibold text-[var(--kb-text-secondary)] shrink-0">
              <Clock className="h-3 w-3 text-[var(--kb-indigo)]" />
              {target.ballsLeftInCurrentOver} left
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--kb-crimson-soft)] border border-[#BE123C]/25 px-2.5 py-0.5 text-[10px] font-bold text-[var(--kb-crimson)] shrink-0">
              <Lock className="h-3 w-3" />
              {scorecard.status === 'completed' ? 'Next Match' : 'Locked'}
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
                className={`flex flex-col items-center justify-center rounded-xl border px-2 py-3 text-center transition-all cursor-pointer disabled:cursor-not-allowed backdrop-blur-sm ${
                  selected
                    ? 'bg-[var(--kb-indigo-soft)] border-[#4F46E5] dark:border-[#818CF8] text-[var(--kb-indigo)] shadow-[inset_0_1px_0_var(--kb-specular),0_8px_18px_-10px_rgba(79,70,229,0.45)]'
                    : disabled
                      ? 'bg-[var(--kb-surface-muted)] border-[var(--kb-border)] text-[var(--kb-text-muted)] opacity-60'
                      : 'kb-soft-tile text-[var(--kb-text)] hover:-translate-y-0.5 hover:border-[#4F46E5]/55 hover:bg-[var(--kb-indigo-soft)]'
                }`}
              >
                <span className="font-mono-num text-sm font-bold">{b.label}</span>
                <span className="text-[10px] text-[var(--kb-text-muted)] mt-0.5">{b.hint}</span>
                {selected && (
                  <span className="mt-1 inline-flex items-center gap-0.5 text-[10px] font-bold text-[var(--kb-indigo)]">
                    <Check className="h-3 w-3" /> Picked
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {!user && (
          <div className="mt-3.5 flex items-center justify-between border-t border-[var(--kb-border)] pt-3 text-xs text-[var(--kb-text-muted)]">
            <span>Sign in to lock your picks.</span>
            <button
              type="button"
              onClick={onOpenAuth}
              className="ml-2 rounded-lg kb-btn-primary px-3 py-1 text-[11px] font-semibold cursor-pointer"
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
                ? 'border-[#10B981]/30 bg-[var(--kb-emerald-soft)] text-[var(--kb-emerald)]'
                : 'border-[#BE123C]/30 bg-[var(--kb-crimson-soft)] text-[var(--kb-crimson)]'
            }`}
          >
            {feedback.text}
          </div>
        )}
      </div>

      {/* Standings Leaderboard */}
      <div className="rounded-2xl kb-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--kb-border)] px-5 py-3.5">
          <h3 className="text-sm font-bold text-[var(--kb-text)] flex items-center gap-2">
            <Trophy className="h-4 w-4 text-[var(--kb-gold)]" aria-hidden="true" />
            Clubhouse Standings
          </h3>
          <span className="text-[11px] font-semibold text-[var(--kb-indigo)]">
            Top 10 Predictors
          </span>
        </div>

        {topTen.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-[var(--kb-text-muted)]">
            No predictions yet — call Over {target.over}!
          </div>
        ) : (
          <ul className="divide-y divide-[var(--kb-border)]">
            {topTen.map((row) => {
              const isMe = user?.id === row.userId;
              return (
                <li
                  key={row.userId}
                  className={`flex items-center justify-between px-5 py-3 text-xs ${
                    isMe ? 'bg-[var(--kb-indigo-soft)]/70' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg font-mono-num text-[11px] font-bold border ${
                        row.rank === 1
                          ? 'bg-[var(--kb-gold-soft)] border-[var(--kb-gold-fill)]/35 text-[var(--kb-gold)]'
                          : 'bg-[var(--kb-surface-soft)] border-[var(--kb-border)] text-[var(--kb-text-muted)]'
                      }`}
                    >
                      {row.rank}
                    </span>
                    <div className="min-w-0">
                      <div className="font-bold text-[var(--kb-text)] truncate">
                        {row.name}
                        {isMe && (
                          <span className="ml-1.5 text-[10px] font-semibold text-[var(--kb-indigo)]">
                            (You)
                          </span>
                        )}
                      </div>
                      <div className="font-mono-num text-[10px] text-[var(--kb-text-muted)]">
                        {row.exactHits} exact • {row.closeHits} adjacent
                      </div>
                    </div>
                  </div>
                  <div className="font-mono-num text-xs font-bold text-[var(--kb-text)]">
                    {row.points}
                    <span className="ml-0.5 font-sans font-medium text-[var(--kb-text-muted)]">
                      pts
                    </span>
                  </div>
                </li>
              );
            })}
            {myEntryOutsideTopTen && (
              <li className="flex items-center justify-between px-5 py-2.5 text-xs bg-[var(--kb-indigo-soft)]/70 border-t-2 border-[var(--kb-indigo-border)]">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg font-mono-num text-[11px] font-bold border bg-[var(--kb-surface-soft)] border-[var(--kb-border)] text-[var(--kb-indigo)]">
                    {myEntryOutsideTopTen.rank}
                  </span>
                  <div className="min-w-0">
                    <div className="font-bold text-[var(--kb-text)] truncate">
                      {myEntryOutsideTopTen.name}
                      <span className="ml-1.5 text-[10px] font-semibold text-[var(--kb-indigo)]">
                        (You)
                      </span>
                    </div>
                    <div className="font-mono-num text-[10px] text-[var(--kb-text-muted)]">
                      {myEntryOutsideTopTen.exactHits} exact • {myEntryOutsideTopTen.closeHits} adjacent
                    </div>
                  </div>
                </div>
                <div className="font-mono-num text-xs font-bold text-[var(--kb-text)]">
                  {myEntryOutsideTopTen.points}
                  <span className="ml-0.5 font-sans font-medium text-[var(--kb-text-muted)]">
                    pts
                  </span>
                </div>
              </li>
            )}
          </ul>
        )}
      </div>

      {user && myPredictions.length > 0 && (
        <div className="rounded-2xl kb-card overflow-hidden">
          <div className="border-b border-[var(--kb-border)] px-5 py-2.5">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--kb-text-muted)]">
              Your Predictions
            </h3>
          </div>
          <ul className="divide-y divide-[var(--kb-border)]">
            {myPredictions.slice(0, 8).map((p) => (
              <li key={p.id} className="flex items-center justify-between px-5 py-2.5 text-xs">
                <div className="flex items-center gap-2 font-mono-num">
                  <span className="font-semibold text-[var(--kb-text)]">
                    I{p.innings} • Ov {p.over}
                  </span>
                  <span className="text-[var(--kb-text-muted)]">{p.bucket}</span>
                </div>
                {p.status === 'pending' ? (
                  <span className="text-[11px] text-[var(--kb-text-muted)]">Pending</span>
                ) : (
                  <span
                    className={`font-mono-num font-bold ${
                      p.pointsAwarded === 10
                        ? 'text-[var(--kb-emerald)]'
                        : p.pointsAwarded === 3
                          ? 'text-[var(--kb-gold)]'
                          : 'text-[var(--kb-text-muted)]'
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
