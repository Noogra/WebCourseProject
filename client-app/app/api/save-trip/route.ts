// ===== API Route: POST /api/save-trip =====
// Persists an approved trip to data/trips.json (our simple JSON "database").
//
// Why a JSON file instead of a real database?
//   For a course project, a JSON file is the simplest possible persistence
//   layer — no setup, no connection strings, easy to inspect manually.
//   In a production system we would use MongoDB, PostgreSQL, or SQLite.
//
// Why does this run server-side?
//   The `fs` module (filesystem access) is only available in Node.js.
//   Next.js API Routes run in Node.js, so they can safely read and write files.
//   The browser never touches the file directly.
//
// Note: Weather data is intentionally NOT saved here.
//   Weather changes daily; storing a snapshot would give stale data.
//   The history page re-fetches weather live whenever a saved trip is viewed.

import { NextRequest, NextResponse } from "next/server";
import fs   from "fs";
import path from "path";

// Absolute path to the JSON database file.
// process.cwd() resolves to the project root (client-app/) at runtime.
const DB_PATH = path.join(process.cwd(), "data", "trips.json");

// ======================================================
// POST /api/save-trip
// body: { destination, tripType, days, waypoints, imageUrl }
// ======================================================
export async function POST(req: NextRequest) {
  const trip = await req.json();

  // Read existing trips from disk, or start with an empty array if the file
  // doesn't exist yet (first save after a fresh install)
  let trips: object[] = [];
  if (fs.existsSync(DB_PATH)) {
    const raw = fs.readFileSync(DB_PATH, "utf-8");
    trips = JSON.parse(raw);
  }

  // Build the new trip record.
  // Fields saved:  destination, type, days, GPS waypoints, image URL.
  // Fields omitted: weather (fetched live on demand — see history page).
  const newTrip = {
    id:          Date.now(),               // Millisecond timestamp as a unique ID
    savedAt:     new Date().toISOString(), // ISO date string for display
    destination: trip.destination,
    tripType:    trip.tripType,
    days:        trip.days,
    waypoints:   trip.waypoints,           // Array of { lat, lng, label } from the LLM
    imageUrl:    trip.imageUrl,            // URL fetched from Wikipedia or picsum
  };

  // Append and write back to disk (pretty-printed for easy manual inspection)
  trips.push(newTrip);
  fs.writeFileSync(DB_PATH, JSON.stringify(trips, null, 2), "utf-8");

  return NextResponse.json({ success: true, id: newTrip.id });
}
