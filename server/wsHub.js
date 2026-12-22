import crypto from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import {
  getDb,
  getAllMatchBalls,
  getBallsSince,
  getMatchRow,
  getInningsSummaries,
} from './db.js';
import { computeScorecard } from './cricket.js';
import { getLeaderboard } from './predictions.js';
import { config } from './config.js';

export class MatchWebSocketHub {
  constructor(server, pubsub, options = {}) {
    this.pubsub = pubsub;
    this.onActiveChange = options.onActiveChange ?? null;
    this.ensureReady = options.ensureReady ?? null;
    this.rooms = new Map(); // matchId -> Set<clientState>
    this.unsubscribers = new Map(); // matchId -> fn
    this.snapshotCache = new Map(); // matchId -> { ts, data }
    this.presenceTimers = new Map(); // matchId -> timeout
    this.wss = new WebSocketServer({
      server,
      path: '/ws',
      perMessageDeflate: false, // Minimize latency & CPU overhead at high fan-out
    });

    this.wss.on('connection', (ws, req) => {
      void this.handleConnection(ws, req);
    });

    // Periodic heartbeat to cull dead/zombie sockets promptly
    this.heartbeatTimer = setInterval(() => {
      for (const room of this.rooms.values()) {
        for (const client of room) {
          if (!client.isAlive) {
            client.ws.terminate();
            continue;
          }
          client.isAlive = false;
          try {
            client.ws.ping();
          } catch {
            // socket closing
          }
        }
      }
    }, 15_000);
    this.heartbeatTimer.unref?.();
  }

  getTotalConnections() {
    let total = 0;
    for (const room of this.rooms.values()) {
      total += room.size;
    }
    return total;
  }

  getUniqueViewerCount(matchId) {
    const room = this.rooms.get(matchId);
    if (!room) return 0;
    const unique = new Set();
    for (const client of room) {
      unique.add(client.viewerId);
    }
    return unique.size;
  }

  async getSnapshotData(matchId) {
    const cached = this.snapshotCache.get(matchId);
    if (cached && Date.now() - cached.ts < 2000) {
      return cached.data;
    }
    const db = await getDb();
    const match = await getMatchRow(db, matchId);
    if (!match) return null;
    const [allBalls, leaderboard, summaries] = await Promise.all([
      getAllMatchBalls(db, matchId),
      getLeaderboard(db, matchId),
      getInningsSummaries(db, matchId),
    ]);
    const scorecard = computeScorecard(match, allBalls);
    const data = {
      scorecard,
      leaderboard,
      inningsSummaries: summaries,
      recentBalls: allBalls.slice(-30),
    };
    this.snapshotCache.set(matchId, { ts: Date.now(), data });
    return data;
  }

  invalidateSnapshot(matchId) {
    this.snapshotCache.delete(matchId);
  }

  ensureRoomSubscribed(matchId) {
    if (this.unsubscribers.has(matchId)) return;
    const unsub = this.pubsub.subscribe(matchId, (message) => {
      if (
        message.type === 'ball' ||
        message.type === 'commentary' ||
        message.type === 'leaderboard' ||
        message.type === 'innings_summary' ||
        message.type === 'reset'
      ) {
        this.invalidateSnapshot(matchId);
      }
      this.broadcastToRoom(matchId, message);
    });
    this.unsubscribers.set(matchId, unsub);
  }

  cleanupRoomIfEmpty(matchId) {
    const room = this.rooms.get(matchId);
    if (room && room.size === 0) {
      this.rooms.delete(matchId);
      this.snapshotCache.delete(matchId);
      const timer = this.presenceTimers.get(matchId);
      if (timer) {
        clearTimeout(timer);
        this.presenceTimers.delete(matchId);
      }
      const unsub = this.unsubscribers.get(matchId);
      if (unsub) {
        unsub();
        this.unsubscribers.delete(matchId);
      }
    }
  }

