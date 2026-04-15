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
- הקואורדינטות חייבות להיות אמיתיות ולעקוב אחרי כבישים / שבילים קיימים.
- אל תחזיר קו ישר — עקוב אחרי הטופוגרפיה.
- החזר אך ורק JSON תקין, ללא טקסט נוסף, בפורמט הבא:

[
  { "lat": number, "lng": number, "label": "שם המקום" },
  ...
]`;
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
    // gemini-1.5-flash: fast and cheap, well-suited for structured JSON output
    const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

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

    const route: Waypoint[] = JSON.parse(jsonMatch[0]);
    return NextResponse.json({ route, source: "gemini" });
  } catch (err) {
    console.error("Gemini error:", err);
    // If Gemini fails for any reason, fall back to mock data silently
    const mockRoute = tripType === "Trek" ? MOCK_TREK : MOCK_BICYCLE;
    return NextResponse.json({ route: mockRoute, source: "mock-fallback" });
  }
}
