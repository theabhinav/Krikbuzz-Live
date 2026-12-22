# Krikbuzz Live — System Architecture

This document details the engineering design, concurrency guarantees, AI guardrails, 3D rendering architecture, and 100,000-fan scaling strategy behind **Krikbuzz Live**.

---

## 1. High-Level Architecture

```mermaid
flowchart LR
  subgraph Client["React 19 + TypeScript + Vite PWA"]
    UI["Crisp Indigo UI (Light / Dark Mode)"]
    Radar["Aerial Wagon Wheel"]
    S3D["Lazy Three.js 3D Stadium + Players"]
    SW["Service Worker (sw.js) + Offline Scorecard"]
    WSClient["useMatchStream (clientId, tabId, ?since=seq)"]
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
  Radar --> S3D
  Sim --> DB
  Sim --> Bus
  Sim -. "async non-blocking" .-> AI
  API --> DB
  API --> Bus
  API --> RL
  API --> Mod
  API --> AI
  Bus <--> Hub
```

---

## 2. Sequenced Data Model & Persistence (`server/db.js`, `server/cricket.js`)

Persistence uses Node's built-in `node:sqlite` (`DatabaseSync`) configured with:
- `PRAGMA journal_mode = WAL` (concurrent reads alongside writes)
- `PRAGMA foreign_keys = ON`
- `PRAGMA busy_timeout = 5000`
- Indexed lookups on `balls(match_id, seq)` and `balls(match_id, innings, over_num)`

### Core Tables
| Table | Purpose | Key Constraint |
| --- | --- | --- |
| `users` | Accounts & server-assigned roles (`fan` \| `admin`) | `email UNIQUE` |
| `matches` | Fixture metadata, squads, status | `id PRIMARY KEY` (`demo` always live) |
| `balls` | Immutable delivery stream with commentary | `UNIQUE(match_id, seq)` |
| `predictions` | Per-over fan bucket picks & scored points | `UNIQUE(match_id, user_id, innings, over_num)` |
| `chat_messages` | Moderated fan chat history | Indexed `(match_id, created_at DESC)` |
| `innings_summaries` | G2 AI innings summaries (3 highlights) | `UNIQUE(match_id, innings)` |

### Authoritative Cricket Math
The scorecard (`computeScorecard`) is derived purely from stored deliveries:
- **Wides (`wd`)** and **no-balls (`nb`)** add runs/extras **without** incrementing `legalBalls` or overs (`0.1 → 0.2`).
- Wides do **not** increment batter balls faced.
- Byes (`b`) and leg-byes (`lb`) do **not** count against bowler runs conceded.
- Run rate is exact: `(runs / legalBalls) * 6`.
- Over numbers are 1-indexed (`1` = `0.1–0.6`, `2` = `1.1–1.6`).

> **Deployment note**: For ephemeral cloud containers, mount a persistent volume and set `DB_PATH=/data/krikbuzz.db`—or swap `server/db.js` to PostgreSQL (Neon / Supabase) when running multiple instances.

---

## 3. Zero-Loss WebSocket Hub & Reconnect Replay (`server/wsHub.js`)

### Reconnect Flow (Walkthrough Answer #1)
How does a reconnecting fan get every missed ball **without loss or duplication**?

```mermaid
sequenceDiagram
  participant C as Client (lastSeq = 10)
  participant H as WebSocket Hub
  participant DB as SQLite (balls)

  C->>H: Connect /ws?matchId=demo&clientId=X&tabId=T&since=10
  H->>H: Evict stale socket with same tabId
  H->>H: Set client.replaying = true, create buffer[]
  H->>C: snapshot (cached scorecard, unique viewerCount)
  H->>DB: SELECT * FROM balls WHERE match_id='demo' AND seq > 10 ORDER BY seq ASC
  Note over H: Live ball #15 arrives mid-replay → pushed into buffer[]
  DB-->>H: Balls [11, 12, 13, 14]
  H->>C: ball 11 (replayed)
  H->>C: ball 12 (replayed)
  H->>C: ball 13 (replayed)
  H->>C: ball 14 (replayed)
  H->>C: replay_complete (lastSeq = 14)
  H->>H: Set replaying = false, flush buffer[] skipping seq <= 14
  H->>C: ball 15 (live!)
```

