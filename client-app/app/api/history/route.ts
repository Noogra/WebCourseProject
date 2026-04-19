// ===== API Route: GET /api/history =====
// Reads all saved trips from data/trips.json and returns them as JSON.
//
// Why a file instead of a real database?
//   For this course project, a JSON file is sufficient and easy to explain.
//   In production we would use MongoDB, PostgreSQL, or SQLite.
//
// Why does this run server-side?
//   The `fs` (filesystem) module only exists in Node.js, not in the browser.
//   Next.js API Routes run in Node.js, so they can safely read files.

import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";
import fs   from "fs";
import path from "path";

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET || "afeka_travel_secret_2026"
);

// Absolute path to the JSON "database"
const DB_PATH = path.join(process.cwd(), "data", "trips.json");

export async function GET(req: NextRequest) {
  // Extract the logged-in user's name from the JWT cookie
  const token = req.cookies.get("token")?.value;
  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let userName = "unknown";
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    userName = (payload.name as string) || "unknown";
  } catch {
    return NextResponse.json({ error: "Invalid token" }, { status: 401 });
  }

  // If no trips have been saved yet, return an empty array
  if (!fs.existsSync(DB_PATH)) {
    return NextResponse.json([]);
  }

  // Read the raw file content (UTF-8 text) and parse it into a JS array
  const raw  = fs.readFileSync(DB_PATH, "utf-8");
  const allTrips = JSON.parse(raw);

  // Filter to only show trips belonging to the logged-in user.
  // Trips saved before this feature was added have no userName field —
  // they will not appear for any user (this is intentional).
  const userTrips = allTrips.filter(
    (t: { userName?: string }) => t.userName === userName
  );

  // Return newest trips first so the latest saved trip appears at the top
  return NextResponse.json([...userTrips].reverse());
}
