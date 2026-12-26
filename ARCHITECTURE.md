# Krikbuzz Live — System Architecture

This document explains the production topology, sequenced data model, zero-loss WebSocket replay & post-reset recovery protocol, AI anti-hallucination guardrails, security architecture, 3D stadium engine, and 100,000-fan scaling blueprint behind **Krikbuzz Live**.

---

## 1. High-Level Production Architecture

```mermaid
flowchart LR
  subgraph Client["Browser / PWA — Vercel (krikbuzz-cricket-app.vercel.app)"]
    Loader["Light White-Indigo Preloader (~3.15s)"]
    UI["Landing Page + SaaS Glass Match Centre"]
    Radar["Aerial Wagon Wheel"]
    S3D["Lazy Three.js 3D Stadium v3"]
    SW["Service Worker (sw.js v19) + Offline Scorecard"]
    WSClient["useMatchStream (clientId, in-memory tabId, ?since=seq)"]
    BC["BroadcastChannel Cross-Tab Sync"]
  end

  subgraph Edge["External Managed Services"]
    Redis["Upstash Redis Pub/Sub (TLS rediss://)"]
    Gemini["Google AI Studio (gemini-3.5-flash-lite)"]
  end

  subgraph Server["Railway Always-On Node.js (krikbuzz-api-production-52d051a8.up.railway.app)"]
    API["Express 5 REST API (/api/*)"]
    Hub["WebSocket Hub (/ws)"]
    Sim["Ball Simulator (demo, 2.6s loop, 50/50 toss)"]
    DB["SQLite WAL (/data/krikbuzz.db Volume)"]
    Bus["MatchPubSub (Redis + Local Fallback)"]
    AI["Grounded AI + Numeric Verifier"]
    Mod["2-Stage Chat Moderation (Heuristic + Gemini)"]
    RL["Bounded Sliding-Window Rate Limiters"]
  end

  Loader --> UI
  UI -->|"HTTPS (VITE_API_URL)"| API
  WSClient <-->|"WSS (VITE_WS_URL)"| Hub
  WSClient <--> BC
  Radar --> S3D
  Sim --> DB
  Sim --> Bus
  Sim -. "async non-blocking" .-> AI
  AI --> Gemini
  Mod --> Gemini
  API --> DB
  API --> Bus
  API --> RL
  API --> Mod
  API --> AI
  Bus <-->|"pSubscribe krikbuzz:match:*"| Redis
  Bus <--> Hub
```

---

## 2. Sequenced Data Model & Persistence (`server/db/index.js`, `server/services/cricket.js`)

Persistence runs on Node's built-in `node:sqlite` (`DatabaseSync`) with:
- `PRAGMA journal_mode = WAL` (concurrent reads alongside writes)
- `PRAGMA foreign_keys = ON`
- `PRAGMA busy_timeout = 5000`
- Indexed lookups on `balls(match_id, seq)`, `balls(match_id, innings, over_num)`, `social_circle_members(user_id)`, and `social_circle_messages(circle_id, created_at DESC)`

### Tables
| Table | Purpose | Key Constraint |
| --- | --- | --- |
| `users` | Accounts & server-assigned roles (`fan` \| `admin`) | `email UNIQUE` |
| `matches` | Fixture metadata, squads, bowlers, toss (`metadata_json`), status | `id PRIMARY KEY` (`demo` always live) |
| `balls` | Immutable delivery stream + async AI commentary | `UNIQUE(match_id, seq)` |
| `predictions` | Per-over fan bucket picks & auto-scored points | `UNIQUE(match_id, user_id, innings, over_num)` |
| `chat_messages` | Public match fan chat (auto-cleared on match reset) | Indexed `(match_id, created_at DESC)` |
| `innings_summaries` | G2 AI innings summaries (3 factual highlights) | `UNIQUE(match_id, innings)` |
| `social_circles` | Private watch-party groups (max 12 members) | `invite_code UNIQUE` |
| `social_circle_members` | Circle memberships (preserved across match resets) | `PRIMARY KEY (circle_id, user_id)` |
| `social_circle_messages` | Private circle messages (auto-cleared on match reset) | Indexed `(circle_id, created_at DESC)` |

