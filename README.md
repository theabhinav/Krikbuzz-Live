# Krikbuzz Live

> A real-time cricket match centre engineered for sub-second ball fan-out, zero-loss WebSocket replay, over predictions, moderated fan chat, grounded Gemini AI commentary & Q&A, and an interactive **3D Cricket Stadium** — wrapped in a **Crisp Indigo Broadcast** UI with seamless **Light & Dark mode**.

---

## Highlights

- **Sub-Second Live Updates (`M3`)**: WebSocket fan-out verified across **100 concurrent clients** (`p50 = 30ms`, `p95 = 40ms`, `max = 41ms`, `0` missed, `0` duplicates).
- **Zero-Loss Reconnect Replay (`M3`)**: Reconnecting clients pass `?since=<lastSeq>` and receive every missed ball in strict ascending order *before* live deliveries resume—with zero gaps and zero duplicates.
- **Opening SaaS Landing Page & Animated Preloader**: Dark navy (`#0A0F1F`) + neon green (`#22E57A`) opening page with spinning cricket-ball preloader (`< 2.5s`, once per session, `prefers-reduced-motion`), live match ticker, phone mockup, 6 feature cards, and 3-step flow.
- **Crisp Indigo SaaS Glass UI + Light / Dark Mode (`M7`)**: Floating frosted-glass top bar, ambient glow orbs, subtle dot-grid backdrop, authentic SVG flags, instant theme persistence, keyboard & screen-reader basics, and cross-tab sync via `BroadcastChannel`.
- **Interactive 3D Stadium & Aerial Wagon Wheel**: Click the photorealistic **Wagon Wheel** to launch a lazy-loaded **Three.js WebGL 3D Stadium** with multi-tier sloped stands, illuminated glass press boxes, exterior steel buttress pylons, LED fascia rings, truss-legged live scoreboard, volumetric floodlight halos, articulated 3D cricketers, animated run-up & swing, pulsing landing ring, gentle auto-orbit, floating nameplates, and `Broadcast` / `Aerial` / `Crease` / `Bowler` camera presets. Adapts automatically to **Light (Day Match)** and **Dark (Floodlit Night Match)** modes.
- **Private Social Circles (Watch Parties)**: Create or join private friend circles (5–12 members) using a 6-character invite code and chat live with friends alongside the match score — protected by member-only access (`403`), rate limiting, and AI moderation (`422`).
- **Playing XI & Squads**: Dedicated `Squads` tab separating both teams (`IND` & `AUS`) with full player names, roles (`Captain`, `WK`, `Batter`, `All-Rounder`, `Bowler`), batting/bowling styles, and live match stats.
- **Predictions & Live Leaderboard (`M4`)**: Predict `0-5`, `6-10`, or `11+` runs before each over begins. Locked on first delivery (`409`), unique per fan per over (`409`), auto-scored (`10` exact / `3` adjacent), live standings via WebSocket.
- **Moderated Fan Chat (`M5`)**: Real-time match chat with a `5 msgs / 10s` sliding-window rate limiter (`429`) and layered deterministic + Gemini AI moderation (`422`).
- **Grounded AI (`M6`, `G2`)**:
  - One-line asynchronous AI commentary per delivery (never blocks the live feed).
  - *"Ask the match"* Q&A backed by computed match facts + strict numeric verification guardrail (refuses unanswerable questions).
  - Auto-generated innings summary with 3 factual highlights when an innings concludes.
- **Bonus & Scaling (`G1`)**: Redis Pub/Sub multi-instance adapter, offline PWA scorecard cache (`sw.js`), wicket push notifications + sound cues, and Voice *"Ask the match"* (Web Speech API).

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite 6, Tailwind CSS v4, Lucide Icons, Three.js (`OrbitControls`) |
| **Backend** | Node.js 24, Express 5, `ws` (native WebSockets), JWT + `bcryptjs` |
| **Database** | SQLite (WAL mode via built-in `node:sqlite`) — zero-config persistent storage |
| **Pub/Sub Scaling** | Redis Pub/Sub (`redis` v5) with automatic local `EventEmitter` fallback |
| **AI** | Google AI Studio (`@google/genai`, `gemini-2.5-flash`) + deterministic grounded fallback |
| **Testing** | Node built-in test runner (`node:test`) + custom 100-client stress & replay audit script |