  safeSend(ws, payloadStr) {
    if (ws.readyState !== WebSocket.OPEN) return false;
    // Basic backpressure guard: don't blow memory for dead slow consumers
    if (ws.bufferedAmount > 1_048_576) {
      ws.close(1013, 'Slow consumer backpressure');
      return false;
    }
    try {
      ws.send(payloadStr);
      return true;
    } catch {
      return false;
    }
  }

  broadcastToRoom(matchId, message) {
    const room = this.rooms.get(matchId);
    if (!room || room.size === 0) return;

    const payloadStr = JSON.stringify(message);
    const isBall = message.type === 'ball' && Number.isInteger(message.seq);

    for (const client of room) {
      if (client.replaying) {
        // Buffer concurrent live messages while replay is draining so order is strictly preserved
        client.buffer.push(message);
        continue;
      }
      if (isBall) {
        if (message.seq <= client.lastSentSeq) continue; // Dedupe already-replayed ball
        client.lastSentSeq = message.seq;
      }
      this.safeSend(client.ws, payloadStr);
    }
  }

  async handleConnection(ws, req) {
    const url = new URL(req.url || '/ws', 'http://localhost');
    const matchId = (url.searchParams.get('matchId') || config.demoMatchId).trim();
    const hasSinceParam = url.searchParams.has('since');
    const sinceRaw = url.searchParams.get('since');
    const sinceSeq = hasSinceParam ? Math.max(0, Math.floor(Number(sinceRaw) || 0)) : null;
    const clientIdParam = (url.searchParams.get('clientId') || '').trim().slice(0, 64);
    const tabIdParam = (url.searchParams.get('tabId') || '').trim().slice(0, 64);
    const viewerId = clientIdParam || `sock-${crypto.randomUUID()}`;
    const tabId = tabIdParam || null;

    if (!this.rooms.has(matchId)) {
      this.rooms.set(matchId, new Set());
    }
    this.ensureRoomSubscribed(matchId);

    const room = this.rooms.get(matchId);
    // Strict 1-socket-per-tab rule: if same tabId reconnects, evict stale socket immediately
    if (tabId) {
      for (const existing of room) {
        if (existing.tabId === tabId && existing.ws !== ws) {
          room.delete(existing);
          try {
            existing.ws.terminate();
          } catch {
            // ignore
          }
        }
      }
    }

    const client = {
      ws,
      matchId,
      viewerId,
      tabId,
      isAlive: true,
      replaying: true,
      buffer: [],
      lastSentSeq: sinceSeq ?? 0,
      closed: false,
    };
    room.add(client);

    ws.on('pong', () => {
      client.isAlive = true;
    });

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'ping') {
          this.safeSend(ws, JSON.stringify({ type: 'pong', ts: Date.now() }));
        }
      } catch {
        // ignore non-JSON client messages
      }
    });

    ws.on('close', () => {
      client.closed = true;
      const r = this.rooms.get(matchId);
      if (r) {
        r.delete(client);
      }
      this.cleanupRoomIfEmpty(matchId);
      this.schedulePresenceBroadcast(matchId);
      this.onActiveChange?.(this.getTotalConnections());
    });

    try {
      if (this.ensureReady) {
        await this.ensureReady();
      }

      const db = await getDb();
      const match = await getMatchRow(db, matchId);
      if (!match) {
        room.delete(client);
        this.cleanupRoomIfEmpty(matchId);
        this.safeSend(
          ws,
          JSON.stringify({ type: 'error', error: `Match "${matchId}" not found.` })
        );
        ws.close(1008, 'Match not found');
        return;
      }

      if (client.closed) return;

      // Notify simulator that a live viewer is connected (demand-driven mode on Vercel)
      this.onActiveChange?.(this.getTotalConnections());

      // Step 1: Send initial cached snapshot (scorecard + meta + unique viewer count)
      const snap = await this.getSnapshotData(matchId);
      if (client.closed || !snap) return;

      const viewerCount = this.getUniqueViewerCount(matchId);
      const socketCount = this.rooms.get(matchId)?.size ?? 1;

      this.safeSend(
        ws,
        JSON.stringify({
          type: 'snapshot',
          instanceId: config.instanceId,
          matchId,
          scorecard: snap.scorecard,
          leaderboard: snap.leaderboard,
          inningsSummaries: snap.inningsSummaries,
          recentBalls: snap.recentBalls,
          viewerCount,
          socketCount,
          replayingFrom: sinceSeq,
        })
      );

      // Step 2: If client supplied ?since=<seq>, deterministically replay every missed ball
      // in strict ascending seq order BEFORE flushing any live buffered messages.
      if (sinceSeq !== null) {
        const missedBalls = await getBallsSince(db, matchId, sinceSeq);
        if (client.closed) return;
        for (const ball of missedBalls) {
          this.safeSend(
            ws,
            JSON.stringify({
              type: 'ball',
              seq: ball.seq,
              replayed: true,
              matchId,
              ball,
            })
          );
          if (ball.seq > client.lastSentSeq) {
            client.lastSentSeq = ball.seq;
          }
        }
        this.safeSend(
          ws,
          JSON.stringify({
            type: 'replay_complete',
            matchId,
            since: sinceSeq,
            replayedCount: missedBalls.length,
            lastSeq: client.lastSentSeq,
          })
        );
      } else {
        client.lastSentSeq = snap.scorecard.lastSeq;
      }

      // Step 3: Drain buffered live messages that arrived during replay, deduping by seq
      client.replaying = false;
      while (client.buffer.length > 0 && !client.closed) {
        const queued = client.buffer.shift();
        if (queued.type === 'ball' && Number.isInteger(queued.seq)) {
          if (queued.seq <= client.lastSentSeq) continue;
          client.lastSentSeq = queued.seq;
        }
        this.safeSend(ws, JSON.stringify(queued));
      }

      // Step 4: Throttled presence broadcast (fixes O(N²) connect storms)
      this.schedulePresenceBroadcast(matchId);
    } catch (err) {
      console.error('[ws] Connection setup error:', err);
      room.delete(client);
      this.cleanupRoomIfEmpty(matchId);
      try {
        ws.close(1011, 'Internal server error');
      } catch {
        // ignore
      }
    }
  }

  schedulePresenceBroadcast(matchId) {
    if (this.presenceTimers.has(matchId)) return;
    const timer = setTimeout(() => {
      this.presenceTimers.delete(matchId);
      this.broadcastPresence(matchId);
    }, 250);
    timer.unref?.();
    this.presenceTimers.set(matchId, timer);
  }

  broadcastPresence(matchId) {
    const room = this.rooms.get(matchId);
    if (!room || room.size === 0) return;
    const viewerCount = this.getUniqueViewerCount(matchId);
    const socketCount = room.size;
    const msg = JSON.stringify({
      type: 'presence',
      matchId,
      viewerCount,
      socketCount,
      instanceId: config.instanceId,
    });
    for (const client of room) {
      this.safeSend(client.ws, msg);
    }
  }

  getStats() {
    const rooms = {};
    const uniqueRooms = {};
    let totalConnections = 0;
    let totalUniqueViewers = 0;
    for (const [id, set] of this.rooms.entries()) {
      rooms[id] = set.size;
      totalConnections += set.size;
      const uniq = this.getUniqueViewerCount(id);
      uniqueRooms[id] = uniq;
      totalUniqueViewers += uniq;
    }
    return {
      instanceId: config.instanceId,
      totalConnections,
      totalUniqueViewers,
      rooms,
      uniqueRooms,
    };
  }

  close() {
    clearInterval(this.heartbeatTimer);
    for (const timer of this.presenceTimers.values()) clearTimeout(timer);
    this.presenceTimers.clear();
    this.wss.close();
  }
}
