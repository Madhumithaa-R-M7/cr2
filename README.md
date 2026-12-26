# Krikbuzz Live — Real-Time Cricket Match Centre with AI

**Tagline:** *Every Ball. Every Fan. Every Moment.*  
**India AI Open Round 2 — Full Stack Developer Challenge**

Krikbuzz Live is a production-ready, full-stack real-time cricket match centre featuring an always-running `demo` match simulator, a native `ws` WebSocket server with zero-gap reconnection replay, over predictions with live scoring and leaderboards, rate-limited & AI-moderated fan chat, asynchronous Gemini AI commentary, a grounded Ask the Match assistant, an admin control dashboard, and PWA offline scorecard support.

---

## Architecture

```
krikbuzz-live/
├── client/                  # React 19 + Vite + Tailwind CSS v4 + React Router + Native WebSocket
│   ├── public/              # PWA manifest.json, sw.js (offline scorecard), icon.svg
│   ├── vercel.json          # SPA rewrite rules for Vercel
│   └── src/
│       ├── components/      # ScoreHeader, Overview, Commentary, Scorecard, Predictions, Leaderboard, Chat, AskAI
│       ├── context/         # AuthContext (JWT), ToastContext
│       ├── hooks/           # useMatchSocket (auto-reconnect + replay + dedup)
│       ├── layouts/         # Responsive desktop top nav + mobile bottom nav
│       ├── pages/           # Home, MatchCentre, Login, Signup, Admin, NotFound
│       ├── services/        # api.js (REST client + offline scorecard cache)
│       └── utils/           # formatting + browser wicket notifications
├── server/                  # Node.js + Express + Mongoose + native `ws` + @google/genai
│   ├── src/
│   │   ├── config/          # env.js, db.js
│   │   ├── controllers/     # auth, match, prediction, chat, ai, admin
│   │   ├── middleware/      # JWT auth, RBAC, sliding-window rate limiter, error handler
│   │   ├── models/          # User, Match, Ball, Prediction, Chat, PointsLog
│   │   ├── routes/          # health, auth, match, admin
│   │   ├── services/        # scoreboardEngine, predictionService, aiService, matchDataService
│   │   ├── simulator/       # teamsData, ballSimulator (singleton loop, atomic seq, edition looping)
│   │   ├── utils/           # sanitize (NoSQL/XSS guard), seed
│   │   └── websocket/       # wsServer (/ws?matchId=<id>&since=<seq>), optional redisAdapter
│   └── tests/               # api.test.js, websocket.test.js, loadTest.js (50 clients)
└── render.yaml              # Render blueprint for backend deployment
```

---

## Key Features & Competition Mapping

| Requirement | Implementation |
|---|---|
| **M1: Auth & Roles** | `POST /api/auth/signup` (always creates `fan`), `POST /api/auth/login`, JWT Bearer tokens, `bcryptjs` hashing, server-side `requireRole('admin')`. Admin seeded from env vars. |
| **M2: Ball Storage & Scoreboard** | Unique compound index `(matchId, seq)`. Sequence numbers **never** reused across resets (`edition` increments instead). Legal-only over & run-rate calculation in `scoreboardEngine.js`. |
| **M3: Native WebSocket & Replay** | Real `ws` endpoint at `/ws?matchId=demo&since=0`. Atomic buffer → DB replay → live drain → deduplicate ordering guarantees zero missed or duplicated events on reconnect. Heartbeat ping/pong & slow-client backpressure guard. |
| **M4: Predictions & Leaderboard** | Unique compound index prevents duplicates. Backend locks predictions as soon as an over starts (`409`). Exact bucket = `10 pts`, adjacent = `3 pts`, otherwise `0 pts`. Auto-scored on over completion with live WebSocket leaderboard broadcast. |
| **M5: Fan Chat, Rate Limit & Moderation** | `POST /api/matches/:id/chat` enforces max **5 messages per user per 10 seconds** (`429`). AI + deterministic moderation rejects abusive content with **HTTP 422**. Clean messages broadcast via WS `{ type: "chat", message: {} }`. |
| **M6: Gemini AI Commentary & Ask Match** | Official `@google/genai` SDK. Commentary runs asynchronously so live ball delivery is never blocked, with deterministic fallback. Ask the Match feeds **verified MongoDB stats** to Gemini with strict anti-hallucination instructions. |
| **M7: Responsive UI & Accessibility** | Mobile-first dark sports dashboard (`#080D18` / `#00D09C` / `#38BDF8`), desktop top nav + mobile bottom nav, loading skeletons, empty states, error banners, toasts, keyboard focus rings, ARIA roles. |
| **Bonus Features** | PWA installable manifest + service worker offline scorecard cache, browser wicket push notifications, AI innings summary with 3 verified highlights, Voice Ask (Speech-to-Text + Read Aloud). |

---

## Required API Contract

