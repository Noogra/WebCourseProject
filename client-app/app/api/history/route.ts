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

import { NextResponse } from "next/server";
import fs   from "fs";
import path from "path";

// Absolute path to the JSON "database"
const DB_PATH = path.join(process.cwd(), "data", "trips.json");

export async function GET() {
  // If no trips have been saved yet, return an empty array
  if (!fs.existsSync(DB_PATH)) {
    return NextResponse.json([]);
  }

  // Read the raw file content (UTF-8 text) and parse it into a JS array
  const raw  = fs.readFileSync(DB_PATH, "utf-8");
  const trips = JSON.parse(raw);

  // Return newest trips first so the latest saved trip appears at the top
  return NextResponse.json([...trips].reverse());
}
