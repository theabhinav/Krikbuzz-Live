# Krikbuzz Live

> A real-time cricket match centre engineered for sub-second WebSocket fan-out, zero-loss sequence replay (including post-reset recovery), locked over predictions, rate-limited & AI-moderated fan chat, private **Social Circles**, grounded Gemini AI commentary & Q&A, and a lazy-loaded **Three.js 3D Cricket Stadium** — wrapped in a unified **Light White-Indigo SaaS Glass** design system with optional Dark Mode.

---

## Live Production Deployment

| Service | URL | Notes |
| --- | --- | --- |
| **Web Client (Vercel)** | https://krikbuzz-cricket-app.vercel.app | React 19 + Vite PWA, connected via `VITE_API_URL` & `VITE_WS_URL` |
| **API & WebSocket Hub (Railway)** | https://krikbuzz-api-production-52d051a8.up.railway.app | Always-on Node.js backend + persistent `/data` volume + Redis + Gemini |
| **Health Endpoint** | `GET /api/health` on Railway | Live status, WS stats, Redis pub/sub state, and Gemini readiness |
| **Live WebSocket** | `wss://krikbuzz-api-production-52d051a8.up.railway.app/ws?matchId=demo` | Streaming `type: "ball"` with deterministic `?since=<seq>` replay |

> **Note**: Both Vercel and Railway are linked to `main` on `theabhinav/Krikbuzz-Live` (auto-deploy on push).

---

## Highlights & Feature Coverage

- **Sub-Second Live Updates (`M3`)**: Verified across **100 concurrent WebSocket clients** (`100/100` delivered, `0` missed, `0` duplicates, `connect = 579ms`, `p50 = 222ms`, `p95 = 236ms`, `max = 237ms`).
- **Zero-Loss Reconnect & Post-Reset Replay (`M3`)**:
  - Clients pass `?since=<lastSeq>` and receive every missed ball in strict ascending order *before* buffered live balls resume.
  - **Post-reset recovery**: If the `demo` match loops/resets while a tab is offline (`since > lastSeq`), the hub flags `matchReset: true` and replays cleanly from `seq = 0` so no tab ever freezes.
- **Unified Light White-Indigo SaaS Landing & Preloader (`M7`)**:
  - Pure white-indigo frosted SaaS preloader (`~3.15s` smooth ease, once per session via `sessionStorage`, `prefers-reduced-motion` safe, `useRef`-guarded so live WS ticks never restart it).
  - Landing page with fixed frosted navbar, hero `"Every ball. Live."`, light glass phone mockup (`Mumbai Mariners` vs `Bengaluru Blazers`), live ticker strip, 6 feature cards, 3-step guide, Download CTA, and footer.
  - **Default Light Mode** (`index.html` ignores system dark preference unless explicitly saved) with seamless Dark Mode toggle inside the match centre.
- **Accurate Scorecard & Live Match Flow (`M2`)**:
  - Starts fresh from Over 1 (`0.0`) with a **fair 50/50 random coin toss** on every new match (`battingFirstCode` persisted in `matches.metadata_json`).
  - Wides (`wd`) and no-balls (`nb`) add runs without incrementing legal balls/overs; byes/leg-byes exclude bowler runs; run rate is exact `(runs / legalBalls) * 6`.
- **Interactive 3D Stadium & Aerial Wagon Wheel**:
  - Click the photorealistic **Wagon Wheel** to launch a lazy-loaded (`613 kB` chunk) **Three.js WebGL 3D Stadium** with multi-tier seating bowl, crowd texture, illuminated glass press boxes, exterior steel buttresses, LED fascia rings, truss-legged live scoreboard, soft radial-gradient floodlight halos, pulsing landing ring, gentle auto-orbit, articulated 3D cricketers with run-up/swing animation, floating nameplates, and `Broadcast` / `Aerial` / `Crease` / `Bowler` camera presets.
  - Adapts automatically to **Light (Day)** and **Dark (Floodlit Night)** themes.
- **Predictions & Live Leaderboard (`M4`)**: Predict `0-5`, `6-10`, or `11+` runs before an over begins. Locked on ball 1 (`409`), unique per fan per over (`409`), auto-scored (`10` exact / `3` adjacent), live ranked standings via WebSocket.
- **Moderated Fan Chat (`M5`)**: Real-time match chat with a **`5 msgs / 10s`** sliding-window rate limit (`429`), auto-refilling UI cooldown indicator, layered deterministic + Gemini AI moderation (`422`), and auto-clearing chat history on match reset.
- **Private Social Circles (Watch Parties)**: Create or join private friend circles (up to 12 members) with a 6-character invite code, member-only access (`403`) scoped to the match, rate limiting (`429`), AI moderation (`422`), and privacy-safe `circle_ping` WS signals (no private message bodies broadcast publicly).
- **Playing XI & Squads**: Dedicated `Squads` tab separating both teams (`IND` & `AUS`, 11 players each) with filter pills, roles (`Captain`, `WK`, `Batter`, `All-Rounder`, `Bowler`), and live match stats.
- **Grounded AI (`M6`, `G2`)**:
  - Asynchronous single-ball commentary generated from delivery JSON only (never blocks live fan-out).
  - *"Ask the match"* Q&A grounded in computed match facts with a numeric verification guardrail and out-of-scope refusal.
  - Automatic innings summary with 3 factual highlights at innings end.