### Authoritative Cricket Math (`server/services/cricket.js`)
The scorecard (`computeScorecard`) is computed deterministically from stored balls:
- **Wides (`wd`)** and **no-balls (`nb`)** add runs/extras **without** incrementing `legalBalls` or overs (`0.1 → 0.2`).
- Wides do **not** increment batter balls faced.
- Byes (`b`) and leg-byes (`lb`) do **not** count against bowler runs conceded.
- Exact run rate: `(runs / legalBalls) * 6`.
- Over numbers are 1-indexed (`1` = `0.1–0.6`, `2` = `1.1–1.6`).
- Every new/looped `demo` match starts cleanly at `0.0` with a **fair 50/50 random coin toss** (`battingFirstCode` persisted in `matches.metadata_json`).

> **Production persistence**: Railway mounts a persistent volume at `/data` with `DB_PATH=/data/krikbuzz.db`. At multi-instance write scale, replace `server/db/index.js` with managed PostgreSQL (primary + read replicas).

---

## 3. Zero-Loss WebSocket Hub & Replay (`server/realtime/wsHub.js`)

### Reconnect & Replay Protocol (Walkthrough Answer #1)

```mermaid
sequenceDiagram
  participant C as Client (lastSeq = 10)
  participant H as WebSocket Hub
  participant DB as SQLite (balls)

  C->>H: Connect /ws?matchId=demo&clientId=X&tabId=T&since=10
  H->>H: Evict stale socket with same tabId
  H->>H: Set client.replaying = true, create buffer[]
  H->>C: snapshot (cached scorecard, viewerCount, socketCount, matchReset)
  H->>DB: SELECT * FROM balls WHERE match_id='demo' AND seq > effectiveSince ORDER BY seq ASC
  Note over H: Live ball #15 arrives mid-replay → queued in buffer[]
  DB-->>H: Balls [11, 12, 13, 14]
  H->>C: ball 11..14 (replayed: true)
  H->>C: replay_complete (since, replayedCount, lastSeq, matchReset)
  H->>H: Set replaying = false, flush buffer[] skipping seq <= lastSentSeq
  H->>C: ball 15 (live!)
```

### Post-Reset Replay Recovery
Because the `demo` match loops forever, a disconnected tab can wake up holding a stale `since` (e.g. `since = 180`) after the match already reset (`lastSeq = 40`).
- **Detection**: `const matchResetWhileAway = sinceSeq !== null && sinceSeq > snap.scorecard.lastSeq;`
- **Server recovery**: Flags `matchReset: true` on `snapshot` & `replay_complete`, sets `effectiveSince = 0` and `client.lastSentSeq = 0`, replays `1..lastSeq`, and resumes live streaming — preventing any delivery from being dropped.
- **Client recovery (`src/hooks/useMatchStream.ts`)**: Clears stale `balls`, `chat`, and `summaries`, resets `lastSeqRef.current`, and hydrates the new match snapshot seamlessly.

### Presence, Multi-Tab & Backpressure Guarantees
- **Unique viewer vs open tab counts**: `clientId` (`localStorage`) identifies a browser (`totalUniqueViewers`), while `totalConnections` tracks open sockets. Header tooltip surfaces both.
- **Per-mount in-memory `tabId`**: Avoids Chrome/Edge tab duplication cloning `sessionStorage` and causing mutual socket eviction loops; same-tab reconnects still cleanly evict that tab's own prior socket.
- **Instant tab-close updates**: `pagehide` handler sends a clean `ws.close(1000)` so viewer count updates within `~250ms` rather than waiting for the 15s ping/pong heartbeat.
- **Throttled presence broadcasts**: 250ms debounce prevents `O(N²)` connect storms.
- **Cross-tab sync**: `BroadcastChannel` propagates live balls, commentary, chat, leaderboard, `circle_ping`, and `reset` events to sibling tabs immediately.
- **Hygiene**: `perMessageDeflate: false`, `bufferedAmount > 1 MB` slow-consumer guard, and 2s snapshot cache invalidated on state mutations.

