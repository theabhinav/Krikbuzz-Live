# Krikbuzz Live — Real-Time Cricket Match Centre with AI

A broadcast-grade, mobile-first live cricket match centre engineered for sub-second ball fan-out, zero-loss reconnect replay, over predictions with live leaderboard, rate-limited & AI-moderated fan chat, grounded Google AI Studio (Gemini) commentary & Q&A, and PWA offline support.

UI design system generated using **Google Stitch** (`projects/4011456068043050342` — see [DESIGN.md](./DESIGN.md)).

## Architecture

```mermaid
flowchart LR
  subgraph Client["Mobile-First PWA (React 19 + Tailwind v4)"]
    UI["Scoreboard / Feed / Predict / Chat / Ask AI"]
    SW["Service Worker (sw.js) + Offline Scorecard Cache"]
    WSClient["WebSocket Client (?matchId=demo&since=lastSeq)"]
  end

  subgraph Backend["Node.js 24 Express 5 + ws"]
    API["REST API (/api/*)"]
    WSHub["WebSocket Hub (/ws)"]
    Sim["Ball Simulator (demo, 2.6s loop)"]
    DB["SQLite (WAL Mode, node:sqlite)"]
    Bus["Pub/Sub Bus (Redis / Local Fallback)"]
    AI["Google AI Studio (@google/genai) + Grounded Fallback"]
  end

  UI --> API
  WSClient <--> WSHub
  Sim --> DB
  Sim --> Bus
  Sim -. "async non-blocking" .-> AI
  API --> DB
  API --> Bus
  API --> AI
  Bus <--> WSHub
```

## Quick Start

```bash
npm install
cp .env.example .env   # Optional: add GEMINI_API_KEY from Google AI Studio
npm run dev            # Starts API (:4000) + Vite Web Client (:5173)
```

Production single-server build:

```bash
npm run build
npm start              # Serves API, WebSocket hub, and built PWA on :4000
```

Default seeded accounts:
- **Admin** (server-seeded only): `admin@krikbuzz.live` / `Admin@12345`
- **Fans**: Sign up via UI or `POST /api/auth/signup` (server strictly enforces `role: "fan"`).

## Google AI Studio Setup (Gemini)