- **Scaling & Bonus (`G1`, PWA, Push, Voice)**:
  - **Live Upstash Redis Pub/Sub (`G1`)**: Verified cross-instance fan-out (`hub-1` → Upstash Redis TLS → `hub-2` WS) in **`114ms`**, with automatic local fallback on transient Redis blips and redacted connection logs.
  - Offline PWA scorecard (`public/sw.js` `krikbuzz-live-v19`, network-first navigation/API), wicket push notifications + sound cues, and Voice *"Ask the match"* (Web Speech API).
- **Accurate Viewer Counting & Tab Hygiene**:
  - Shared `clientId` (`localStorage`) counts unique viewers separately from raw sockets (`totalUniqueViewers` vs `totalConnections`).
  - Per-mount in-memory `tabId` ensures duplicated browser tabs never evict each other's socket.
  - `pagehide` clean close drops viewer count within `~250ms` when a tab closes; header tooltip shows `X unique viewers • Y open tabs`.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite 6 (manual chunks), Tailwind CSS v4, Framer Motion, Lucide Icons, Three.js (`OrbitControls`) |
| **Backend** | Node.js `>=22.5` (v24/v26 compatible), Express 5, `ws` (native WebSockets), JWT (`HS256` pinned) + `bcryptjs` |
| **Database** | SQLite (WAL mode via built-in `node:sqlite`) — persistent `/data/krikbuzz.db` volume on Railway |
| **Pub/Sub Scaling** | Redis Pub/Sub (`redis` v5, Upstash TLS verified) with crash-safe local `EventEmitter` fallback |
| **AI** | Google AI Studio (`@google/genai`, `gemini-3.5-flash-lite`) + deterministic grounded fallback |
| **Hosting** | Vercel (static Vite frontend) + Railway (always-on API, WS hub, simulator, persistent volume) |
| **Testing** | Node built-in test runner (`node:test`) + 100-client stress & full contract audit script |

---

## Quick Start (Local)

### 1. Install & Run (Development)
```bash
git clone https://github.com/theabhinav/Krikbuzz-Live.git
cd Krikbuzz-Live
npm install
cp .env.example .env   # Optional: add GEMINI_API_KEY and REDIS_URL
npm run dev            # API (:4000) + Vite Web Client (:5173)
```

### 2. Production Build (Single Server)
```bash
npm run build
npm start              # Serves dist/, REST API, WebSocket hub, simulator & PWA on :4000
```

Open **http://localhost:4000** — the always-live `demo` match (`IND` vs `AUS`) starts from `0.0`, bowls a delivery every `2.6s`, and loops forever.

### Default Accounts
- **Admin** (server-seeded only; public signup can never grant `admin`):
  - Email: `admin@krikbuzz.live`
  - Password: `Admin@12345` *(dev default — **always override** `ADMIN_EMAIL` / `ADMIN_PASSWORD` in production)*
- **Fans**: Register via UI or `POST /api/auth/signup` (server strictly assigns `role: "fan"`).

---

## Environment Variables

### Backend (`.env` / Railway)
| Variable | Purpose | Default / Example |
| --- | --- | --- |
| `NODE_ENV` | Runtime mode (enables weak-default security warnings in `production`) | `production` |
| `PORT` | HTTP/WS port (injected automatically by Railway) | `4000` |
| `INSTANCE_ID` | Hub node identifier included in WS/health telemetry | `hub-1` |
| `DB_PATH` | SQLite file path (point to persistent volume in production) | `/data/krikbuzz.db` |
| `JWT_SECRET` | Strong random signing secret (`HS256`) | *(required in prod)* |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Server-seeded admin account credentials | *(change in prod)* |
| `SIMULATOR_ENABLED` | Enable on **one** hub instance only when scaling horizontally | `true` |
| `SIMULATOR_INTERVAL_MS` | Delivery cadence in milliseconds (`>= 800`) | `2600` |
| `GEMINI_API_KEY` | Google AI Studio key (optional — falls back to deterministic grounded engine) | — |
| `GEMINI_MODEL` | Gemini model ID | `gemini-3.5-flash-lite` |
| `REDIS_URL` | Optional Upstash / Redis TLS URL (`rediss://...`) for G1 multi-instance Pub/Sub | — |