---

## 4. Predictions, Locking & Leaderboard (`server/services/predictions.js`)

- Buckets: `0-5`, `6-10`, `11+`.
- **Lock rule**: Predictions lock the instant **any** delivery is recorded in `(innings, over)` (or play has passed it) → `HTTP 409`.
- **No double predictions**: Enforced in both service logic and SQLite `UNIQUE(match_id, user_id, innings, over_num)` → `HTTP 409`.
- **Scoring**: Triggered atomically on the 6th legal ball or innings completion:
  - Exact bucket = **10 pts**
  - Adjacent bucket (`0-5 ↔ 6-10 ↔ 11+`) = **3 pts**
  - Otherwise = **0 pts**
- Broadcasts `prediction_result` and updated `leaderboard` events immediately over the hub.

---

## 5. Fan Chat & Private Social Circles (`server/app.js`, `server/services/moderation.js`, `server/services/circles.js`)

### Public Fan Chat (`M5`)
1. **Auth**: Valid Bearer JWT required (`401`).
2. **Sliding-window rate limiter**: Max **5 messages / 10 seconds** per `(matchId, userId)` → `HTTP 429` with `Retry-After`. Blocked abuse attempts still count toward the window so bots cannot spam the moderation model. Client UI (`src/components/social/ChatPanel.tsx`) mirrors the 10s rolling window so the cooldown auto-refills cleanly.
3. **Two-stage moderation**:
   - Stage 1: Deterministic regex + leetspeak normalization catching profanity, slurs, threats, repeated-char spam, and betting/scam links.
   - Stage 2: Gemini classification (`temperature: 0`) when `GEMINI_API_KEY` is configured.
   - Rejections return **`HTTP 422`** and never touch SQLite or WebSocket rooms.

### Private Social Circles
- Groups of up to **12 friends** created with a random 6-character invite code (`crypto.randomInt`).
- Membership checks (`isCircleMember`, `leaveCircle`) are strictly **match-scoped** (`JOIN social_circles`) to prevent cross-match IDOR (`403`).
- Private messages pass through the same rate limiter (`429`) and AI moderation (`422`).
- WebSocket emits only a privacy-safe **`{ type: "circle_ping", matchId, circleId }`** signal — private message bodies are never broadcast on the public WebSocket room.
- Match resets wipe `chat_messages` and `social_circle_messages` while preserving circle memberships.

---

## 6. Anti-Hallucination AI Guardrails (`server/services/ai.js`)

### How do we stop the AI from inventing stats? (Walkthrough Answer #2)
1. **Single-Ball Commentary (`M6a`)**:
   - Triggered **asynchronously** after DB insert and WS broadcast — never blocks the live feed.
   - Prompt contains **only** the single delivery's JSON (no totals, strike rates, or overs remaining).
   - Post-validation rejects contradictory lines (e.g., claiming a wicket on a non-wicket or a six on `< 6` batter runs), falling back to `deterministicBallCommentary`.
   - Patches SQLite and emits `{ type: "commentary", seq, commentary, source }`.
2. **Ask the Match (`M6b`)**:
   - Authoritative `matchFacts` JSON is computed directly from SQLite balls (the LLM never performs arithmetic).
   - Out-of-scope questions (weather, salaries, career history, future predictions, unavailable telemetry) are refused.
   - Gemini runs at `temperature: 0.1` with explicit `REFUSE:` system rules.
   - **Numeric grounding verifier (`verifyNumericGrounding`)**: Extracts every number in Gemini's reply and validates it against the exact set of numbers in `matchFacts`. Any ungrounded number triggers fallback to the deterministic verified answer engine.
