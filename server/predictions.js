import crypto from 'node:crypto';
import {
  getDb,
  getAllMatchBalls,
  getMatchRow,
  isUniqueConstraintError,
} from './db.js';
import { computeScorecard, scorePredictionBucket } from './cricket.js';

export const VALID_BUCKETS = ['0-5', '6-10', '11+'];

export async function createPrediction({ matchId, userId, innings, over, bucket }) {
  const db = await getDb();
  const match = await getMatchRow(db, matchId);
  if (!match) {
    return { status: 404, error: 'Match not found.' };
  }

  const innNum = Number(innings);
  const overNum = Number(over);
  const cleanBucket = String(bucket || '').trim();

  if (![1, 2].includes(innNum)) {
    return { status: 400, error: 'innings must be 1 or 2.' };
  }
  if (!Number.isInteger(overNum) || overNum < 1 || overNum > Number(match.max_overs)) {
    return {
      status: 400,
      error: `over must be an integer between 1 and ${match.max_overs}.`,
    };
  }
  if (!VALID_BUCKETS.includes(cleanBucket)) {
    return { status: 400, error: 'bucket must be one of "0-5", "6-10", or "11+".' };
  }

  const balls = await getAllMatchBalls(db, matchId);
  const scorecard = computeScorecard(match, balls);

  // Lock rule: once ANY ball in (innings, over) has been bowled, or match moved past it, predictions are locked.
  const overStarted = balls.some((b) => b.innings === innNum && b.over === overNum);
  const inningsPassed = scorecard.activeInnings > innNum;
  if (overStarted || inningsPassed || scorecard.status === 'completed') {
    return {
      status: 409,
      error: `Predictions for innings ${innNum}, over ${overNum} are locked because the over has already started.`,
    };
  }

  // Duplicate check (also guarded by UNIQUE constraint)
  const existing = await db.get(
    `SELECT id FROM predictions
     WHERE match_id = ? AND user_id = ? AND innings = ? AND over_num = ?`,
    [matchId, userId, innNum, overNum]
  );
  if (existing) {
    return {
      status: 409,
      error: `You already placed a prediction for innings ${innNum}, over ${overNum}.`,
    };
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    await db.run(
      `INSERT INTO predictions (id, match_id, user_id, innings, over_num, bucket, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`,
      [id, matchId, userId, innNum, overNum, cleanBucket, now]
    );
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return {
        status: 409,
        error: `You already placed a prediction for innings ${innNum}, over ${overNum}.`,
      };
    }
    throw err;
  }

  return {
    status: 201,
    prediction: {
      id,
      matchId,
      userId,
      innings: innNum,
      over: overNum,
      bucket: cleanBucket,
      status: 'pending',
      pointsAwarded: null,
      actualRuns: null,
      actualBucket: null,
      createdAt: now,
    },
  };
}

export async function scoreCompletedOver(db, matchId, innings, overNum, actualRuns) {
  const pending = await db.all(
    `SELECT p.id, p.user_id, p.bucket, u.name AS user_name
     FROM predictions p
     JOIN users u ON u.id = p.user_id
     WHERE p.match_id = ? AND p.innings = ? AND p.over_num = ? AND p.status = 'pending'`,
    [matchId, innings, overNum]
  );

  if (pending.length === 0) return [];

  const now = new Date().toISOString();
  const results = [];
  for (const row of pending) {
    const { points, actualBucket } = scorePredictionBucket(row.bucket, actualRuns);
    await db.run(
      `UPDATE predictions
       SET actual_runs = ?, actual_bucket = ?, points_awarded = ?, status = 'scored', scored_at = ?
       WHERE id = ?`,
      [actualRuns, actualBucket, points, now, row.id]
    );
    results.push({
      id: row.id,
      userId: row.user_id,
      userName: row.user_name,
      innings,
      over: overNum,
      predictedBucket: row.bucket,
      actualRuns,
      actualBucket,
      points,
      scoredAt: now,
    });
  }
  return results;
}

export async function getUserPredictions(db, matchId, userId) {
  const rows = await db.all(
    `SELECT * FROM predictions
     WHERE match_id = ? AND user_id = ?
     ORDER BY innings DESC, over_num DESC`,
    [matchId, userId]
  );

  return rows.map((r) => ({
    id: r.id,
    matchId: r.match_id,
    userId: r.user_id,
    innings: Number(r.innings),
    over: Number(r.over_num),
    bucket: r.bucket,
    actualRuns: r.actual_runs !== null ? Number(r.actual_runs) : null,
    actualBucket: r.actual_bucket,
    pointsAwarded: r.points_awarded !== null ? Number(r.points_awarded) : null,
    status: r.status,
    createdAt: r.created_at,
    scoredAt: r.scored_at,
  }));
}

export async function getLeaderboard(db, matchId) {
  const rows = await db.all(
    `SELECT
       u.id AS user_id,
       u.name AS name,
       COALESCE(SUM(p.points_awarded), 0) AS points,
       COUNT(p.id) AS total_predictions,
       SUM(CASE WHEN p.status = 'scored' THEN 1 ELSE 0 END) AS scored_predictions,
       SUM(CASE WHEN p.points_awarded = 10 THEN 1 ELSE 0 END) AS exact_hits,
       SUM(CASE WHEN p.points_awarded = 3 THEN 1 ELSE 0 END) AS close_hits
     FROM predictions p
     JOIN users u ON u.id = p.user_id
     WHERE p.match_id = ?
     GROUP BY u.id, u.name
     ORDER BY points DESC, exact_hits DESC, close_hits DESC, MIN(p.created_at) ASC
     LIMIT 50`,
    [matchId]
  );

  return rows.map((r, idx) => ({
    rank: idx + 1,
    userId: r.user_id,
    name: r.name,
    points: Number(r.points || 0),
    totalPredictions: Number(r.total_predictions || 0),
    scoredPredictions: Number(r.scored_predictions || 0),
    exactHits: Number(r.exact_hits || 0),
    closeHits: Number(r.close_hits || 0),
  }));
}
