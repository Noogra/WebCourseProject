// ===== API Route: POST /api/destination-image =====
// Returns a representative image URL for the requested destination.
// No API key required — uses free public APIs with a fallback chain.
//
// Strategy:
//   1. Try the Wikipedia Summary API — usually returns a high-quality photo.
//   2. If Wikipedia has no image, fall back to picsum.photos with a
//      deterministic seed so the same destination always gets the same image.

import { NextRequest, NextResponse } from "next/server";

// ======================================================
// POST /api/destination-image
// body: { destination: string }
// ======================================================
export async function POST(req: NextRequest) {
  const { destination } = await req.json();

  // --- Attempt 1: Wikipedia Summary API ---
  // Endpoint: https://en.wikipedia.org/api/rest_v1/page/summary/{title}
  // Returns JSON with two optional image fields:
  //   originalimage.source — full-resolution version (preferred)
  //   thumbnail.source     — resized version (fallback within Wikipedia)
  try {
    const wikiRes  = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(destination)}`,
      { headers: { "User-Agent": "AfekaTravel2026/1.0" } } // Wikipedia requires a User-Agent
    );
    const wikiData = await wikiRes.json();

    const imageUrl =
      wikiData.originalimage?.source || // Full-res image
      wikiData.thumbnail?.source;       // Smaller thumbnail as second choice

    if (imageUrl) {
      return NextResponse.json({ imageUrl, source: "wikipedia" });
    }
    // Wikipedia found the page but it has no image — fall through to picsum
  } catch (err) {
    console.warn("Wikipedia image fetch failed:", err);
  }

  // --- Fallback: picsum.photos with a seed ---
  // picsum.photos returns beautiful landscape photos.
  // Using the destination name as a seed makes the result deterministic —
  // the same city always gets the same photo across page reloads.
  const seed     = encodeURIComponent(destination.toLowerCase().replace(/\s+/g, "-"));
  const imageUrl = `https://picsum.photos/seed/${seed}/800/400`;

  return NextResponse.json({ imageUrl, source: "picsum" });
}