3. **Innings Summary (`G2`)**:
   - Generated once per completed innings with exactly 3 factual highlights and stored in `innings_summaries`.

---

## 7. Horizontal Scaling & Fault-Tolerant Redis Pub/Sub (`server/realtime/pubsub.js`)

- When `REDIS_URL` is configured, `MatchPubSub` creates dedicated publisher and subscriber clients using `pSubscribe('krikbuzz:match:*')`.
- **Credential redaction**: Connection logs strip credentials and print only `${protocol}//${host}`.
- **Crash-safe resilience**: `publish()` wraps Redis calls in `try/catch` and falls back to the local in-process `EventEmitter` whenever Redis disconnects or errors (`ECONNABORTED`, `ECONNRESET`, DNS blips). Error logs are throttled (max 1 per 15s), and `ready` handlers automatically restore `connected = true` once Redis reconnects.
- Only **one** instance (`hub-1`) enables `SIMULATOR_ENABLED=true`; secondary hubs subscribe and fan out identical envelopes (`_instanceId`, `_publishedAt`).
- **Verified live (`hub-1` `:4011` → Upstash Redis TLS → `hub-2` `:4012` WS)**: **`114ms`** cross-hub delivery.

---

## 8. Security Architecture

| Control | Implementation |
| --- | --- |
| **HTTP Security Headers** | `x-powered-by` disabled, `trust proxy` set (`1`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), geolocation=(), microphone=(self)` |
| **Payload Cap** | `express.json({ limit: '100kb' })` |
| **Auth Rate Limiting** | IP sliding-window limiter (`30 req / 60s`) on `/api/auth/signup` and `/api/auth/login` |
| **Bounded Limiter Memory** | `SlidingWindowRateLimiter` prunes expired keys whenever `hits.size > 500` |
| **JWT & RBAC** | `HS256` explicitly pinned in `jwt.verify`; public signup forces `role: "fan"`; admin routes return `401`/`403` server-side |
| **Cross-Match IDOR Guard** | `isCircleMember` and `leaveCircle` validate `social_circles.match_id = req.params.id` |
| **Production Startup Warnings** | Logs `[security]` warnings if `NODE_ENV=production` runs with default `JWT_SECRET` or `ADMIN_PASSWORD` |
| **Supply Chain & Static Checks** | `npm audit --omit=dev` → `0 vulnerabilities`; zero XSS sinks (`dangerouslySetInnerHTML`, `innerHTML`, `eval`); zero secrets in git history |

---

## 9. Frontend Design System, Bundling & 3D Stadium (`src/`)

- **Unified Light White-Indigo SaaS Glass Theme (`src/styles/index.css`, `src/styles/landing.css`, `src/hooks/useTheme.ts`)**:
  - Default Light Mode locked in `index.html` (ignores `prefers-color-scheme: dark`; respects explicit user toggle persisted in `localStorage`).
  - Preloader (`LandingPreloader.tsx`): Pure white-indigo canvas (`#FFFFFF → #EEF1FA`), rotating hairline arc, `~3.15s` smooth ease (`t^2.2`), brief `100%` hold, once per session (`sessionStorage`), callbacks stored in `useRef` so background WS ticks never reset the timer, `prefers-reduced-motion` safe.
  - Landing page (`LandingPage.tsx`): Fixed frosted navbar, hero + phone mockup, ticker strip, 6 feature cards, 3 steps, Download CTA, footer.
- **PWA & Cache Hygiene (`server/app.js`, `public/sw.js`)**:
  - `index.html` and `/sw.js` served with `Cache-Control: no-store`.
  - Service worker (`krikbuzz-live-v19`) uses network-first HTML/API with offline scorecard caching in `localStorage`.
