import { WebSocketServer, WebSocket } from 'ws';
import { getDb, getAllMatchBalls, getBallsSince, getMatchRow, getInningsSummaries } from './db.js';
import { computeScorecard } from './cricket.js';
import { getLeaderboard } from './predictions.js';
import { config } from './config.js';

export class MatchWebSocketHub {
  constructor(server, pubsub) {
    this.pubsub = pubsub;
    this.rooms = new Map(); // matchId -> Set<clientState>
    this.unsubscribers = new Map(); // matchId -> fn
    this.wss = new WebSocketServer({
      server,
      path: '/ws',
      perMessageDeflate: false, // Minimize latency & CPU overhead at high fan-out
    });

    this.wss.on('connection', (ws, req) => this.handleConnection(ws, req));

    // Periodic heartbeat to cull zombie sockets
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
    }, 30_000);
    this.heartbeatTimer.unref?.();
  }

  ensureRoomSubscribed(matchId) {
    if (this.unsubscribers.has(matchId)) return;
    const unsub = this.pubsub.subscribe(matchId, (message) => {
      this.broadcastToRoom(matchId, message);
    });
    this.unsubscribers.set(matchId, unsub);
  }

  cleanupRoomIfEmpty(matchId) {
    const room = this.rooms.get(matchId);
    if (room && room.size === 0) {
      this.rooms.delete(matchId);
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

  handleConnection(ws, req) {
    const url = new URL(req.url || '/ws', 'http://localhost');
    const matchId = (url.searchParams.get('matchId') || config.demoMatchId).trim();
    const hasSinceParam = url.searchParams.has('since');
    const sinceRaw = url.searchParams.get('since');
    const sinceSeq = hasSinceParam ? Math.max(0, Math.floor(Number(sinceRaw) || 0)) : null;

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

    const client = {
      ws,
      matchId,
      isAlive: true,
      replaying: true,
      buffer: [],
      lastSentSeq: sinceSeq ?? 0,
    };
    this.rooms.get(matchId).add(client);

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
      this.broadcastPresence(matchId);
    });

    // Step 1: Send initial snapshot (match scorecard + meta + viewer count)
    const allBalls = getAllMatchBalls(db, matchId);
    const scorecard = computeScorecard(match, allBalls);
    const leaderboard = getLeaderboard(db, matchId);
    const summaries = getInningsSummaries(db, matchId);
    const viewerCount = this.rooms.get(matchId)?.size ?? 1;

    this.safeSend(
      ws,
      JSON.stringify({
        type: 'snapshot',
        instanceId: config.instanceId,
        matchId,
        scorecard,
        leaderboard,
        inningsSummaries: summaries,
        recentBalls: allBalls.slice(-30),
        viewerCount,
        replayingFrom: sinceSeq,
      })
    );

    // Step 2: If client supplied ?since=<seq>, deterministically replay every missed ball
    // in strict ascending seq order BEFORE flushing any live buffered messages.
    if (sinceSeq !== null) {
      const missedBalls = getBallsSince(db, matchId, sinceSeq);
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
      client.lastSentSeq = scorecard.lastSeq;
    }

    // Step 3: Drain buffered live messages that arrived during replay, deduping by seq
    client.replaying = false;
    while (client.buffer.length > 0) {
      const queued = client.buffer.shift();
      if (queued.type === 'ball' && Number.isInteger(queued.seq)) {
        if (queued.seq <= client.lastSentSeq) continue;
        client.lastSentSeq = queued.seq;
      }
      this.safeSend(ws, JSON.stringify(queued));
    }

    // Step 4: Announce live presence count
    this.broadcastPresence(matchId);
  }

  broadcastPresence(matchId) {
    const count = this.rooms.get(matchId)?.size ?? 0;
    if (count === 0) return;
    const msg = JSON.stringify({ type: 'presence', matchId, viewerCount: count, instanceId: config.instanceId });
    for (const client of this.rooms.get(matchId) || []) {
      this.safeSend(client.ws, msg);
    }
  }

  getStats() {
    const rooms = {};
    let totalConnections = 0;
    for (const [id, set] of this.rooms.entries()) {
      rooms[id] = set.size;
      totalConnections += set.size;
    }
    return {
      instanceId: config.instanceId,
      totalConnections,
      rooms,
    };
  }

  close() {
    clearInterval(this.heartbeatTimer);
    this.wss.close();
  }
}