### Additional Hub Guarantees
- **1 socket per tab**: Matching `tabId` reconnects immediately terminate the prior socket, making double-counted sockets impossible.
- **Unique viewer counting**: Tracks distinct `clientId` values separately from raw TCP sockets (`totalUniqueViewers` vs `totalConnections`).
- **Throttled presence broadcasts**: 250ms debounce eliminates `O(N²)` connection storms (reduced **1,000-client connect time from 20.0s → 1.68s**).
- **Snapshot caching**: In-memory cache per match invalidated on `ball`, `commentary`, `leaderboard`, `innings_summary`, and `reset` events.
- **Backpressure & hygiene**: `perMessageDeflate: false`, `bufferedAmount > 1 MB` protection, 15s ping/pong heartbeat culling dead sockets.
- **Cross-tab sync**: `BroadcastChannel` propagates incoming balls/commentary/chat across sibling tabs in the same browser within the same millisecond.

---

## 4. Predictions, Locking & Leaderboard (`server/predictions.js`)

- Buckets: `0-5`, `6-10`, `11+`.
- **Lock rule**: Predictions close the instant **any** delivery is recorded in `(innings, over)` (or the match has passed that over) → `HTTP 409`.
- **Single prediction**: Enforced at both application layer and database `UNIQUE` constraint → `HTTP 409`.
- **Auto-scoring**: Triggered atomically when the 6th legal ball lands or the innings ends:
  - Exact bucket = **10 pts**
  - Adjacent bucket (`0-5 ↔ 6-10 ↔ 11+`) = **3 pts**
  - Otherwise = **0 pts**
- Publishes `prediction_result` and `leaderboard` events immediately over the hub.

---

## 5. Fan Chat Rate Limiting & Moderation (`server/moderation.js`, `server/app.js`)

1. **Auth**: Valid `Bearer` JWT required (`401` otherwise).
2. **Sliding-window rate limit**: Max **5 messages / 10 seconds** per `(matchId, userId)` → `HTTP 429` with `Retry-After`. Blocked abuse attempts count toward the limit so bots cannot spam the moderation LLM for free.
3. **Two-stage moderation**:
   - Stage 1: Fast deterministic regex + leetspeak normalization catching profanity, slurs, threats, hate targeting, excessive repeated-char spam, and scam/betting links.
   - Stage 2: Optional Gemini classification (`temperature: 0`) when `GEMINI_API_KEY` is configured.
   - Violations return **`HTTP 422`** with a user-facing reason and never reach the DB or WebSocket room.

---

## 6. Anti-Hallucination AI Guardrails (`server/ai.js`)

### How do we stop the AI from inventing stats? (Walkthrough Answer #2)
1. **Single-Ball Commentary (`M6a`)**
   - Fired **asynchronously** after the ball is persisted and broadcast over WebSocket, so AI latency never blocks the live feed.
   - Prompt contains **only** the single delivery's JSON (no match totals, strike rates, or overs remaining).
   - Post-validation rejects any line claiming a wicket on a non-wicket or a six on `< 6` batter runs.
   - Updates SQLite and emits a `type: "commentary"` patch event.
2. **Ask the Match (`M6b`)**
   - Authoritative `matchFacts` JSON is computed directly from SQLite balls (never asking the LLM to do arithmetic).
   - Out-of-scope classifier immediately refuses weather, salaries, career stats, future winners, umpires, and unavailable telemetry.
   - Gemini runs at `temperature: 0.1` with explicit `REFUSE:` system instructions.
   - **Numeric grounding verifier**: Extracts every number from Gemini's answer and checks it against the exact set of numbers present in `matchFacts`. If an ungrounded number slips through, the response transparently falls back to the verified deterministic Q&A engine.
3. **Innings Summary (`G2`)**
   - Generated once per completed innings with exactly 3 factual highlights and stored in `innings_summaries`.

---

## 7. Horizontal Scaling with Redis (`server/pubsub.js`, `docker-compose.yml`)