- **Vite Code Splitting (`vite.config.ts`)**:
  - `manualChunks` separates `react-vendor`, `motion`, and `icons`.
  - `Stadium3DModal` is loaded via `React.lazy` (`613.23 kB` / `154.33 kB` gzip).
- **3D Stadium v3 (`src/components/match/Stadium3DModal.tsx`)**:
  - Built with `three` + `OrbitControls`: aerial stadium turf, multi-tier seating bowl with procedural crowd texture, illuminated glass press boxes, 20 exterior steel buttress columns, LED fascia rings, truss-legged live scoreboard, soft radial-gradient `THREE.Sprite` floodlight halos (`AdditiveBlending`), pulsing shot landing ring, gentle auto-orbit toggle, articulated 3D cricketers with run-up/swing animation, floating projected HTML nameplates, and `Broadcast` / `Aerial` / `Crease` / `Bowler` presets.
  - Automatically switches sky/lighting between Day (Light mode) and Floodlit Night (Dark mode), and updates jersey colors on innings switch.

---

## 10. Scaling to 100,000 Concurrent Fans (Walkthrough Answer #3)

What breaks first at 100k concurrent fans, and how each layer evolves:

| Bottleneck at 100k Fans | Why It Breaks | Production Solution |
| --- | --- | --- |
| **Single Node WS process** | ~10–20k sockets/node memory, FD & event-loop limits | 8–10 stateless WS pods behind L4/L7 LB bridged via sharded Redis Pub/Sub / Kafka / NATS (already abstracted in `MatchPubSub`) |
| **SQLite single-writer lock** | Concurrent predictions, chat writes & cold snapshot reads | Migrate to managed **PostgreSQL** (primary + read replicas + PgBouncer); cache scorecards & recent balls in **Redis** |
| **In-memory rate limiter** | Users can bypass `5/10s` across different pods | Move `SlidingWindowRateLimiter` to a shared **Redis Lua sliding-window counter** |
| **Instance-local presence counts** | Each pod only counts its own sockets | Maintain Redis `SADD`/`SCARD` (or HyperLogLog/TTL sets) per `matchId` for global viewer counts |
| **Reconnect thundering herd** | Mobile tower drops cause simultaneous reconnect spikes | Jittered exponential backoff + CDN-cached HTTP delta endpoint (`GET /api/matches/:id/balls?since=<seq>`) |
| **LLM quota & latency** | Per-fan AI calls would blow cost & latency | Commentary is already generated **once per ball** centrally; add 3–5s caching for repeated `Ask the match` queries |

---

## 11. Verified Benchmark & Production Audit Summary

| Check | Result |
| --- | --- |
| **`npm test`** | `3/3` passed (unit math, moderation, M1–M6 integration contract) |
| **`node scripts/full-audit.js` (100 clients)** | `100/100` delivered, `0` missed, `0` dupes (`connect=579ms`, `p50=222ms`, `p95=236ms`, `max=237ms`, `final connections=0`) |
| **20 simultaneous reconnect replays** | Exact ascending `[3, 4, 5, 6, 7]`, `0` missed, `0` dupes |
| **Tab dedupe (5 tabs, same browser)** | `totalConnections=5`, `totalUniqueViewers=1` |
| **G1 Redis 2-instance proof** | `hub-1` → Upstash Redis TLS → `hub-2` WS in `114ms` |
| **Live post-reset WS recovery (Railway)** | `?since=9999` → `matchReset: true`, replayed `228` balls from `0`, then streamed live `seq=229` |
| **Live browser QA (Vercel → Railway)** | All 7 tabs, live reconnect replay & 3D Stadium (`createPortal`), `0` console/WebGL errors, `0` failed HTTP requests |
| **Live 20-client Railway WS fan-out** | `20/20` delivered, `0` dupes, `426ms` total spread |
| **Dependency security audit** | `npm audit --omit=dev` → `0 vulnerabilities` |
