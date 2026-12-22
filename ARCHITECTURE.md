# Krikbuzz Live — System Architecture

## Overview

Krikbuzz Live is a real-time cricket match centre designed for sub-second ball fan-out, zero-loss reconnect replay, prediction locking/scoring, moderated fan chat, and grounded AI commentary/Q&A.

```mermaid
flowchart LR
  subgraph Client["React 19 + TypeScript + Vite PWA"]
    UI["Scoreboard / Feed / Predict / Lounge / Analyst / Scorecard"]
    Radar["Aerial Field Radar + Lazy 3D Stadium (Three.js)"]
    SW["Service Worker (sw.js) + Offline Scorecard Cache"]
    WSClient["WebSocket Hook (clientId, tabId, ?since=lastSeq)"]
    BC["BroadcastChannel Cross-Tab Sync"]
  end

  subgraph Server["Node.js 24 (Express 5 + ws)"]
    API["REST API (/api/*)"]
    Hub["WebSocket Hub (/ws)"]
    Sim["Ball Simulator (demo, 2.6s loop)"]
    DB["SQLite WAL (node:sqlite)"]
    Bus["MatchPubSub (Redis / Local Fallback)"]
    AI["Google AI Studio (@google/genai) + Grounded Fallback"]
    Mod["Layered Chat Moderation (Heuristic + Gemini)"]
    RL["Sliding-Window Rate Limiter (5 / 10s)"]
  end

  UI --> API
  WSClient <--> Hub
  WSClient <--> BC
  UI --> Radar
  Sim --> DB
  Sim --> Bus
  Sim -. "async fire-and-forget" .-> AI
  API --> DB
  API --> Bus
  API --> RL
  API --> Mod
  API --> AI
  Bus <--> Hub
```

## Key Subsystems

### 1. Sequenced Data Model & Persistence (`server/db.js`, `server/cricket.js`)
- Uses Node's built-in `node:sqlite` (`DatabaseSync`) in **WAL mode** with `busy_timeout=5000` and foreign keys enabled.
- Tables: `users`, `matches`, `balls`, `predictions`, `chat_messages`, `innings_summaries`.
- Every delivery is stored with a monotonically increasing `seq` unique per `(match_id, seq)` indexed for fast delta queries (`GET /api/matches/:id/balls?since=<seq>`).
- Scorecard state (runs, wickets, legal overs, run rate, extras, active crease batters, bowler figures, fall of wickets, Manhattan buckets, win probability) is deterministically derived from stored deliveries—wides and no-balls never increment legal balls or overs.

### 2. Zero-Loss WebSocket Hub & Reconnect Replay (`server/wsHub.js`)
1. **Strict 1-socket-per-tab**: Clients send `clientId` (persistent per browser via `localStorage`) and `tabId` (per tab via `sessionStorage`). Reconnecting with the same `tabId` immediately terminates any stale socket, preventing double-counting.
2. **Unique viewer counting**: Header presence tracks unique `clientId` values (`totalUniqueViewers`) separately from raw socket count (`totalConnections`).
3. **Deterministic replay protocol**:
   - On connect with `?since=<seq>`, the hub marks `client.replaying = true` and queues any arriving live messages in `client.buffer[]`.
   - It sends a cached `snapshot`, then streams every missed ball (`seq > since`) in strict ascending order from SQLite, advancing `client.lastSentSeq`.
   - After emitting `replay_complete`, it flushes `client.buffer[]`, dropping any ball with `seq <= client.lastSentSeq`.
   - Result: **zero missed deliveries, zero duplicates, strict ordering**.
4. **High-concurrency optimizations**:
   - `perMessageDeflate: false` to cut CPU/latency overhead during fan-out.
   - Slow-consumer backpressure guard (`bufferedAmount > 1 MB`).
   - 250ms debounced `broadcastPresence()` (eliminates `O(N²)` connect storms — cut 1,000-client connect time from **20.0s → 1.7s**).
   - In-memory `snapshotCache` invalidated automatically on ball/commentary/leaderboard/reset events.