---

## Quick Start

### 1. Install & Run (Development)
```bash
git clone https://github.com/theabhinav/Krikbuzz-Live.git
cd Krikbuzz-Live
npm install
cp .env.example .env   # Optional: add GEMINI_API_KEY
npm run dev            # API (:4000) + Vite Web Client (:5173)
```

### 2. Production Build (Single Server)
```bash
npm run build
npm start              # Serves REST API, WebSocket hub, simulator & PWA on :4000
```

Open **http://localhost:4000** — the always-live `demo` match (IND vs AUS) runs automatically, generating a delivery every `2.6s` and looping forever.

### Default Accounts
- **Admin** (server-seeded only; never granted via public signup):
  - Email: `admin@krikbuzz.live`
  - Password: `Admin@12345` *(override via `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `.env`)*
- **Fans**: Sign up via the UI or `POST /api/auth/signup` (server strictly assigns `role: "fan"`).

---

## Google AI Studio Setup (Gemini)

1. Generate an API key at [Google AI Studio](https://aistudio.google.com/apikey).
2. Add it to `.env`:
   ```env
   GEMINI_API_KEY=your_key_here
   GEMINI_MODEL=gemini-2.5-flash
   ```
3. Restart the server and check `GET /api/ai/status` (or the **Director** tab when signed in as admin) to confirm `"provider": "google-ai-studio"`.

Without `GEMINI_API_KEY`, the server seamlessly uses its deterministic grounded fallback engine for commentary, Q&A, moderation, and innings summaries so every API contract and test works reliably offline.

---

## Multi-Instance Scaling with Redis Pub/Sub (G1)

```bash
# With Redis running locally on :6379
REDIS_URL=redis://localhost:6379 npm run start:cluster:1
REDIS_URL=redis://localhost:6379 SIMULATOR_ENABLED=false npm run start:cluster:2
```

Only `hub-1` runs the ball simulator; Redis `pSubscribe('krikbuzz:match:*')` fans out every ball, commentary update, chat message, leaderboard update, and innings summary across all instances.

---

## API & WebSocket Contract

| Method | Endpoint | Auth | Notes |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | `{ "status": "ok", ... }` + WS, pub/sub & AI telemetry |
| `POST` | `/api/auth/signup` | Public | `{ email, password, name }` → `{ token, user }` (`role: "fan"`) |
| `POST` | `/api/auth/login` | Public | `{ email, password }` → `{ token, user }` |
| `GET` | `/api/auth/me` | Bearer | Current authenticated user |
| `GET` | `/api/matches` | Public | Match list with live scorecard summaries |
| `GET` | `/api/matches/:id` | Public | Full scorecard + innings summaries |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Public | All balls with `seq > since`, ascending |
| `WS` | `/ws?matchId=<id>&since=<seq>` | Public | Replays missed balls in order before streaming live `type: "ball"` |
| `POST` | `/api/matches/:id/predictions` | Bearer | `{ innings, over, bucket }` (`0-5` \| `6-10` \| `11+`) |
| `GET` | `/api/matches/:id/leaderboard` | Public | Live ranked prediction leaderboard |
| `GET` | `/api/matches/:id/chat?limit=50` | Public | Recent match chat history |
| `POST` | `/api/matches/:id/chat` | Bearer | Rate limit `5 / 10s` (`429`), AI moderation (`422`) |
| `GET/POST` | `/api/matches/:id/circles` | Bearer | List or create private watch-party Social Circles |
| `POST` | `/api/matches/:id/circles/join` | Bearer | Join a private circle via 6-char `inviteCode` |
| `GET/POST` | `/api/matches/:id/circles/:circleId/messages` | Bearer | Member-only (`403`) private chat with moderation (`422`) |
| `POST` | `/api/matches/:id/ask` | Optional | Grounded Q&A → `{ answer, grounded, refused, sources }` |
| `POST` | `/api/matches/:id/simulate` | Admin | Inject delivery / batch / pause / reset (`401`/`403` otherwise) |

---

## Verification & Benchmarks

```bash
npm test                                      # Unit + M1–M6 contract tests
node scripts/loadtest.js http://localhost:4000 # 50-client WS fan-out + replay test
node scripts/full-audit.js                    # Full 100-client + contract + tab-dedupe audit
```

Latest verified results (`node scripts/full-audit.js`):
- **100 concurrent WebSocket clients**: 100/100 connected in **275ms**, 100/100 delivered (**0 missed, 0 duplicates**), `p50=30ms`, `p95=40ms`, `max=41ms`.
- **20 simultaneous reconnect replays**: exact ordered `[3, 4, 5, 6, 7]`, 0 missed, 0 duplicates.
- **Tab deduplication**: duplicate `tabId` sockets evicted; 5 tabs in the same browser count as **1 unique viewer**.
- **Contract tests (`npm test`)**: **3/3 passed**.

---

## Documentation

- [ARCHITECTURE.md](./ARCHITECTURE.md) — System design, data model, replay protocol, AI grounding guardrails, 3D stadium architecture, and 100k-fan scaling blueprint.

---

## Project Structure

```text
├── server/
│   ├── index.js                 # Entry point (HTTP, WS hub, Simulator bootstrap)
│   ├── app.js                   # Express 5 REST API routes & middleware
│   ├── config/
│   │   └── index.js             # Environment config & defaults
│   ├── db/
│   │   └── index.js             # SQLite (WAL) schema, migrations & queries
│   ├── services/
│   │   ├── auth.js              # JWT + bcrypt auth & strict RBAC
│   │   ├── cricket.js           # Scorecard computation (legal balls, extras, RR)
│   │   ├── predictions.js       # Locking, uniqueness, auto-scoring, leaderboard
│   │   ├── circles.js           # Private watch-party Social Circles
│   │   ├── ai.js                # Grounded Gemini commentary, Q&A, summary
│   │   ├── moderation.js        # Deterministic + Gemini chat moderation (422)
│   │   └── simulator.js         # Always-live looping simulator + random toss
│   └── realtime/
│       ├── pubsub.js            # Redis Pub/Sub adapter + local fallback
│       └── wsHub.js             # WebSocket hub (replay buffer, tab dedupe)
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── styles/                  # index.css (SaaS glass), landing.css
│   ├── types/                   # Shared TypeScript interfaces
│   ├── services/                # api.ts (REST client + offline cache)
│   ├── hooks/                   # useMatchStream.ts, useTheme.ts
│   ├── utils/                   # Notifications, audio cues, formatters
│   └── components/
│       ├── layout/              # Header.tsx
│       ├── landing/             # LandingPage.tsx, LandingPreloader.tsx
│       ├── match/               # Scoreboard, LiveFeed, Scorecard, Squads, FieldRadar, 3D Stadium
│       ├── social/              # PredictPanel, ChatPanel, SocialPanel
│       ├── ai/                  # AskAiPanel.tsx
│       └── auth/                # AuthModal.tsx, AdminPanel.tsx
├── public/
│   ├── images/                  # Photorealistic aerial cricket ground texture
│   ├── icons/                   # PWA app icon
│   ├── sw.js                    # Network-first PWA service worker
│   └── manifest.webmanifest
├── tests/contract.test.js
├── scripts/
│   ├── loadtest.js              # 50-client WS load & replay verification
│   └── full-audit.js            # 100-client full M1–M6 & Social Circles audit
└── ARCHITECTURE.md
```

---

## License

MIT
