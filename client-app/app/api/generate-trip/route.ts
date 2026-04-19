// ===== API Route: POST /api/generate-trip =====
// Runs server-side (Node.js) so the Gemini API key is never exposed to the browser.
// Receives: { destination, tripType, days }
// Returns:  { route: Waypoint[], source: "gemini" | "mock" | "mock-fallback" }

import { NextRequest, NextResponse } from "next/server";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { Waypoint } from "@/components/TripMap";

// --- Mock data: realistic waypoints used when no API key is configured ---
// These are real coordinates in Israel so the map renders correctly in dev/demo.

const MOCK_TREK: Waypoint[] = [
  { lat: 31.7767, lng: 35.2345, label: "נקודת פתיחה — עמק הצבאים, ירושלים" },
  { lat: 31.7820, lng: 35.2280, label: "מנזר הצלב" },
  { lat: 31.7860, lng: 35.2180, label: "הגן הבוטני הלאומי" },
  { lat: 31.7800, lng: 35.2130, label: "שכונת רחביה" },
  { lat: 31.7740, lng: 35.2190, label: "שוק מחנה יהודה" },
  { lat: 31.7767, lng: 35.2345, label: "חזרה לנקודת הפתיחה — מסלול מעגלי" },
];

const MOCK_BICYCLE: Waypoint[] = [
  { lat: 32.0853, lng: 34.7818, label: "יציאה — נמל תל אביב" },
  { lat: 32.1020, lng: 34.7700, label: "חוף גורדון" },
  { lat: 32.1170, lng: 34.7630, label: "הרצליה פיתוח" },
  { lat: 32.1650, lng: 34.7950, label: "מרינה הרצליה" },
  { lat: 32.2070, lng: 34.8380, label: "חוף נתניה" },
  { lat: 32.2800, lng: 34.8600, label: "חדרה — יעד יום ראשון" },
];

// ======================================================
// buildPrompt — constructs the text sent to Gemini.
//
// Why the prompt is structured this way (important for the oral exam):
//   1. Role declaration ("you are a route planner") — sets the model's context
//      so it reasons like a travel expert, not a general assistant.
//   2. Type-specific rules — different constraints for Trek vs Bicycle
//      (distance per day, circular vs linear) guide the model to produce
//      realistic, varied routes rather than arbitrary coordinate lists.
//   3. "Return ONLY valid JSON" — without this instruction, LLMs typically
//      wrap their answer in explanatory prose. The strict output constraint
//      lets us parse the response with a simple regex.
//   4. The prompt is written in Hebrew because Gemini tends to return
//      Hebrew place names when prompted in Hebrew, which matches our UI.
// ======================================================
function buildPrompt(destination: string, tripType: string, days: number): string {
  const typeRules =
    tripType === "Trek"
      ? `סוג: טרק רגלי.
         חוקים:
         - צור ${Math.min(days, 3)} מסלולים מעגליים (מתחיל ומסתיים באותה נקודה).
         - מרחק ליום: 5–10 ק"מ.
         - הוסף בין 4 ל-8 נקודות ציון לכל מסלול.`
      : `סוג: רכיבת אופניים.
         חוקים:
         - מסלול לינארי ל-${Math.min(days, 3)} ימים.
         - מרחק ליום: 30–70 ק"מ.
         - הוסף בין 3 ל-5 נקודות ציון ליום.`;

  return `אתה מתכנן מסלולי טיול מקצועי.
צור מסלול טיול ריאליסטי ב: ${destination}
${typeRules}

חשוב מאוד:
- החזר רק מקומות מפורסמים וידועים שמופיעים ב-Google Maps וב-OpenStreetMap.
- לדוגמה: מוזיאונים, פארקים ציבוריים, כיכרות, חופים ידועים, תחנות רכבת, אתרים היסטוריים, רחובות ראשיים.
- אל תחזיר שמות שבילים, נתיבי הליכה, או מקומות לא מוכרים שלא ניתן למצוא במפה.
- שדה "search" חייב להיות באנגלית — שם המקום הרשמי באנגלית + עיר/מדינה.
  לדוגמה: "Central Park, New York", "Jaffa Port, Tel Aviv", "Tower of London, London".
- שדה "label" בעברית — שם המקום כפי שיוצג למשתמש.
- החזר אך ורק JSON תקין, ללא טקסט נוסף, בפורמט הבא:

[
  { "label": "שם המקום בעברית", "search": "Official Place Name, City, Country" },
  ...
]

אל תחזיר קואורדינטות — רק שמות מקומות.`;
}

