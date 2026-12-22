import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import {
  getDb,
  getAllMatchBalls,
  getBallsSince,
  getMatchRow,
  getInningsSummaries,
  getStorageStatus,
} from './db.js';
import { computeScorecard, getMatchSummary } from './cricket.js';
import {
  signupUser,
  loginUser,
  requireAuth,
  requireAdmin,
  optionalAuth,
} from './auth.js';
import {
  createPrediction,
  getUserPredictions,
  getLeaderboard,
} from './predictions.js';
import { moderateChatMessage } from './moderation.js';
import { answerMatchQuestion, getAiStatus } from './ai.js';

// Sliding-window in-memory rate limiter for fan chat (5 messages / 10 seconds per user)
export class SlidingWindowRateLimiter {
  constructor(maxMessages, windowMs) {
    this.maxMessages = maxMessages;
    this.windowMs = windowMs;
    this.hits = new Map();
  }

  check(key, now = Date.now()) {
    const timestamps = (this.hits.get(key) || []).filter((t) => now - t < this.windowMs);
    if (timestamps.length >= this.maxMessages) {
      const oldest = timestamps[0];
      const retryAfterMs = Math.max(0, this.windowMs - (now - oldest));
      this.hits.set(key, timestamps);
      return { allowed: false, remaining: 0, retryAfterMs };
    }
    timestamps.push(now);
    this.hits.set(key, timestamps);
    return {
      allowed: true,
      remaining: this.maxMessages - timestamps.length,
      retryAfterMs: 0,
    };
  }

  reset() {
    this.hits.clear();
  }
}

