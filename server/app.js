import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import { config } from './config/index.js';
import {
  getDb,
  getAllMatchBalls,
  getBallsSince,
  getMatchRow,
  getInningsSummaries,
} from './db/index.js';
import { computeScorecard, getMatchSummary } from './services/cricket.js';
import {
  signupUser,
  loginUser,
  requireAuth,
  requireAdmin,
  optionalAuth,
} from './services/auth.js';
import {
  createPrediction,
  getUserPredictions,
  getLeaderboard,
} from './services/predictions.js';
import { moderateChatMessage } from './services/moderation.js';
import { answerMatchQuestion, getAiStatus } from './services/ai.js';
import {
  createCircle,
  getCircleMessages,
  isCircleMember,
  joinCircleByCode,
  leaveCircle,
  listUserCircles,
} from './services/circles.js';

// Sliding-window in-memory rate limiter for fan chat (5 messages / 10 seconds per user)
export class SlidingWindowRateLimiter {
  constructor(maxMessages, windowMs) {
    this.maxMessages = maxMessages;
    this.windowMs = windowMs;
    this.hits = new Map();
  }

  check(key, now = Date.now()) {
    if (this.hits.size > 500) {
      for (const [k, tsList] of this.hits.entries()) {
        const fresh = tsList.filter((t) => now - t < this.windowMs);
        if (fresh.length === 0) this.hits.delete(k);
        else this.hits.set(k, fresh);
      }
    }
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
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const chatLimiter = new SlidingWindowRateLimiter(
    config.chatRateLimit.maxMessages,
    config.chatRateLimit.windowMs
  );
  const authLimiter = new SlidingWindowRateLimiter(30, 60_000);

  app.use((_req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('X-Frame-Options', 'DENY');
    res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.set('Permissions-Policy', 'camera=(), geolocation=(), microphone=(self)');
    next();
  });

  app.use(cors());
  app.use(express.json({ limit: '100kb' }));

  const enforceAuthRateLimit = (req, res, next) => {
    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    const rate = authLimiter.check(key);
    if (!rate.allowed) {
      res.set('Retry-After', String(Math.ceil(rate.retryAfterMs / 1000)));
      return res.status(429).json({
        error: 'Too many authentication attempts. Please try again shortly.',
      });
    }
    next();
  };

  // -----------------------------------------------------------------------
  // Health & Status
  // -----------------------------------------------------------------------
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      instanceId: config.instanceId,
      uptimeSec: Math.floor(process.uptime()),
      pubsub: pubsub?.getStatus?.() ?? { mode: 'local' },
      ws: wsHub?.getStats?.() ?? { totalConnections: 0 },
      ai: getAiStatus(),
    });
  });

  app.get('/api/ai/status', (_req, res) => {
    res.json(getAiStatus());
  });

  // -----------------------------------------------------------------------
  // Auth (M1)
  // -----------------------------------------------------------------------
  app.post('/api/auth/signup', enforceAuthRateLimit, (req, res) => {
    const result = signupUser(req.body || {});
    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.status(result.status).json({
      token: result.token,
      user: result.user,
    });
  });

  app.post('/api/auth/login', enforceAuthRateLimit, (req, res) => {
    const result = loginUser(req.body || {});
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
  app.get('/api/matches', (_req, res) => {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM matches ORDER BY id = ? DESC, created_at ASC').all(config.demoMatchId);
    const matches = rows.map((row) => getMatchSummary(row, getAllMatchBalls(db, row.id)));
    res.json({ matches });
  });

  app.get('/api/matches/:id', (req, res) => {
    const db = getDb();
    const match = getMatchRow(db, req.params.id);
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }
    const balls = getAllMatchBalls(db, match.id);
    const scorecard = computeScorecard(match, balls);
    const inningsSummaries = getInningsSummaries(db, match.id);
    res.json({ match: scorecard, inningsSummaries });
  });

  app.get('/api/matches/:id/balls', (req, res) => {
    const db = getDb();
    const match = getMatchRow(db, req.params.id);
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }
    const since = req.query.since !== undefined ? Number(req.query.since) : 0;
    const balls = getBallsSince(db, match.id, Number.isFinite(since) ? since : 0);
    res.json({ balls });
  });

  // -----------------------------------------------------------------------
  // Predictions & Leaderboard (M4)
  // -----------------------------------------------------------------------
  app.post('/api/matches/:id/predictions', requireAuth, (req, res) => {
    const { innings, over, bucket } = req.body || {};
    const result = createPrediction({
      matchId: req.params.id,
      userId: req.user.id,
      innings,
      over,
      bucket,
    });
    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }
    const db = getDb();
    pubsub?.publish(req.params.id, {
      type: 'leaderboard',
      matchId: req.params.id,
      leaderboard: getLeaderboard(db, req.params.id),
    });
    return res.status(result.status).json({ prediction: result.prediction });
  });

  app.get('/api/matches/:id/predictions/me', requireAuth, (req, res) => {
    const db = getDb();
    const match = getMatchRow(db, req.params.id);
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }
    const predictions = getUserPredictions(db, match.id, req.user.id);
    res.json({ predictions });
  });

  app.get('/api/matches/:id/leaderboard', (req, res) => {
    const db = getDb();
    const match = getMatchRow(db, req.params.id);
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }
    const leaderboard = getLeaderboard(db, match.id);
    res.json({ leaderboard });
  });

  // -----------------------------------------------------------------------
  // Fan Chat with Rate Limit (5/10s) & AI Moderation HTTP 422 (M5)
  // -----------------------------------------------------------------------
  app.get('/api/matches/:id/chat', (req, res) => {
    const db = getDb();
    const match = getMatchRow(db, req.params.id);
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)));
    const rows = db
      .prepare(
        `SELECT id, match_id, user_id, user_name, user_role, text, created_at
         FROM chat_messages
         WHERE match_id = ?
         ORDER BY created_at DESC
         LIMIT ?`
      )
      .all(match.id, limit);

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
    const db = getDb();
    const match = getMatchRow(db, req.params.id);
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }

    const rateKey = `${req.params.id}:${req.user.id}`;
    const rate = chatLimiter.check(rateKey);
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
    db.prepare(
      `INSERT INTO chat_messages (id, match_id, user_id, user_name, user_role, text, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(id, match.id, req.user.id, req.user.name, req.user.role, text, createdAt);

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

    pubsub?.publish(match.id, { type: 'chat', matchId: match.id, message });

    return res.status(201).json({
      message,
      rateLimitRemaining: rate.remaining,
    });
  });

  // -----------------------------------------------------------------------
  // Private Social Circles (Watch-party friend groups: 5–12 members)
  // -----------------------------------------------------------------------
  app.get('/api/matches/:id/circles', requireAuth, (req, res) => {
    const db = getDb();
    const match = getMatchRow(db, req.params.id);
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }
    res.json({ circles: listUserCircles(db, match.id, req.user.id) });
  });

  app.post('/api/matches/:id/circles', requireAuth, (req, res) => {
    const db = getDb();
    const match = getMatchRow(db, req.params.id);
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }
    const result = createCircle(db, {
      matchId: match.id,
      name: req.body?.name,
      creatorId: req.user.id,
    });
    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }
    return res.status(result.status).json({ circle: result.circle });
  });

  app.post('/api/matches/:id/circles/join', requireAuth, (req, res) => {
    const db = getDb();
    const match = getMatchRow(db, req.params.id);
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }
    const result = joinCircleByCode(db, {
      matchId: match.id,
      inviteCode: req.body?.inviteCode,
      userId: req.user.id,
    });
    if (result.error) {
      return res.status(result.status).json({ error: result.error });
    }
    pubsub?.publish(match.id, {
      type: 'circle_ping',
      matchId: match.id,
      circleId: result.circle.id,
    });
    return res.status(result.status).json({
      circle: result.circle,
      alreadyMember: result.alreadyMember,
    });
  });

  app.get('/api/matches/:id/circles/:circleId/messages', requireAuth, (req, res) => {
    const db = getDb();
    const match = getMatchRow(db, req.params.id);
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }
    if (!isCircleMember(db, req.params.circleId, req.user.id, match.id)) {
      return res.status(403).json({ error: 'You are not a member of this circle.' });
    }
    res.json({
      messages: getCircleMessages(db, req.params.circleId, req.query.limit),
    });
  });

  app.post('/api/matches/:id/circles/:circleId/messages', requireAuth, async (req, res) => {
    const db = getDb();
    const match = getMatchRow(db, req.params.id);
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }
    if (!isCircleMember(db, req.params.circleId, req.user.id, match.id)) {
      return res.status(403).json({ error: 'You are not a member of this circle.' });
    }

    const rateKey = `circle:${req.params.circleId}:${req.user.id}`;
    const rate = chatLimiter.check(rateKey);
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
    db.prepare(
      `INSERT INTO social_circle_messages (id, circle_id, user_id, user_name, user_role, text, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(id, req.params.circleId, req.user.id, req.user.name, req.user.role, text, createdAt);

    const message = {
      id,
      circleId: req.params.circleId,
      userId: req.user.id,
      userName: req.user.name,
      userRole: req.user.role,
      text,
      createdAt,
    };

    // Privacy-safe realtime signal: no private message body is broadcast over public WS
    pubsub?.publish(match.id, {
      type: 'circle_ping',
      matchId: match.id,
      circleId: req.params.circleId,
    });

    return res.status(201).json({
      message,
      rateLimitRemaining: rate.remaining,
    });
  });

  app.delete('/api/matches/:id/circles/:circleId/leave', requireAuth, (req, res) => {
    const db = getDb();
    const out = leaveCircle(db, req.params.circleId, req.user.id, req.params.id);
    if (!out.left) {
      return res.status(404).json({ error: 'Not a member of this circle.' });
    }
    pubsub?.publish(req.params.id, {
      type: 'circle_ping',
      matchId: req.params.id,
      circleId: req.params.circleId,
    });
    return res.json({ left: true });
  });

  // -----------------------------------------------------------------------
  // Ask the Match — Grounded AI Q&A (M6b)
  // -----------------------------------------------------------------------
  app.post('/api/matches/:id/ask', optionalAuth, async (req, res) => {
    const db = getDb();
    const match = getMatchRow(db, req.params.id);
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }
    const question = String(req.body?.question || '').trim();
    const balls = getAllMatchBalls(db, match.id);
    const scorecard = computeScorecard(match, balls);
    const result = await answerMatchQuestion(question, scorecard, balls);
    return res.json(result);
  });

  // -----------------------------------------------------------------------
  // Admin Simulator Control (M1 RBAC enforced server-side)
  // -----------------------------------------------------------------------
  app.post('/api/matches/:id/simulate', requireAdmin, (req, res) => {
    const db = getDb();
    const match = getMatchRow(db, req.params.id);
    if (!match) {
      return res.status(404).json({ error: 'Match not found.' });
    }

    const { action, outcome, count = 1, reset = false, paused } = req.body || {};

    if (typeof paused === 'boolean') {
      simulator.paused = paused;
      return res.json({ paused: simulator.paused });
    }

    if (reset || action === 'reset') {
      const scorecard = simulator.resetMatch(match.id);
      return res.json({ reset: true, scorecard });
    }

    const safeCount = Math.min(24, Math.max(1, Math.floor(Number(count) || 1)));
    const created = [];
    let lastScorecard = null;
    for (let i = 0; i < safeCount; i++) {
      const step = simulator.recordNextBall(match.id, {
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
  // Serve Built Frontend (Production)
  // -----------------------------------------------------------------------
  const distDir = path.join(config.rootDir, 'dist');
  if (fs.existsSync(distDir)) {
    app.use((req, res, next) => {
      if (req.path === '/' || req.path === '/index.html' || req.path === '/sw.js') {
        res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        res.set('Pragma', 'no-cache');
        res.set('Expires', '0');
      }
      next();
    });
    app.use(express.static(distDir, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
          res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
        }
      },
    }));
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