### 3. Predictions & Leaderboard (`server/predictions.js`)
- Valid buckets: `0-5`, `6-10`, `11+`.
- **Locking**: Any delivery recorded in `(innings, over)` immediately locks predictions for that over (`HTTP 409`).
- **Uniqueness**: Enforced by SQLite `UNIQUE(match_id, user_id, innings, over_num)` (`HTTP 409` on duplicates).
- **Scoring**: Triggered automatically upon the 6th legal ball of an over (or innings completion): exact bucket = `10 pts`, adjacent bucket = `3 pts`, otherwise `0 pts`.

### 4. Fan Chat Moderation & Rate Limiting (`server/moderation.js`, `server/app.js`)
- Authenticated fans only (`Bearer` JWT).
- Sliding-window rate limiter enforces **5 messages / 10 seconds** per `(matchId, userId)` → `HTTP 429`.
- Two-stage moderation: fast deterministic profanity/slur/leetspeak/spam screening followed by optional Gemini moderation when `GEMINI_API_KEY` is configured → `HTTP 422`.

### 5. Grounded AI Engine (`server/ai.js`)
- **Live commentary (`M6a`)**: Executed asynchronously after the ball is persisted and broadcast over WebSocket, so AI latency never blocks the live feed. Prompt contains only the single delivery packet; post-checks guard against contradictory claims (e.g., claiming a wicket on a non-wicket).
- **Ask the match (`M6b`)**:
  - Computes authoritative `matchFacts` from SQLite balls.
  - Scope classifier immediately refuses out-of-scope queries (weather, future winners, salaries, unavailable telemetry).
  - Calls Gemini at `temperature: 0.1` with strict `REFUSE:` instructions.
  - **Numeric grounding verifier** validates every number in the LLM output against `matchFacts`, falling back to the deterministic engine on any ungrounded claim.
- **Innings summary (`G2`)**: Auto-generated once per completed innings with exactly 3 factual highlights.

### 6. Horizontal Scaling (`server/pubsub.js`, `docker-compose.yml`)
- `MatchPubSub` uses Redis `pSubscribe('krikbuzz:match:*')` whenever `REDIS_URL` is configured, falling back to a local `EventEmitter` otherwise.
- Run `hub-1` (simulator enabled) and `hub-2` (simulator disabled) behind a load balancer sharing Redis so clients on either node receive every delivery.

### 7. Frontend & Interactive 3D Stadium (`src/`)
- React 19 + TypeScript + Tailwind CSS v4 PWA (`manifest.webmanifest`, network-first `sw.js` for HTML/API, `localStorage` offline scorecard cache).
- `BroadcastChannel` keeps multiple open tabs in the same browser synchronized at the same millisecond.
- Lazy-loaded **Three.js 3D Stadium View** (`Stadium3DModal.tsx`) renders the aerial stadium texture, multi-tier sloped seating stands, roof canopy, live canvas scoreboard, articulated 3D cricketer figures, animated delivery/shot parabolic arcs, floating HTML nameplates, and `Broadcast` / `Aerial` / `Crease` camera presets.

## Verified Benchmarks

Measured locally via `node scripts/full-audit.js`:
- **100 concurrent WebSocket clients**: 100/100 connected in **275ms**, 100/100 received live ball (**0 missed, 0 duplicates**), `p50=30ms`, `p95=40ms`, `max=41ms`.
- **20 simultaneous reconnecting clients**: exact ordered replay `[3, 4, 5, 6, 7]`, 0 missed, 0 duplicates.
- **1,000 concurrent WebSocket clients** (post-presence-throttle): connected in **1,687ms** (~12× faster than pre-optimization).
- **Contract test suite (`npm test`)**: 3/3 passed (unit + M1–M6 integration).

## Scaling Roadmap for 100,000 Concurrent Fans
1. Shard WebSocket connections across 8–10 pods behind an L4/L7 load balancer connected via Redis Pub/Sub or Kafka/NATS.
2. Replace SQLite with PostgreSQL (primary + read replicas + PgBouncer) and cache latest scorecards/balls in Redis.
3. Move `SlidingWindowRateLimiter` to a shared Redis Lua counter so limits apply across all pods.
4. Add jittered reconnect backoff and CDN-cached HTTP delta endpoints (`GET /api/matches/:id/balls?since=<seq>`) to absorb thundering herds.
5. Keep AI commentary generated **once per ball** centrally (already implemented) and cache identical `Ask the match` questions briefly.
