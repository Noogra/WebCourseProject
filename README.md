# Afeka Travel 2026

A minimal full-stack web application for AI-powered trip planning, built as a course project at Afeka College of Engineering.

---

## What the App Does

1. **Register / Login** — create an account and receive a JWT token stored in a browser cookie. After registration you are logged in automatically and redirected to the dashboard.
2. **Plan a Trip** — choose a destination, trip type (Trek or Bicycle), and duration. Google Gemini generates a realistic route as GPS coordinates.
3. **View on Map** — the route is drawn on an interactive Leaflet map (OpenStreetMap tiles).
4. **Weather Forecast** — a live 3-day forecast for the destination (Open-Meteo, free, no API key).
5. **Destination Image** — a representative photo fetched from the Wikipedia Summary API with a `picsum.photos` fallback.
6. **Save Trip** — approve the generated trip and save it to a local JSON file, tagged with the current user.
7. **History (per user)** — each logged-in user sees **only their own saved trips**. Click any trip to re-view the map and a fresh weather forecast.

---

## Two-Server Architecture

The project runs as **two completely separate servers**:

```
┌─────────────────────────────┐      ┌──────────────────────────────────┐
│   auth-server (Express)     │      │   client-app (Next.js 15)        │
│   Port: 5001                │      │   Port: 3000                     │
│                             │      │                                  │
│  POST /register             │      │  Pages: /, /login, /register,    │
│    - bcrypt.hash(password)  │◄─────│          /dashboard, /history    │
│    - persist users.json     │      │                                  │
│                             │      │  middleware.ts: verifies JWT     │
│  POST /login                │      │  cookie before every protected   │
│    - bcrypt.compare()       │─────►│  route (Edge runtime, `jose`)    │
│    - jwt.sign({ name })     │      │                                  │
│                             │      │  API Routes (server-side):       │
│  GET /verify                │      │   /api/generate-trip → Gemini    │
│    - jwt.verify(token)      │      │   /api/weather → Open-Meteo      │
│                             │      │   /api/save-trip → trips.json    │
└─────────────────────────────┘      │   /api/history → trips.json     │
                                     └──────────────────────────────────┘
```

**Why two servers?**
- The auth server handles only authentication — clear separation of concerns.
- The Next.js app owns all UI and business logic. External API calls (Gemini, Open-Meteo, Wikipedia) happen server-side so API keys are never exposed to the browser.

---

## Installation & Running

### Prerequisites
- Node.js v18 or higher
- npm

### 1. Install dependencies (all packages)
From the repository root:
```bash
npm run install:all
```
This installs dependencies for both `auth-server/` and `client-app/`.

### 2. Configure environment variables

**`auth-server/.env`**
```
JWT_SECRET=afeka_travel_secret_2026
PORT=5001
```

**`client-app/.env.local`**
```
JWT_SECRET=afeka_travel_secret_2026
GEMINI_API_KEY=your_gemini_key_here
```
`JWT_SECRET` must be **identical** in both files — the auth server signs tokens with it and the Next.js Edge middleware verifies them with it.

Get a free Gemini API key at https://aistudio.google.com/app/apikey

### 3. Start both servers together
From the repository root:
```bash
npm run dev
```
This uses `concurrently` to run `auth-server` (port 5001) and `client-app` (port 3000) in parallel with colored prefixes.

Or run them in two separate terminals:
```bash
# Terminal 1 — Auth server
cd auth-server && npm run dev

# Terminal 2 — Next.js app
cd client-app && npm run dev
```

Open the app at **http://localhost:3000**

---

## Project Structure

```
WebCourseProject/
├── package.json               # Root workspace: `dev`, `install:all` scripts
├── auth-server/
│   ├── server.js              # Express app: /register, /login, /verify
│   ├── data/users.json        # Persisted user store (bcrypt hashes)
│   ├── .env                   # JWT_SECRET, PORT
│   └── package.json
│
└── client-app/
    ├── middleware.ts          # JWT guard — Edge runtime, runs before protected pages
    ├── .env.local             # JWT_SECRET, GEMINI_API_KEY (not committed)
    ├── data/
    │   └── trips.json         # Saved trips "database" (tagged per user)
    ├── components/
    │   ├── Navbar.tsx         # Shared navigation bar
    │   └── TripMap.tsx        # Leaflet map with polyline (loaded with ssr:false)
    └── app/
        ├── page.tsx                    # Landing
        ├── login/page.tsx              # Login form
        ├── register/page.tsx           # Register → auto-login → /dashboard
        ├── dashboard/page.tsx          # Trip planner (protected)
        ├── history/page.tsx            # Saved trips for the logged-in user (protected)
        └── api/
            ├── generate-trip/route.ts  # Gemini LLM → coordinates
            ├── weather/route.ts        # Open-Meteo → 3-day forecast
            ├── save-trip/route.ts      # Auth check → append to trips.json
            └── history/route.ts        # Auth check → filter trips by userName
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| Auth Server | Express 4, bcrypt, jsonwebtoken, dotenv, cors |
| Frontend | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 4 |
| JWT Guard | `jose` (Edge-runtime compatible) in `middleware.ts` |
| Map | react-leaflet 5 + Leaflet (OpenStreetMap tiles) |
| LLM | Google Gemini 1.5 Flash (`@google/generative-ai`) |
| Weather | Open-Meteo API (free, no key) |
| Images | Wikipedia Summary API + picsum.photos fallback |
| Storage | Flat JSON files (`data/users.json`, `data/trips.json`) via Node `fs` |

---

## Security Notes

- Passwords are never stored in plaintext — only bcrypt hashes (salt rounds = 10).
- JWTs are signed with HS256 using `JWT_SECRET` and expire after **1 hour**.
- The token is stored in a cookie and re-verified on every protected request by Edge middleware before any page or API route runs.
- All external API calls (Gemini, Open-Meteo, Wikipedia) are made from Next.js server routes — API keys stay on the server.
- `save-trip` and `history` API routes verify the JWT and tag / filter by `userName`, so users cannot see or overwrite each other's trips.

---

## Graceful Degradation

- **Gemini fails** → mock routes (Jerusalem Trek or Tel Aviv Bicycle) are returned so the UI always works.
- **Wikipedia image fails** → a deterministic picsum.photos image is used as fallback.
- **Open-Meteo fails** → the trip still displays, just without the weather section.

---

## Known Limitations

1. **Flat-file storage** — users and trips live in JSON files. Fine for a course project; a real database (SQLite / Mongo / Postgres) would handle concurrent writes and queries better.
2. **No token refresh** — after 1 hour the user is silently redirected to `/login`. A refresh-token flow or an expiry warning would be friendlier.
3. **Race condition on save** — two simultaneous saves may both read `trips.json` before either writes, causing one to be overwritten. A proper database would prevent this.
4. **Gemini hallucinations** — the LLM occasionally returns coordinates outside the requested region. A bounding-box validator would help.
5. **No delete / edit** — saved trips cannot yet be removed or modified from the UI.
6. **Open CORS on the auth server** — `cors()` currently accepts all origins. In production it should be locked to the Next.js origin.