| Method | Endpoint | Auth | Notes |
|---|---|---|---|
| `GET` | `/api/health` | Public | `{ "status": "ok" }` |
| `POST` | `/api/auth/signup` | Public | `{ name, email, password }` → `{ token, user }` (role always `fan`) |
| `POST` | `/api/auth/login` | Public | `{ email, password }` → `{ token, user }` |
| `GET` | `/api/auth/me` | Bearer | Returns current authenticated user |
| `GET` | `/api/matches` | Public | Lists available matches including `demo` |
| `GET` | `/api/matches/:id` | Public | Full scoreboard calculated from stored deliveries |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Public | `{ balls: [...] }` strictly `seq > since`, ascending |
| `POST` | `/api/matches/:id/predictions` | Bearer | `{ innings, over, bucket }` where bucket ∈ `0-5`, `6-10`, `11+` |
| `GET` | `/api/matches/:id/predictions/me` | Bearer | Current user's predictions for current edition |
| `GET` | `/api/matches/:id/leaderboard` | Optional | Ranked leaderboard + `currentUserRank` |
| `GET` | `/api/matches/:id/chat` | Public | Recent fan chat messages |
| `POST` | `/api/matches/:id/chat` | Bearer | `{ text }` — rate-limited (`429`), moderated (`422`), WS broadcast |
| `POST` | `/api/matches/:id/ask` | Bearer | `{ question }` → `{ answer, source }` grounded in DB |
| `GET` | `/api/matches/:id/summary?innings=1` | Public | Bonus AI innings summary with 3 highlights |
| `POST` | `/api/matches/:id/simulate` | Admin | `{ action: "start" | "stop" | "reset" | "ball", intervalMs? }` |
| `GET` | `/api/admin/overview` | Admin | Users, connected WS fans, simulator & AI status, recent balls |
| `WS` | `/ws?matchId=<id>&since=<seq>` | Public | Native WebSocket stream with ordered replay & live broadcast |

---

## Local Setup

### 1. Quick Preview (No Atlas Setup Required)
You can run the full stack immediately with an ephemeral local MongoDB instance:

```bash
# Terminal 1 — Backend (seeds demo match + dev admin)
cd server
npm install
npm run dev:local
# Dev admin credentials printed in console:
# email: admin@krikbuzz.live | password: AdminPassword123!

# Terminal 2 — Frontend
cd client
npm install
npm run dev
```

Open **http://localhost:5173** in your browser.

### 2. Full Setup with MongoDB Atlas & Google Gemini
1. Copy `server/.env.example` → `server/.env` and fill in:
   - `MONGODB_URI`: your MongoDB Atlas connection string
   - `JWT_SECRET`: a strong random string (32+ chars)
   - `GEMINI_API_KEY`: from [Google AI Studio](https://aistudio.google.com/)
   - `ADMIN_EMAIL` / `ADMIN_PASSWORD`: initial admin account credentials
   - `CLIENT_URL`: `http://localhost:5173` (or your Vercel URL in prod)
2. Copy `client/.env.example` → `client/.env`:
   - `VITE_API_URL=http://localhost:5000`
   - `VITE_WS_URL=ws://localhost:5000`
3. Start the backend (`npm start` or `npm run dev` in `server/`) and frontend (`npm run dev` in `client/`).

---

## Testing & 50-Client Load Benchmark

```bash
cd server

# Run 25 automated API, RBAC, scoreboard, prediction, chat, AI & WebSocket tests
npm test

# Run 50-client simultaneous WebSocket latency benchmark
npm run test:load

# Test against a deployed server:
WS_URL=wss://your-backend.onrender.com npm run test:load
```

**Latest local benchmark (`npm run test:load`):**
- Connected clients: `50 / 50`
- Complete deliveries: `50 / 50` (`250 / 250` messages, `0` duplicates)
- Latency: `min 10ms` / `avg 12ms` / `p95 14ms` / `p99 15ms` / `max 15ms`
- Target (`< 1000ms`): **PASS**

---

## Horizontal Scaling (Optional Redis Pub/Sub)

The server runs cleanly in single-instance mode without Redis. To scale across 2+ WebSocket backend instances:
1. Install `ioredis` in `server/` (`npm install ioredis`).
2. Set `REDIS_URL=redis://...` in every backend instance's environment.
3. `src/websocket/redisAdapter.js` automatically subscribes to `krikbuzz:match-events` and fans out ball, commentary, chat, and leaderboard events across all instances.

*(Note: when running multiple instances, run the simulator on a single leader instance by setting `AUTO_START_SIMULATOR=false` on replica instances.)*

---

## Deployment Guide

### Database — MongoDB Atlas
1. Create a free M0 cluster on MongoDB Atlas.
2. Create a database user with read/write access.
3. Allow Render outbound IPs (or `0.0.0.0/0` for competition evaluation) in Network Access.
4. Copy the connection string into `MONGODB_URI`.

### Backend — Render
1. Push this repo to GitHub.
2. In Render, create a **Blueprint** (auto-detects `render.yaml`) or a **Web Service** with:
   - Root Directory: `server`
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Health Check Path: `/api/health`
3. Set environment variables: `MONGODB_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, `CLIENT_URL` (your Vercel URL), `ADMIN_EMAIL`, `ADMIN_PASSWORD`.
4. Verify `https://<your-render-app>.onrender.com/api/health` returns `{"status":"ok"}`.

### Frontend — Vercel
1. Import the repo in Vercel.
2. Set Root Directory to `client`.
3. Set Environment Variables:
   - `VITE_API_URL=https://<your-render-app>.onrender.com`
   - `VITE_WS_URL=wss://<your-render-app>.onrender.com`
4. Deploy! `client/vercel.json` handles React Router SPA rewrites automatically.

---

## License
Built for the India AI Open Round 2 – Full Stack Developer Challenge.