- When `REDIS_URL` is configured, `MatchPubSub` opens dedicated publisher and subscriber clients using `pSubscribe('krikbuzz:match:*')`.
- When `REDIS_URL` is unset, it cleanly falls back to an in-process `EventEmitter`.
- Only **one** instance (`hub-1`) enables `SIMULATOR_ENABLED=true`; all other instances (`hub-2`, etc.) subscribe and fan out identical sequenced deliveries to their connected sockets.

---

## 8. Frontend Architecture & 3D Stadium (`src/`)

- **Crisp Indigo Broadcast Theme (`src/index.css`, `src/useTheme.ts`)**: Semantic CSS variables (`--kb-*`) switch every surface, border, text token, chart bar, ball chip, and 3D lighting mood cleanly between **Light** (`#F5F4FA` alabaster + `#4338CA` indigo) and **Dark** (`#090B14` midnight indigo + `#818CF8` indigo).
- **No-Stale-Cache Serving (`server/app.js`, `public/sw.js`)**: `index.html` and `/sw.js` are served with `Cache-Control: no-store`, and the service worker uses network-first navigation with offline scorecard fallback (`localStorage`).
- **Lazy 3D Stadium (`src/components/Stadium3DModal.tsx`)**:
  - Code-split via `React.lazy` so initial page load stays fast.
  - Built with `three` + `OrbitControls`: aerial stadium turf texture, multi-tier sloped seating (`LatheGeometry` + procedural crowd texture), roof canopy with structural ribs, perimeter boards, live canvas-textured scoreboard, sight screens, floodlights, and articulated 3D cricketers (batters with helmets/pads/bats, animated bowler run-up, crouched wicketkeeper, fielders, umpires).
  - Dynamically switches sky & lighting between **daylight** (Light mode) and **floodlit twilight** (Dark mode).
  - Re-syncs team jersey colors automatically when innings switch (`IND` ↔ `AUS`).
  - Projects crisp HTML nameplates every frame from 3D world coordinates (`Striker`, `Non-striker`, `Bowler`, `Shot Landing`).

---

## 9. Scaling to 100,000 Concurrent Fans (Walkthrough Answer #3)

What breaks first at 100k concurrent fans, and how we evolve each layer:

| Bottleneck at 100k Fans | Why It Breaks | Production Solution |
| --- | --- | --- |
| **Single Node WS process** | ~10–20k sockets/node memory & event-loop saturation | 8–10 stateless WS pods behind L4/L7 LB connected via Redis Pub/Sub / Kafka / NATS (already wired via `MatchPubSub`) |
| **SQLite single-writer lock** | Concurrent predictions, chat writes & cold snapshot reads | Migrate to **PostgreSQL** (primary + read replicas + PgBouncer); cache computed scorecards & recent balls in **Redis** |
| **In-memory rate limiter** | Fans can bypass `5/10s` by hitting different WS pods | Move `SlidingWindowRateLimiter` to a shared **Redis Lua sliding-window counter** |
| **Reconnect thundering herd** | Mobile tower drops trigger thousands of simultaneous reconnects | Add jittered exponential backoff + CDN-cached HTTP delta endpoint (`GET /api/matches/:id/balls?since=<seq>`) |
| **LLM quota exhaustion** | Per-fan AI calls would blow latency & budget | Already solved for commentary (generated **once per ball** centrally). Add 3–5s caching for repeated `Ask the match` queries |

---

## 10. Verified Benchmark Summary

Run locally via `node scripts/full-audit.js`:

| Check | Result |
| --- | --- |
| **100-client live fan-out** | `100/100` connected in `275ms`, `0` missed, `0` dupes (`p50=30ms`, `p95=40ms`, `max=41ms`) |
| **20 simultaneous reconnect replays** | Exact ascending order `[3, 4, 5, 6, 7]`, `0` missed, `0` dupes |
| **1,000-client connect time** | `1,687ms` (down from `20,017ms` pre-throttle) |
| **Tab dedupe (5 tabs, same browser)** | `totalConnections=5`, `totalUniqueViewers=1` |
| **Contract test suite (`npm test`)** | `3/3` passed (unit + M1–M6 integration) |
