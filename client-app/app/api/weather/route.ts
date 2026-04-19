// ===== API Route: POST /api/weather =====
// Returns a 3-day weather forecast for a given destination.
// Uses Open-Meteo — completely free, no API key required.
//
// Two-step process:
//   Step 1 — Geocoding: city name → latitude/longitude
//   Step 2 — Forecast:  lat/lng → daily temperature + weather code

import { NextRequest, NextResponse } from "next/server";

// WMO (World Meteorological Organization) weather code → Hebrew description.
// Open-Meteo returns a numeric code per day; this table converts it to readable text.
// The Hebrew descriptions are kept because they are displayed in the UI.
const WMO: Record<number, string> = {
  0:  "שמש מלאה ☀️",
  1:  "בהיר בעיקר 🌤️",
  2:  "מעונן חלקית ⛅",
  3:  "מעונן 🌥️",
  45: "ערפל 🌫️",
  48: "ערפל קפוא 🌫️",
  51: "טפטוף קל 🌦️",
  53: "טפטוף בינוני 🌦️",
  61: "גשם קל 🌧️",
  63: "גשם 🌧️",
  65: "גשם כבד 🌧️",
  71: "שלג קל ❄️",
  73: "שלג ❄️",
  80: "ממטרים קלים 🌦️",
  81: "ממטרים 🌦️",
  95: "סופת רעמים ⛈️",
};

// Look up the weather description by WMO code.
// If the exact code is not in the table, round down to the nearest ten
// (e.g. code 82 → 80 "light showers") as a best-effort match.
function describeWeather(code: number): string {
  return WMO[code] ?? WMO[Math.floor(code / 10) * 10] ?? "לא ידוע";
}

// ======================================================
// POST /api/weather
// body: { destination: string }
// ======================================================
export async function POST(req: NextRequest) {
  const { destination } = await req.json();

  try {
    // --- Step 1: Geocoding — convert the city name to coordinates ---
    // Try Open-Meteo first, fall back to Nominatim if it can't find the place
    // (Open-Meteo struggles with Hebrew names and less common cities).
    let latitude: number;
    let longitude: number;

    const geoRes  = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(destination)}&count=1&language=en`
    );
    const geoData = await geoRes.json();

    if (geoData.results?.length) {
      latitude  = geoData.results[0].latitude;
      longitude = geoData.results[0].longitude;
    } else {
      // Fallback: try Nominatim (handles Hebrew and obscure place names better)
      const nomRes = await fetch(
        `https://nominatim.openstreetmap.org/search?${new URLSearchParams({
          q: destination,
          format: "json",
          limit: "1",
        })}`,
        { headers: { "User-Agent": "AfekaTravel2026/1.0" } }
      );
      const nomData = await nomRes.json();

      if (!nomData.length) {
        return NextResponse.json({ error: "יעד לא נמצא" }, { status: 404 });
      }

      latitude  = parseFloat(nomData[0].lat);
      longitude = parseFloat(nomData[0].lon);
    }

    // --- Step 2: Forecast — fetch 4 days of daily data ---
    // We request 4 days (forecast_days=4) so we can skip index 0 (today)
    // and use indices 1, 2, 3 as the three trip days starting tomorrow.
    // timezone=auto adjusts the dates to the destination's local timezone.
    const weatherRes  = await fetch(
      `https://api.open-meteo.com/v1/forecast` +
      `?latitude=${latitude}&longitude=${longitude}` +
      `&daily=temperature_2m_max,temperature_2m_min,weathercode` +
      `&forecast_days=4&timezone=auto`
    );
    const weatherData = await weatherRes.json();
    const d = weatherData.daily;

    // --- Step 3: Build the 3-day forecast array ---
    // Skip index 0 (today). The trip starts tomorrow, so take days 1, 2, 3.
    const forecast = [1, 2, 3].map((i) => ({
      date:        d.time[i],
      maxTemp:     Math.round(d.temperature_2m_max[i]),
      minTemp:     Math.round(d.temperature_2m_min[i]),
      description: describeWeather(d.weathercode[i]),
    }));

    return NextResponse.json({ forecast });
  } catch (err) {
    console.error("Weather API error, returning mock forecast:", err);

    // Mock 3-day forecast so the UI always has something to display
    const today = new Date();
    const forecast = [1, 2, 3].map((offset) => {
      const d = new Date(today);
      d.setDate(d.getDate() + offset);
      return {
        date:        d.toISOString().split("T")[0],
        maxTemp:     25 + Math.floor(Math.random() * 8),
        minTemp:     14 + Math.floor(Math.random() * 6),
        description: "מעונן חלקית ⛅ (נתון משוער)",
      };
    });

    return NextResponse.json({ forecast, source: "mock" });
  }
}