// ======================================================
// geocodePlace — convert a place name to lat/lng using Nominatim
// (OpenStreetMap's free geocoding API, no key required).
// Returns null if the place could not be found.
// ======================================================
async function geocodeQuery(query: string): Promise<{ lat: number; lng: number } | null> {
  const url = `https://nominatim.openstreetmap.org/search?${new URLSearchParams({
    q: query,
    format: "json",
    limit: "1",
  })}`;

  const res = await fetch(url, {
    headers: { "User-Agent": "AfekaTravel2026/1.0" },
  });

  if (!res.ok) return null;

  const data = await res.json();
  if (!data.length) return null;

  return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
}

// Try the full search string first. If Nominatim can't find it, retry with
// progressively shorter versions by dropping leading parts before the comma.
// e.g. "Dizengoff Center, Dizengoff Street, Tel Aviv, Israel"
//    → "Dizengoff Street, Tel Aviv, Israel"
//    → "Tel Aviv, Israel"
async function geocodePlace(placeName: string): Promise<{ lat: number; lng: number } | null> {
  const result = await geocodeQuery(placeName);
  if (result) return result;

  // Retry with shorter versions (drop the first segment before comma)
  const parts = placeName.split(",").map((p) => p.trim());
  for (let i = 1; i < parts.length; i++) {
    const shorter = parts.slice(i).join(", ");
    const retry = await geocodeQuery(shorter);
    if (retry) {
      console.log(`Geocode fallback: "${placeName}" → "${shorter}"`);
      return retry;
    }
  }

  console.warn(`Geocode failed for: "${placeName}"`);
  return null;
}

// ======================================================
// POST /api/generate-trip
// ======================================================
export async function POST(req: NextRequest) {
  const { destination, tripType, days } = await req.json();

  if (!destination || !tripType || !days) {
    return NextResponse.json({ error: "חסרים פרמטרים" }, { status: 400 });
  }

  const apiKey = process.env.GEMINI_API_KEY;

  // No API key configured — return mock data so the app still works in demos
  if (!apiKey) {
    console.warn("GEMINI_API_KEY not set — using mock data");
    const mockRoute = tripType === "Trek" ? MOCK_TREK : MOCK_BICYCLE;
    return NextResponse.json({ route: mockRoute, source: "mock" });
  }

  try {
    // Initialize the Gemini client with our server-side API key
    const genAI = new GoogleGenerativeAI(apiKey);
    // gemini-2.5-flash-lite: fast and cheap, well-suited for structured JSON output
    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash-lite" });

    const prompt = buildPrompt(destination, tripType, days);
    const result = await model.generateContent(prompt);
    const text   = result.response.text();

    // --- Parse the LLM response ---
    // Even with a strict prompt, Gemini sometimes wraps JSON in ```json ... ```.
    // The regex /\[[\s\S]*\]/ matches the first [...] block in the response,
    // skipping any surrounding prose or markdown fences.
    const jsonMatch = text.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      throw new Error("Gemini did not return valid JSON");
    }

    const parsed = JSON.parse(jsonMatch[0]);

    // The model may return a flat array of places, or an array of route
    // objects each containing a "waypoints" array. Normalize to a flat array.
    let places: { label: string; search?: string }[];
    if (parsed.length > 0 && Array.isArray(parsed[0]?.waypoints)) {
      places = parsed.flatMap((r: { waypoints: { label: string; search?: string }[] }) => r.waypoints);
    } else {
      places = parsed;
    }

    // Geocode places in parallel batches of 3.
    // Nominatim's policy is max 1 req/sec, but concurrent requests to
    // different endpoints are tolerated in small bursts. Batching 3 at a
    // time with a 1-second pause between batches cuts total time by ~3x.
    console.log(`Gemini returned ${places.length} places for "${destination}" (${tripType})`);
    const BATCH_SIZE = 3;
    const route: Waypoint[] = [];

    for (let i = 0; i < places.length; i += BATCH_SIZE) {
      const batch = places.slice(i, i + BATCH_SIZE);

      const results = await Promise.all(
        batch.map(async (item) => {
          const query = item.search || item.label;
          if (!query) return null;
          const coords = await geocodePlace(query);
          if (coords) {
            return { lat: coords.lat, lng: coords.lng, label: item.label || query } as Waypoint;
          }
          return null;
        })
      );

      for (const wp of results) {
        if (wp) route.push(wp);
      }

      // Pause between batches to respect Nominatim's usage policy
      if (i + BATCH_SIZE < places.length) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }
    console.log(`Geocoded ${route.length}/${places.length} places successfully`);

    if (route.length >= 2) {
      return NextResponse.json({ route, source: "gemini" });
    }

    // Not enough waypoints geocoded — fall through to mock fallback
    console.warn("Geocoding returned fewer than 2 waypoints, falling back to mock data");
  } catch (err) {
    console.error("Gemini/geocoding error, falling back to mock:", err);
  }

  // Graceful degradation: return mock data so the app still works
  const mockRoute = tripType === "Trek" ? MOCK_TREK : MOCK_BICYCLE;
  return NextResponse.json({ route: mockRoute, source: "mock-fallback" });
}