1. Get a free API key at [Google AI Studio](https://aistudio.google.com/apikey).
2. Add it to `.env`:
   ```env
   GEMINI_API_KEY=your_key_here
   GEMINI_MODEL=gemini-2.5-flash
   ```
3. Restart the server. Check `GET /api/ai/status` or the Admin tab to verify `"provider": "google-ai-studio"`.

Without `GEMINI_API_KEY`, Krikbuzz Live automatically runs its **deterministic grounded fallback engine** for commentary, Ask-the-match Q&A, chat moderation, and innings summaries—so all contracts and tests pass reliably offline too.

## Scaling Across 2 Instances with Redis Pub/Sub (G1)

```bash
# Option A: Docker Compose (Redis + hub-1 on :4001 + hub-2 on :4002)
docker compose up

# Option B: Local Redis on :6379
REDIS_URL=redis://localhost:6379 npm run start:cluster:1
REDIS_URL=redis://localhost:6379 SIMULATOR_ENABLED=false npm run start:cluster:2
```

When `REDIS_URL` is set, `server/pubsub.js` subscribes via `pSubscribe('krikbuzz:match:*')`. Only `hub-1` runs the ball simulator; every ball, commentary patch, chat message, prediction score, and innings summary fans out instantaneously across both hubs.

## Required Contract Endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | `{ "status": "ok", ... }` + pub/sub, WS & AI status |
| `POST` | `/api/auth/signup` | Public | `{ email, password, name }` → `{ token, user }` (role always `fan`) |
| `POST` | `/api/auth/login` | Public | `{ email, password }` → `{ token, user }` |
| `GET` | `/api/matches` | Public | All matches with live scorecard summaries |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Public | Every ball with `seq > since`, ordered ascending |
| `WS` | `/ws?matchId=<id>&since=<seq>` | Public | Replays missed balls in order, then streams live `type: "ball"` |
| `POST` | `/api/matches/:id/predictions` | Bearer | `{ innings, over, bucket }` (`0-5`, `6-10`, `11+`), locked on over start |
| `GET` | `/api/matches/:id/leaderboard` | Public | Live ranked fan leaderboard (`10` exact / `3` adjacent) |
| `POST` | `/api/matches/:id/chat` | Bearer | Rate limited `5 / 10s` (`429`), AI moderated (`422`) |
| `POST` | `/api/matches/:id/ask` | Optional | Grounded match Q&A (`{ "answer": "..." }`, safe refusal) |
| `POST` | `/api/matches/:id/simulate` | Admin | Injects delivery / batch / pause / reset (`401`/`403` otherwise) |

## Verification & Load Testing

```bash
npm test                                    # Unit + full contract test suite (M1–M6)
node scripts/loadtest.js http://localhost:4000   # 50-client WS fan-out (<1s) + replay test
```

## Walkthrough Deep-Dive

### 1. How a reconnecting fan gets missed balls (zero loss, zero duplicates)
- Every ball persisted in SQLite gets a monotonically increasing integer `seq` unique per `(match_id, seq)` with an index on `(match_id, seq)`.
- The client tracks `lastSeqRef` and automatically reconnects to `/ws?matchId=demo&since=<lastSeq>`.
- On connection, `server/wsHub.js` puts the client in `replaying = true` mode with an in-memory `buffer[]`.
- It sends a `snapshot`, then replays every DB ball with `seq > since` in strict ascending order, advancing `client.lastSentSeq`.
- Only after replay finishes does it flush `buffer[]`, **dropping any buffered ball with `seq <= client.lastSentSeq`**. This closes the classic race condition between DB replay and concurrent live deliveries.

### 2. How we stop the AI from inventing stats
- **Single-ball commentary (`M6a`)**: Receives *only* that delivery's JSON packet (no match totals/overs remaining). Post-checks prevent claiming a wicket on a non-wicket or a six on `< 6` runs, and generation is fire-and-forget so it never blocks the live feed.
- **Ask the match (`M6b`)**:
  1. Computes exact authoritative `matchFacts` from SQLite balls (never trusts LLM arithmetic).
  2. Scope guardrail rejects out-of-scope queries (weather, salaries, future winners, career stats, unavailable telemetry).
  3. Calls Gemini with `temperature: 0.1` and strict `REFUSE:` instructions.
  4. **Numeric grounding verifier**: extracts every number from Gemini's answer and checks it against the numbers actually present in `matchFacts`. If an ungrounded number slips through, it transparently falls back to our verified deterministic answer engine.

### 3. What breaks first at 100,000 concurrent fans
1. **Single-process Node WebSocket memory & event-loop fan-out**: 100k TLS+WS connections need horizontal sharding behind an L4/L7 load balancer (~10–20k sockets per node) connected via Redis Pub/Sub (or NATS/Kafka) — already architected in `server/pubsub.js`.
2. **SQLite single-writer lock & disk I/O**: Concurrent predictions, chat writes, and `getAllMatchBalls()` per WS connect would saturate SQLite. Move to **PostgreSQL** (read replicas + connection pooling via PgBouncer), cache computed scorecards and recent balls in **Redis**, and materialize ball aggregates incrementally rather than replaying all balls on every connect.
3. **Thundering herd on reconnect / match start**: A momentary mobile tower drop causes thousands of clients to reconnect at once. Add **jittered exponential backoff**, CDN-cached HTTP range/ball-delta snapshots (`GET /balls?since=N`), and rate-limited snapshot endpoints.
4. **LLM API rate limits & latency**: Generating Gemini commentary per fan would melt quotas; instead generate commentary **once per ball** centrally (asynchronously after WS fan-out), cache identical `Ask the match` queries for 3–5 seconds, and pre-filter abusive chat deterministically before hitting the LLM.
5. **In-memory chat rate limiter**: `SlidingWindowRateLimiter` must move to a shared **Redis Lua/sliding-window counter** so fans can't bypass 5 msgs / 10s by hitting different hub instances.