export function createApp({ pubsub, simulator, wsHub }) {
  const app = express();
  const chatLimiter = new SlidingWindowRateLimiter(
    config.chatRateLimit.maxMessages,
    config.chatRateLimit.windowMs
  );

  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  // -----------------------------------------------------------------------
  // Health & Status
  // -----------------------------------------------------------------------
  app.get('/api/health', async (_req, res) => {
    await getDb();
    res.json({
      status: 'ok',
      instanceId: config.instanceId,
      uptimeSec: Math.floor(process.uptime()),
      storage: getStorageStatus(),
      pubsub: pubsub?.getStatus?.() ?? { mode: 'local' },
      ws: wsHub?.getStats?.() ?? { totalConnections: 0 },
      ai: getAiStatus(),
      simulator: {
        enabled: config.simulatorEnabled,
        paused: simulator?.paused ?? false,
        demandDriven: config.isVercel,
        activeLoop: Boolean(simulator?.timer),
      },
    });
  });

  app.get('/api/ai/status', (_req, res) => {
    res.json(getAiStatus());
  });

  // -----------------------------------------------------------------------
  // Auth (M1)
  // -----------------------------------------------------------------------
  app.post('/api/auth/signup', async (req, res) => {
    const result = await signupUser(req.body || {});
    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.status(result.status).json({
      token: result.token,
      user: result.user,
    });
  });

  app.post('/api/auth/login', async (req, res) => {
    const result = await loginUser(req.body || {});
    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.status(result.status).json({
      token: result.token,
      user: result.user,
    });
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  // -----------------------------------------------------------------------
  // Matches & Live Ball Feed (M2 / M3)
  // -----------------------------------------------------------------------
  app.get('/api/matches', async (_req, res) => {
    const db = await getDb();
    if (config.isVercel) {
      await simulator?.catchUpIfStale?.(config.demoMatchId);
    }
    const rows = await db.all(
      'SELECT * FROM matches ORDER BY (id = ?) DESC, created_at ASC',
      [config.demoMatchId]
    );
    const matches = await Promise.all(
      rows.map(async (row) => getMatchSummary(row, await getAllMatchBalls(db, row.id)))
    );
    res.json({ matches });
  });

  app.get('/api/matches/:id', async (req, res) => {
    const db = await getDb();
    if (config.isVercel && req.params.id === config.demoMatchId) {
      await simulator?.catchUpIfStale?.(config.demoMatchId);
    }
    const match = await getMatchRow(db, req.params.id);
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }
    const [balls, inningsSummaries] = await Promise.all([
      getAllMatchBalls(db, match.id),
      getInningsSummaries(db, match.id),
    ]);
    const scorecard = computeScorecard(match, balls);
    res.json({ match: scorecard, inningsSummaries });
  });

  app.get('/api/matches/:id/balls', async (req, res) => {
    const db = await getDb();
    if (config.isVercel && req.params.id === config.demoMatchId && req.query.since === undefined) {
      await simulator?.catchUpIfStale?.(config.demoMatchId);
    }
    const match = await getMatchRow(db, req.params.id);
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }
    const since = req.query.since !== undefined ? Number(req.query.since) : 0;
    const balls = await getBallsSince(db, match.id, Number.isFinite(since) ? since : 0);
    res.json({ balls });
  });

  // -----------------------------------------------------------------------
  // Predictions & Leaderboard (M4)
  // -----------------------------------------------------------------------
  app.post('/api/matches/:id/predictions', requireAuth, async (req, res) => {
    const { innings, over, bucket } = req.body || {};
    const result = await createPrediction({
      matchId: req.params.id,
      userId: req.user.id,
      innings,
      over,
      bucket,
    });
    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.status(result.status).json({ prediction: result.prediction });
  });

  app.get('/api/matches/:id/predictions/me', requireAuth, async (req, res) => {
    const db = await getDb();
    const match = await getMatchRow(db, req.params.id);
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }
    const predictions = await getUserPredictions(db, match.id, req.user.id);
    res.json({ predictions });
  });

  app.get('/api/matches/:id/leaderboard', async (req, res) => {
    const db = await getDb();
    const match = await getMatchRow(db, req.params.id);
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }
    const leaderboard = await getLeaderboard(db, match.id);
    res.json({ leaderboard });
  });

  // -----------------------------------------------------------------------
  // Fan Chat with Rate Limit (5/10s) & AI Moderation HTTP 422 (M5)
  // -----------------------------------------------------------------------
  app.get('/api/matches/:id/chat', async (req, res) => {
    const db = await getDb();
    const match = await getMatchRow(db, req.params.id);
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)));
    const rows = await db.all(
      `SELECT id, match_id, user_id, user_name, user_role, text, created_at
       FROM chat_messages
       WHERE match_id = ?
       ORDER BY created_at DESC
       LIMIT ?`,
      [match.id, limit]
    );

    const messages = rows.reverse().map((r) => ({
      id: r.id,
      matchId: r.match_id,
      userId: r.user_id,
      userName: r.user_name,
      userRole: r.user_role,
      text: r.text,
      createdAt: r.created_at,
    }));
    res.json({ messages });
  });

  app.post('/api/matches/:id/chat', requireAuth, async (req, res) => {
    const db = await getDb();
    const match = await getMatchRow(db, req.params.id);
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }

    const rateKey = `${req.params.id}:${req.user.id}`;
    const distributedRate = await pubsub?.checkDistributedRateLimit?.(
      rateKey,
      config.chatRateLimit.maxMessages,
      config.chatRateLimit.windowMs
    );
    const rate = distributedRate ?? chatLimiter.check(rateKey);
    if (!rate.allowed) {
      res.set('Retry-After', String(Math.ceil(rate.retryAfterMs / 1000)));
      return res.status(429).json({
        error: `Rate limit exceeded: max ${config.chatRateLimit.maxMessages} messages per ${config.chatRateLimit.windowMs / 1000} seconds.`,
        retryAfterMs: rate.retryAfterMs,
      });
    }

    const text = String(req.body?.text || '').trim();
    const moderation = await moderateChatMessage(text);
    if (!moderation.allowed) {
      return res.status(422).json({
        error: moderation.reason || 'Message blocked by AI moderation.',
        flagged: true,
        source: moderation.source,
      });
    }

    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    await db.run(
      `INSERT INTO chat_messages (id, match_id, user_id, user_name, user_role, text, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, match.id, req.user.id, req.user.name, req.user.role, text, createdAt]
    );

    const message = {
      id,
      matchId: match.id,
      userId: req.user.id,
      userName: req.user.name,
      userRole: req.user.role,
      text,
      createdAt,
      moderationSource: moderation.source,
    };

    await pubsub?.publish(match.id, { type: 'chat', matchId: match.id, message });

    return res.status(201).json({
      message,
      rateLimitRemaining: rate.remaining,
    });
  });

  // -----------------------------------------------------------------------
  // Ask the Match — Grounded AI Q&A (M6b)
  // -----------------------------------------------------------------------
  app.post('/api/matches/:id/ask', optionalAuth, async (req, res) => {
    const db = await getDb();
    const match = await getMatchRow(db, req.params.id);
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }
    const question = String(req.body?.question || '').trim();
    const balls = await getAllMatchBalls(db, match.id);
    const scorecard = computeScorecard(match, balls);
    const result = await answerMatchQuestion(question, scorecard, balls);
    return res.json(result);
  });

  // -----------------------------------------------------------------------
  // Admin Simulator Control (M1 RBAC enforced server-side)
  // -----------------------------------------------------------------------
  app.post('/api/matches/:id/simulate', requireAdmin, async (req, res) => {
    const db = await getDb();
    const match = await getMatchRow(db, req.params.id);
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }

    const { action, outcome, count = 1, reset = false, paused } = req.body || {};

    if (typeof paused === 'boolean') {
      simulator.paused = paused;
      return res.json({ paused: simulator.paused });
    }

    if (reset || action === 'reset') {
      const scorecard = await simulator.resetMatch(match.id);
      return res.json({ reset: true, scorecard });
    }

    const safeCount = Math.min(24, Math.max(1, Math.floor(Number(count) || 1)));
    const created = [];
    let lastScorecard = null;
    for (let i = 0; i < safeCount; i++) {
      const step = await simulator.recordNextBall(match.id, {
        forcedOutcome: i === 0 ? outcome || null : null,
      });
      created.push(step.ball);
      lastScorecard = step.scorecard;
    }

    return res.status(201).json({
      ball: created[created.length - 1],
      balls: created,
      scorecard: lastScorecard,
    });
  });

  // Expose helper to reset rate limiter in tests
  app.locals.resetChatLimiter = () => chatLimiter.reset();

  // -----------------------------------------------------------------------
  // Serve Built Frontend (Standalone / Docker — Vercel CDN serves dist/ natively)
  // -----------------------------------------------------------------------
  const distDir = path.join(config.rootDir, 'dist');
  if (!config.isVercel && fs.existsSync(distDir)) {
    app.use((req, res, next) => {
      if (req.path === '/' || req.path === '/index.html' || req.path === '/sw.js') {
        res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        res.set('Pragma', 'no-cache');
        res.set('Expires', '0');
      }
      next();
    });
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
            res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
          }
        },
      })
    );
    app.use((req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/ws')) {
        return next();
      }
      res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Generic error handler
  app.use((err, _req, res, _next) => {
    console.error('[api-error]', err);
    res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}
