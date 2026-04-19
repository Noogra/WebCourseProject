"use client"; // Required — this page uses state, events, and dynamic import

// ===================================================================
// Dashboard Page — the main trip planner (protected by middleware)
// Flow: form submit → 3 parallel API calls → image + weather + map → save
// ===================================================================

import { useState } from "react";
import dynamic from "next/dynamic";
import Navbar  from "@/components/Navbar";
import type { Waypoint } from "@/components/TripMap";
import "leaflet/dist/leaflet.css";

// Dynamic import with ssr:false — Leaflet references window/document on import,
// which don't exist during Next.js server-side rendering. This delays the import
// until the component mounts in the browser.
const TripMap = dynamic(() => import("@/components/TripMap"), {
  ssr: false,
  loading: () => (
    <div className="h-96 flex items-center justify-center bg-gray-100 rounded-xl text-gray-400">
      טוען מפה...
    </div>
  ),
});

// Type definition for one day of weather forecast
interface WeatherDay {
  date: string;
  maxTemp: number;
  minTemp: number;
  description: string;
}

// ===================================================================
// Main Component
// ===================================================================
export default function DashboardPage() {

  // ---- Form state ----
  const [destination, setDestination] = useState("");
  const [tripType, setTripType]       = useState<"Trek" | "Bicycle">("Trek");
  const [days, setDays]               = useState(2);

  // ---- Result state ----
  // searchedX values are snapshots frozen at submit time, so typing a new
  // destination doesn't change the displayed title/badge while results are shown.
  const [waypoints, setWaypoints]               = useState<Waypoint[]>([]);
  const [weather, setWeather]                   = useState<WeatherDay[]>([]);
  const [imageUrl, setImageUrl]                 = useState("");
  const [llmSource, setLlmSource]               = useState("");
  const [searchedDestination, setSearchedDestination] = useState("");
  const [searchedTripType, setSearchedTripType]       = useState<"Trek" | "Bicycle">("Trek");
  const [searchedDays, setSearchedDays]               = useState(2);

  // ---- UI / loading state ----
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState("");
  const [saving, setSaving]     = useState(false);
  const [saved, setSaved]       = useState(false);

  const minDays = tripType === "Bicycle" ? 2 : 1;

  // =================================================================
  // handleSubmit — fires 3 API calls in parallel with Promise.allSettled.
  //
  // Why allSettled instead of Promise.all?
  //   Promise.all rejects immediately if ANY request fails.
  //   Promise.allSettled always resolves with a per-promise status object,
  //   so a weather outage or image error does not prevent the trip route
  //   from being displayed. Only the route result is treated as mandatory.
  // =================================================================
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setWaypoints([]);
    setWeather([]);
    setImageUrl("");
    setSaved(false);
    setSearchedDestination(destination);
    setSearchedTripType(tripType);
    setSearchedDays(days);

    const body = JSON.stringify({ destination, tripType, days });
    const headers = { "Content-Type": "application/json" };

    // Fire all 3 requests at the same time (parallel, not sequential):
    //   generate-trip     → Gemini builds the route and returns Waypoint[]
    //   weather           → Open-Meteo returns a 3-day forecast
    //   destination-image → Wikipedia / picsum returns an image URL
    const [tripResult, weatherResult, imageResult] = await Promise.allSettled([
      fetch("/api/generate-trip",     { method: "POST", headers, body }).then(r => r.json()),
      fetch("/api/weather",           { method: "POST", headers, body: JSON.stringify({ destination }) }).then(r => r.json()),
      fetch("/api/destination-image", { method: "POST", headers, body: JSON.stringify({ destination }) }).then(r => r.json()),
    ]);

    setLoading(false);

    // Route result is mandatory — without it there is nothing to display
    if (tripResult.status === "fulfilled" && tripResult.value.route) {
      setWaypoints(tripResult.value.route);
      setLlmSource(tripResult.value.source);
    } else {
      setError("שגיאה ביצירת המסלול — נסה שוב");
      return;
    }

    // Weather is optional — show if available, skip silently if it failed
    if (weatherResult.status === "fulfilled" && weatherResult.value.forecast) {
      setWeather(weatherResult.value.forecast);
    }

    // Image is optional — show if available, skip silently if it failed
    if (imageResult.status === "fulfilled" && imageResult.value.imageUrl) {
      setImageUrl(imageResult.value.imageUrl);
    }
  }

  // =================================================================
  // handleSave — persists the approved trip to data/trips.json.
  // Weather is intentionally excluded: it changes daily, so we always
  // re-fetch it live when the user views the trip in the history page.
  // =================================================================
  async function handleSave() {
    setSaving(true);
    try {
      const res = await fetch("/api/save-trip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ destination, tripType, days, waypoints, imageUrl }),
      });
      if (res.ok) setSaved(true);
    } finally {
      setSaving(false);
    }
  }

  // =================================================================
  // Render
  // =================================================================
  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />

      <main className="p-6">
      <h2 className="text-xl font-semibold text-gray-700 text-center mb-6">
        תכנן מסלול חדש
      </h2>

      {/* ===== Planning form ===== */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-xl shadow p-6 max-w-lg mx-auto flex flex-col gap-5 mb-8"
      >
        {/* Destination field */}
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-700 text-right">יעד (מדינה / עיר)</label>
          <input
            type="text"
            placeholder="לדוגמה: Jerusalem, Israel"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            className="border rounded p-2 text-right text-gray-900 placeholder:text-gray-500 bg-white"
            required
          />
        </div>

        {/* Trip type selector */}
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-700 text-right">סוג טיול</label>
          <select
            value={tripType}
            onChange={(e) => {
              const t = e.target.value as "Trek" | "Bicycle";
              setTripType(t);
              if (t === "Bicycle" && days < 2) setDays(2);
            }}
            className="border rounded p-2 text-right text-gray-900 bg-white"
          >
            <option value="Trek">טרק — הליכה, מסלול מעגלי (5–10 ק"מ ליום)</option>
            <option value="Bicycle">אופניים — מסלול לינארי (30–70 ק"מ ליום)</option>
          </select>
        </div>

        {/* Duration slider */}
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-700 text-right">
            משך הטיול: <strong>{days} {days === 1 ? "יום" : "ימים"}</strong>
          </label>
          <input
            type="range" min={minDays} max={3} value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="w-full accent-blue-600"
          />
          <div className="flex justify-between text-xs text-gray-400">
            <span>{minDays}</span><span>3</span>
          </div>
        </div>

        <button
          type="submit" disabled={loading}
          className="bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 disabled:opacity-50 font-medium"
        >
          {loading ? "מחשב מסלול..." : "צור מסלול"}
        </button>
      </form>

      {/* ===== Error message ===== */}
      {error && <p className="text-center text-red-500 mb-4">{error}</p>}

      {/* ===== Results section (shown after a route is generated) ===== */}
      {waypoints.length > 0 && (
        <div className="max-w-4xl mx-auto flex flex-col gap-6">

          {/* Destination image — from Wikipedia API (originalimage / thumbnail fields).
              If Wikipedia has no image, onError swaps to a picsum.photos fallback
              using the destination name as a deterministic seed. */}
          {imageUrl && (
            <div className="rounded-xl overflow-hidden shadow-lg relative">
              <img
                src={imageUrl}
                alt={searchedDestination}
                className="w-full h-56 object-cover"
                onError={(e) => {
                  // Image failed to load — swap to picsum fallback
                  const seed = searchedDestination.toLowerCase().replace(/\s+/g, "-");
                  (e.target as HTMLImageElement).src = `https://picsum.photos/seed/${seed}/800/400`;
                }}
              />
              <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/60 to-transparent p-4">
                <h2 className="text-white text-xl font-bold">{searchedDestination}</h2>
                <p className="text-white/80 text-sm">
                  {searchedTripType === "Trek" ? "טרק" : "אופניים"} · {searchedDays} {searchedDays === 1 ? "יום" : "ימים"}
                </p>
              </div>
            </div>
          )}

          {/* 3-day weather forecast from Open-Meteo (free, no API key).
              Assumption: the trip starts tomorrow, so we display days 1–3
              of the forecast (index 0 = today is skipped in the API route). */}
          {weather.length > 0 && (
            <div>
              <h3 className="text-center text-gray-600 text-sm font-medium mb-2">
                תחזית מזג אוויר (מחר עד {searchedDays} ימים)
              </h3>
              <div className="grid grid-cols-3 gap-3">
                {weather.slice(0, searchedDays).map((day, i) => (
                  <div key={i} className="bg-white rounded-xl shadow p-4 text-center flex flex-col gap-1">
                    <p className="text-xs text-gray-400">
                      {i === 0 ? "מחר" : `יום ${i + 1}`}
                    </p>
                    <p className="text-2xl">{day.description.split(" ")[1]}</p>
                    <p className="text-xs text-gray-600">{day.description.split(" ")[0]}</p>
                    <p className="text-sm font-semibold text-gray-800">
                      {day.maxTemp}° / {day.minTemp}°
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Badge showing whether the route came from Gemini or mock data */}
          <p className="text-center text-xs text-gray-400">
            מסלול נוצר על ידי:{" "}
            <span className="font-semibold">
              {llmSource === "gemini" ? "Gemini AI" : llmSource === "mock-fallback" ? "Mock (Gemini נכשל)" : "Mock"}
            </span>
          </p>

          {/* Leaflet map — TripMap receives the Waypoint[] array and draws:
              • <Polyline>       — blue line connecting all points in order
              • <Marker>+<Popup> — pin at each waypoint showing its label
              • <FitBounds>      — auto-zooms so all markers are visible */}
          <TripMap waypoints={waypoints} tripType={searchedTripType} />

          {/* Numbered list of all waypoints with coordinates */}
          <ul className="bg-white rounded-xl shadow p-4 flex flex-col gap-2">
            {waypoints.map((wp, i) => (
              <li key={i} className="flex items-start gap-2 text-sm">
                <span className="bg-blue-100 text-blue-700 rounded-full px-2 py-0.5 font-bold shrink-0">{i + 1}</span>
                <span className="text-gray-800 text-right flex-1">{wp.label}</span>
                <span className="text-gray-400 text-xs shrink-0">{wp.lat?.toFixed(4) ?? "?"}, {wp.lng?.toFixed(4) ?? "?"}</span>
              </li>
            ))}
          </ul>

          {/* Approve & Save — persists destination, type, days, waypoints, imageUrl.
              Weather is NOT saved because it is live data (see handleSave above). */}
          <div className="flex justify-center pb-8">
            {saved ? (
              <p className="text-green-600 font-semibold">הטיול נשמר בהצלחה!</p>
            ) : (
              <button
                onClick={handleSave}
                disabled={saving}
                className="bg-green-600 text-white px-8 py-3 rounded-xl hover:bg-green-700 disabled:opacity-50 font-semibold text-lg shadow"
              >
                {saving ? "שומר..." : "אשר ושמור טיול"}
              </button>
            )}
          </div>

        </div>
      )}
      </main>
    </div>
  );
}

// Logout is handled by Navbar.tsx — no inline logout needed here
