# Afeka Travel 2026

A minimal full-stack web application for AI-powered trip planning, built as a course project at Afeka College of Engineering.

**Students:** Eden & [Your Name]

---

## What the App Does

1. **Register / Login** — creates an account and receives a JWT token.
2. **Plan a Trip** — choose a destination, trip type (Trek or Bicycle), and duration. Google Gemini generates a realistic route as GPS coordinates.
3. **View on Map** — the route is drawn on an interactive Leaflet map (OpenStreetMap).
4. **Weather Forecast** — a live 3-day forecast for the destination (Open-Meteo, free).
5. **Destination Image** — a representative photo fetched from Wikipedia.
6. **Save Trip** — approve the generated trip and save it to a local JSON file.
7. **History** — browse all saved trips; click any to re-view the map and a fresh weather forecast.

---

## Two-Server Architecture

The project runs as **two completely separate servers**:

```
┌─────────────────────────────┐      ┌──────────────────────────────────┐
│   auth-server (Express)     │      │   client-app (Next.js)           │
│   Port: 5001                │      │   Port: 3000                     │
│                             │      │                                  │
│  POST /register             │      │  Pages: /, /login, /register,    │
│    - bcrypt.hash(password)  │◄─────│          /dashboard, /history    │
│    - store in memory        │      │                                  │
│                             │      │  middleware.ts: checks JWT cookie │
│  POST /login                │      │  before every protected route    │
│    - bcrypt.compare()       │─────►│                                  │
│    - jwt.sign({ name })     │      │  API Routes (server-side):       │
│                             │      │   /api/generate-trip → Gemini    │
│  GET /verify                │      │   /api/weather → Open-Meteo      │
│    - jwt.verify(token)      │      │   /api/destination-image → Wiki  │
│                             │      │   /api/save-trip → trips.json    │
└─────────────────────────────┘      │   /api/history → trips.json     │
                                     └──────────────────────────────────┘
```

**Why two servers?**
- The auth server handles only authentication. It runs on a separate port to clearly separate concerns (authentication vs. application logic).
- The Next.js app handles all UI and business logic. Its API Routes call external services (Gemini, Open-Meteo) server-side so API keys are never exposed to the browser.

---

## Installation & Running

### Prerequisites
- Node.js v18+
- npm

### 1. Clone / open the project
```bash
cd WebCourseProject
```

### 2. Install dependencies
```bash
# Auth server
cd auth-server
npm install

# Next.js app
cd ../client-app
npm install
```

### 3. Configure environment variables

**`auth-server/.env`** (already included):
```
JWT_SECRET=afeka_travel_secret_2026
PORT=5001
```

**`client-app/.env.local`** — create this file:
```
AUTH_SERVER_URL=http://localhost:5001
JWT_SECRET=afeka_travel_secret_2026
GEMINI_API_KEY=your_gemini_key_here
```
Get a free Gemini key at: https://aistudio.google.com/app/apikey

### 4. Run both servers

Open **two terminal windows**:

```bash
# Terminal 1 — Auth server (port 5001)
cd auth-server
npm run dev

# Terminal 2 — Next.js app (port 3000)
cd client-app
npm run dev
```

Open your browser at: **http://localhost:3000**

---

## Project Structure

```
WebCourseProject/
├── auth-server/
│   ├── server.js          # Express app: /register, /login, /verify
│   ├── .env               # JWT_SECRET, PORT
│   └── package.json
│
└── client-app/
    ├── middleware.ts       # JWT guard — runs on Edge before protected pages
    ├── .env.local          # API keys (not committed to git)
    ├── data/
    │   └── trips.json      # Saved trips "database"
    ├── components/
    │   ├── Navbar.tsx      # Shared navigation bar
    │   └── TripMap.tsx     # Leaflet map with polyline
    └── app/
        ├── page.tsx                    # Home / landing
        ├── login/page.tsx              # Login form
        ├── register/page.tsx           # Registration form
        ├── dashboard/page.tsx          # Trip planner (protected)
        ├── history/page.tsx            # Saved trips (protected)
        └── api/
            ├── generate-trip/route.ts  # Gemini LLM → coordinates
            ├── weather/route.ts        # Open-Meteo → 3-day forecast
            ├── destination-image/      # Wikipedia → image URL
            ├── save-trip/route.ts      # Write to trips.json
            └── history/route.ts        # Read from trips.json
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| Auth Server | Express 4, bcrypt, jsonwebtoken |
| Frontend | Next.js 15, React 19, TypeScript, Tailwind CSS |
| JWT Guard | jose (Edge-compatible) in middleware.ts |
| Map | react-leaflet + leaflet (OpenStreetMap) |
| LLM | Google Gemini (gemini-1.5-flash) |
| Weather | Open-Meteo API (free, no key needed) |
| Images | Wikipedia Summary API + picsum.photos fallback |
| Storage | JSON file (data/trips.json) via Node.js `fs` |

---

## Known Bugs

> This section was requested by Micha for the oral exam.

1. **In-memory user store** — the auth server stores users in a plain JavaScript array. Restarting the server wipes all registered users. Fix: persist users to a database (MongoDB, SQLite).

2. **No token refresh** — JWT tokens expire after 1 hour. The user is silently redirected to `/login` with no message explaining why. Fix: add a refresh-token mechanism or show an expiry warning.

3. **Race condition on save** — if two users click "Save" at the exact same millisecond, both API calls read the same `trips.json` before either writes, causing one save to overwrite the other. Fix: use a proper database with atomic writes.

4. **Gemini hallucinations** — the LLM occasionally returns coordinates that are in the ocean or in the wrong country. Fix: add coordinate validation (check that points are within a bounding box for the destination region).

5. **No delete / edit** — once a trip is saved it cannot be removed from the history. Fix: add a DELETE route and a trash-icon button on each history card.

6. **CORS in production** — the `cors()` middleware on the auth server currently accepts all origins. In production this should be locked to the specific Next.js domain.
# WebCourseProject