### Frontend (Vercel — Split Deployment)
| Variable | Purpose | Example |
| --- | --- | --- |
| `VITE_API_URL` | Base HTTPS URL of the backend API (unset = same-origin) | `https://krikbuzz-api-production-52d051a8.up.railway.app` |
| `VITE_WS_URL` | Explicit WSS endpoint (optional; auto-derived from `VITE_API_URL` if omitted) | `wss://krikbuzz-api-production-52d051a8.up.railway.app/ws` |

---

## Multi-Instance Scaling with Redis Pub/Sub (G1)

```bash
# Instance 1 runs the simulator; Instance 2 subscribes via Redis Pub/Sub
REDIS_URL=redis://localhost:6379 npm run start:cluster:1
REDIS_URL=redis://localhost:6379 SIMULATOR_ENABLED=false npm run start:cluster:2
```

Verified live with **two local hubs (`hub-1` on `:4011` and `hub-2` on `:4012`) bridged over Upstash Redis TLS**:
- Ball triggered on `hub-1` delivered to a WebSocket client connected to `hub-2` with `_instanceId: "hub-1"` in **`114ms`**.
- Connection logs automatically redact credentials (`rediss://<host>` only).

---

## API & WebSocket Contract

| Method | Endpoint | Auth | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | `{ "status": "ok", ... }` + WS, pub/sub & AI telemetry |
| `GET` | `/api/ai/status` | Public | Active AI provider, model, and feature flags |
| `POST` | `/api/auth/signup` | Public | `{ email, password, name }` → `{ token, user }` (`role: "fan"`, `30/60s` IP limit) |
| `POST` | `/api/auth/login` | Public | `{ email, password }` → `{ token, user }` (`30/60s` IP limit) |
| `GET` | `/api/auth/me` | Bearer | Current authenticated user |
| `GET` | `/api/matches` | Public | Match list with live scorecard summaries |
| `GET` | `/api/matches/:id` | Public | Full scorecard + squads + innings summaries |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Public | Every ball with `seq > since`, ascending |
| `WS` | `/ws?matchId=<id>&since=<seq>` | Public | Replays missed balls (or resets from `0` if match looped) before live `type: "ball"` |
| `POST` | `/api/matches/:id/predictions` | Bearer | `{ innings, over, bucket }` (`0-5` \| `6-10` \| `11+`) |
| `GET` | `/api/matches/:id/predictions/me` | Bearer | Signed-in fan's submitted predictions |
| `GET` | `/api/matches/:id/leaderboard` | Public | Live ranked prediction leaderboard |
| `GET` | `/api/matches/:id/chat?limit=50` | Public | Recent match chat history |
| `POST` | `/api/matches/:id/chat` | Bearer | Rate limit `5 / 10s` (`429`), AI moderation (`422`) |
| `GET/POST` | `/api/matches/:id/circles` | Bearer | List or create private watch-party Social Circles |
| `POST` | `/api/matches/:id/circles/join` | Bearer | Join a private circle via 6-char `inviteCode` |
| `GET/POST` | `/api/matches/:id/circles/:circleId/messages` | Bearer | Member-only (`403`, match-scoped) private chat with moderation (`422`) |
| `DELETE` | `/api/matches/:id/circles/:circleId/leave` | Bearer | Leave circle (auto-deletes empty circles) |
| `POST` | `/api/matches/:id/ask` | Optional | Grounded Q&A → `{ answer, grounded, refused, sources, mode }` |
| `POST` | `/api/matches/:id/simulate` | Admin | Inject ball / batch / pause / reset (`401` unauth, `403` fan) |

---

## Security Posture

