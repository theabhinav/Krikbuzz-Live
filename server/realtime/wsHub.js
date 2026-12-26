import crypto from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { getDb, getAllMatchBalls, getBallsSince, getMatchRow, getInningsSummaries } from '../db/index.js';
import { computeScorecard } from '../services/cricket.js';
import { getLeaderboard } from '../services/predictions.js';
import { config } from '../config/index.js';

export class MatchWebSocketHub {
  constructor(server, pubsub) {
    this.pubsub = pubsub;
    this.rooms = new Map(); // matchId -> Set<clientState>
    this.unsubscribers = new Map(); // matchId -> fn
    this.snapshotCache = new Map(); // matchId -> { ts, payload }
    this.presenceTimers = new Map(); // matchId -> timeout
    this.wss = new WebSocketServer({
      server,
      path: '/ws',
      perMessageDeflate: false, // Minimize latency & CPU overhead at high fan-out
    });

    this.wss.on('connection', (ws, req) => this.handleConnection(ws, req));
    this.wss.on('error', (err) => {
      if (err.code !== 'EADDRINUSE') {
        console.error('[ws-error]', err);
      }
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

  getConnectionCount(matchId) {
    return this.rooms.get(matchId)?.size ?? 0;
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

  getSnapshotData(matchId) {
    const cached = this.snapshotCache.get(matchId);
    if (cached && Date.now() - cached.ts < 2000) {
      return cached.data;
    }
    const db = getDb();
    const match = getMatchRow(db, matchId);
    if (!match) return null;
    const allBalls = getAllMatchBalls(db, matchId);
    const scorecard = computeScorecard(match, allBalls);
    const leaderboard = getLeaderboard(db, matchId);
    const summaries = getInningsSummaries(db, matchId);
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
    const isReset = message.type === 'reset';
    const isBall = message.type === 'ball' && Number.isInteger(message.seq);

    for (const client of room) {
      if (isReset) {
        // Critical: clear lastSentSeq so deliveries from the newly reset match
        // (starting back at seq = 1) are never dropped by the dedupe guard.
        client.lastSentSeq = 0;
        if (client.replaying) {
          client.buffer = client.buffer.filter((m) => m.type !== 'ball');
          client.buffer.push(message);
          continue;
        }
        this.safeSend(client.ws, payloadStr);
        continue;
      }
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

  handleConnection(ws, req) {
    const url = new URL(req.url || '/ws', 'http://localhost');
    const matchId = (url.searchParams.get('matchId') || config.demoMatchId).trim();
    const hasSinceParam = url.searchParams.has('since');
    const sinceRaw = url.searchParams.get('since');
    const sinceSeq = hasSinceParam ? Math.max(0, Math.floor(Number(sinceRaw) || 0)) : null;
    const clientIdParam = (url.searchParams.get('clientId') || '').trim().slice(0, 64);
    const tabIdParam = (url.searchParams.get('tabId') || '').trim().slice(0, 64);
    const viewerId = clientIdParam || `sock-${crypto.randomUUID()}`;
    const tabId = tabIdParam || null;

    const db = getDb();
    const match = getMatchRow(db, matchId);
    if (!match) {
      this.safeSend(ws, JSON.stringify({ type: 'error', error: `Match "${matchId}" not found.` }));
      ws.close(1008, 'Match not found');
      return;
    }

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
      const room = this.rooms.get(matchId);
      if (room) {
        room.delete(client);
      }
      this.cleanupRoomIfEmpty(matchId);
      this.schedulePresenceBroadcast(matchId);
    });

    // Step 1: Send initial cached snapshot (scorecard + meta + unique viewer count)
    const snap = this.getSnapshotData(matchId);
    const viewerCount = this.getUniqueViewerCount(matchId);
    const socketCount = this.rooms.get(matchId)?.size ?? 1;

    const matchResetWhileAway =
      sinceSeq !== null && sinceSeq > snap.scorecard.lastSeq;
    if (matchResetWhileAway) {
      client.lastSentSeq = 0;
    }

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
        replayingFrom: matchResetWhileAway ? 0 : sinceSeq,
        matchReset: matchResetWhileAway,
      })
    );

    // Step 2: If client supplied ?since=<seq>, deterministically replay every missed ball
    // in strict ascending seq order BEFORE flushing any live buffered messages.
    // If the match reset while the client was away (sinceSeq > lastSeq), replay from 0 instead
    // of dropping every new delivery whose seq is <= the stale sinceSeq.
    if (sinceSeq !== null) {
      const effectiveSince = matchResetWhileAway ? 0 : sinceSeq;
      const missedBalls = getBallsSince(db, matchId, effectiveSince);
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
          since: effectiveSince,
          replayedCount: missedBalls.length,
          lastSeq: client.lastSentSeq,
          matchReset: matchResetWhileAway,
        })
      );
    } else {
      client.lastSentSeq = snap.scorecard.lastSeq;
    }

    // Step 3: Drain buffered live messages that arrived during replay, deduping by seq
    client.replaying = false;
    while (client.buffer.length > 0) {
      const queued = client.buffer.shift();
      if (queued.type === 'reset') {
        client.lastSentSeq = 0;
        this.safeSend(ws, JSON.stringify(queued));
        continue;
      }
      if (queued.type === 'ball' && Number.isInteger(queued.seq)) {
        if (queued.seq <= client.lastSentSeq) continue;
        client.lastSentSeq = queued.seq;
      }
      this.safeSend(ws, JSON.stringify(queued));
    }

    // Step 4: Throttled presence broadcast (fixes O(N²) connect storms)
    this.schedulePresenceBroadcast(matchId);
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