- **HTTP Security Headers** (`server/app.js`): `x-powered-by` disabled, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), geolocation=(), microphone=(self)`.
- **Auth & Access Control**: `bcryptjs` password hashing, `HS256`-pinned JWT verification, strict server-assigned `fan` role on signup, `30/60s` IP rate limiting on auth routes, `100kb` JSON body limit, match-scoped circle membership checks (prevents cross-match IDOR).
- **Secrets & Logs**: Zero secrets committed in repo or git history; Redis connection URLs redacted in stdout logs; `production` startup warnings when default `JWT_SECRET` or `ADMIN_PASSWORD` is detected.
- **Dependencies**: `npm audit --omit=dev` → **`0 vulnerabilities`**.

---

## Verification & Benchmarks

```bash
npm test                                       # Unit + M1–M6 contract tests
npx tsc --noEmit                               # Strict TypeScript check
npm run build                                  # Production Vite bundle (chunked)
node scripts/loadtest.js http://localhost:4000 # 50-client WS fan-out + replay test
node scripts/full-audit.js                     # Full 100-client + contract + tab-dedupe audit
```

Latest verified results:
- **`npm test`**: **`3/3` passed** (unit overs/scoring + moderation + M1–M6 integration contract).
- **`npx tsc --noEmit` & `npm run build`**: **`0` TS errors**; main chunk `649.67 kB` (`160.39 kB` gzip), `Stadium3DModal` lazy chunk `613.23 kB` (`154.33 kB` gzip), `motion` `166.67 kB`, `icons` `43.00 kB`.
- **`node scripts/full-audit.js` (100% pass)**:
  - **100 concurrent WS clients**: `100/100` delivered, **`0` missed, `0` duplicates** (`connect = 579ms`, `p50 = 222ms`, `p95 = 236ms`, `max = 237ms`).
  - **20 simultaneous reconnect replays**: exact `[3, 4, 5, 6, 7]`, `0` missed, `0` duplicates.
  - **Tab dedupe**: 5 tabs in same browser = **`1` unique viewer**.
  - **Final leaked sockets**: `0`.
- **Live G1 Redis 2-Instance Proof**: `hub-1` → Upstash Redis TLS → `hub-2` WS in **`114ms`**.
- **Live Production Verification**:
  - Railway `/api/health`: `200 OK` (Redis connected, `gemini-3.5-flash-lite` live, security headers present).
  - Live `/ask` response: `mode: "gemini"`, `grounded: true`.
  - Live 20-client Railway WS fan-out: `20/20` delivered, `0` dupes, `426ms` arrival spread.
  - Railway post-reset WS recovery (`?since=9999`): `matchReset: true`, replayed `228` balls cleanly from `0`, then streamed live `seq=229`.
  - Vercel → Railway end-to-end 7-tab + 3D + reconnect browser QA: `0` console/WebGL errors, `0` failed HTTP requests, `0` horizontal overflow.

---

## Documentation

- [ARCHITECTURE.md](./ARCHITECTURE.md) — System diagrams, data model, replay & post-reset protocol, AI grounding guardrails, security architecture, 3D stadium design, and 100k-fan scaling blueprint.

---

## Project Structure

```text
├── server/
│   ├── index.js                 # Entry point (HTTP, WS hub, Simulator, prod security warnings)
│   ├── app.js                   # Express 5 REST API, security headers & rate limiters
│   ├── config/index.js          # Environment config, CLI flags & defaults
│   ├── db/index.js              # SQLite (WAL) schema, migrations & prepared queries
│   ├── services/
│   │   ├── auth.js              # JWT (HS256 pinned) + bcrypt auth & strict RBAC
│   │   ├── cricket.js           # Scorecard math (legal balls, extras, RR, squads)
│   │   ├── predictions.js       # Locking, uniqueness, auto-scoring & leaderboard
│   │   ├── circles.js           # Match-scoped private Social Circles (max 12)
│   │   ├── ai.js                # Grounded Gemini commentary, Q&A & innings summary
│   │   ├── moderation.js        # Deterministic + Gemini chat moderation (422)
│   │   └── simulator.js         # Always-live looping simulator + 50/50 random toss
│   └── realtime/
│       ├── pubsub.js            # Redis Pub/Sub adapter + crash-safe local fallback
│       └── wsHub.js             # WebSocket hub (replay buffer, post-reset recovery, dedupe)
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── vite-env.d.ts
│   ├── styles/                  # index.css (SaaS glass tokens), landing.css
│   ├── types/index.ts           # Shared TypeScript interfaces
│   ├── services/api.ts          # REST/WS client (VITE_API_URL split-deploy + offline cache)
│   ├── hooks/                   # useMatchStream.ts, useTheme.ts
│   ├── utils/index.ts           # Push notifications, audio cues & formatters
│   └── components/
│       ├── layout/Header.tsx
│       ├── landing/             # LandingPage.tsx, LandingPreloader.tsx
│       ├── match/               # Scoreboard, LiveFeed, Scorecard, Squads, FieldRadar, Stadium3DModal
│       ├── social/              # PredictPanel, ChatPanel, SocialPanel
│       ├── ai/AskAiPanel.tsx
│       └── auth/                # AuthModal.tsx, AdminPanel.tsx
├── public/
│   ├── images/cricket-field.jpg # Aerial cricket ground texture
│   ├── icons/icon.svg           # PWA app icon
│   ├── sw.js                    # Network-first PWA service worker (krikbuzz-live-v19)
│   └── manifest.webmanifest
├── tests/contract.test.js
├── scripts/
│   ├── loadtest.js              # 50-client WS load & replay verification
│   └── full-audit.js            # 100-client full M1–M6 & Social Circles audit
├── vite.config.ts               # Build config + manualChunks code splitting
├── README.md
└── ARCHITECTURE.md
```

---

## License

MIT
