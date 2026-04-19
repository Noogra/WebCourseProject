"use client"; // needed for state and fetch calls

// ===================================================================
// Page 2: Route History — מסלולים שנשמרו בעבר
//
// Data flow:
//   1. On mount: GET /api/history → reads data/trips.json → shows cards
//   2. On card click: expand and re-fetch LIVE weather for that destination
//
// Why re-fetch weather instead of storing it?
//   Weather changes every day. Storing it would give stale data.
//   Each time the user views a historical trip we fetch the current
//   3-day forecast starting from tomorrow, so it is always up to date.
// ===================================================================

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Navbar  from "@/components/Navbar";
import type { Waypoint } from "@/components/TripMap";
import "leaflet/dist/leaflet.css";

// Leaflet must be loaded client-side only (it references window/document)
const TripMap = dynamic(() => import("@/components/TripMap"), {
  ssr: false,
  loading: () => (
    <div className="h-80 flex items-center justify-center bg-gray-100 rounded-xl text-gray-400">
      טוען מפה...
    </div>
  ),
});

// ---- Types ----
interface SavedTrip {
  id:          number;
  savedAt:     string;
  destination: string;
  tripType:    "Trek" | "Bicycle";
  days:        number;
  waypoints:   Waypoint[];
  imageUrl:    string;
}

interface WeatherDay {
  date:        string;
  maxTemp:     number;
  minTemp:     number;
  description: string;
}

// ===================================================================
// Main Component
// ===================================================================
export default function HistoryPage() {
  // List of all saved trips loaded from the server
  const [trips, setTrips]               = useState<SavedTrip[]>([]);
  const [loadingList, setLoadingList]   = useState(true);

  // The trip currently expanded / selected by the user
  const [selected, setSelected]         = useState<SavedTrip | null>(null);

  // Live weather fetched when a trip is selected
  const [weather, setWeather]           = useState<WeatherDay[]>([]);
  const [weatherLoading, setWeatherLoading] = useState(false);

  // ================================================================
  // Load all trips once when the page first mounts.
  // GET /api/history reads data/trips.json and returns the array
  // in reverse order (newest first).
  // ================================================================
  useEffect(() => {
    fetch("/api/history")
      .then((r) => r.json())
      .then((data: SavedTrip[]) => {
        setTrips(data);
        setLoadingList(false);
      })
      .catch(() => setLoadingList(false));
  }, []); // empty array = run once on mount

  // ================================================================
  // handleSelect — called when the user clicks a trip card.
  // 1. Sets the selected trip (shows the detail panel)
  // 2. Re-fetches LIVE weather for that destination
  //
  // We do NOT use stored weather because it was captured at save time
  // and would be stale. A live fetch always reflects today's forecast.
  // ================================================================
  async function handleSelect(trip: SavedTrip) {
    // If clicking the already-open card, collapse it
    if (selected?.id === trip.id) {
      setSelected(null);
      setWeather([]);
      return;
    }

    setSelected(trip);
    setWeather([]);
    setWeatherLoading(true);

    try {
      const res = await fetch("/api/weather", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ destination: trip.destination }),
      });
      const data = await res.json();
      if (data.forecast) setWeather(data.forecast);
    } catch {
      // If weather fetch fails, we just show no weather — trip details still visible
    } finally {
      setWeatherLoading(false);
    }
  }

  // ---- Helper: format the ISO savedAt date nicely ----
  function formatDate(iso: string) {
    return new Date(iso).toLocaleDateString("he-IL", {
      day: "2-digit", month: "2-digit", year: "numeric",
    });
  }

  // ================================================================
  // Render
  // ================================================================
  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />

      <main className="max-w-4xl mx-auto px-6 pb-12">
        <h2 className="text-2xl font-bold text-gray-800 mb-6 text-right">
          מסלולים שנשמרו
        </h2>

        {/* ===== Loading state ===== */}
        {loadingList && (
          <p className="text-center text-gray-400 py-12">טוען היסטוריה...</p>
        )}

        {/* ===== Empty state ===== */}
        {!loadingList && trips.length === 0 && (
          <div className="text-center py-16 text-gray-400">
            <p className="text-4xl mb-3">🗺️</p>
            <p>עדיין לא שמרת מסלולים.</p>
            <a href="/dashboard" className="text-blue-500 hover:underline text-sm mt-2 block">
              לך לתכנן מסלול ←
            </a>
          </div>
        )}

        {/* ===== Trip cards ===== */}
        <div className="flex flex-col gap-4">
          {trips.map((trip) => {
            const isOpen = selected?.id === trip.id;

            return (
              <div key={trip.id} className="bg-white rounded-xl shadow overflow-hidden">

                {/* ---- Summary card (always visible) ---- */}
                <button
                  onClick={() => handleSelect(trip)}
                  className="w-full text-right flex items-center gap-4 p-4 hover:bg-gray-50 transition-colors"
                >
                  {/* Thumbnail */}
                  <img
                    src={trip.imageUrl}
                    alt={trip.destination}
                    className="w-20 h-16 object-cover rounded-lg shrink-0"
                    onError={(e) => {
                      const seed = trip.destination.toLowerCase().replace(/\s+/g, "-");
                      (e.target as HTMLImageElement).src =
                        `https://picsum.photos/seed/${seed}/160/120`;
                    }}
                  />

                  {/* Details */}
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-gray-800 truncate">
                      {trip.destination}
                    </p>
                    <p className="text-sm text-gray-500">
                      {trip.tripType === "Trek" ? "טרק" : "אופניים"} ·{" "}
                      {trip.days} {trip.days === 1 ? "יום" : "ימים"}
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      נשמר: {formatDate(trip.savedAt)}
                    </p>
                  </div>

                  {/* Expand arrow */}
                  <span className="text-gray-400 text-lg shrink-0">
                    {isOpen ? "▲" : "▼"}
                  </span>
                </button>

                {/* ---- Expanded detail panel ---- */}
                {isOpen && (
                  <div className="border-t px-4 pb-6 pt-4 flex flex-col gap-4">

                    {/* Destination image */}
                    <img
                      src={trip.imageUrl}
                      alt={trip.destination}
                      className="w-full h-48 object-cover rounded-xl"
                      onError={(e) => {
                        const seed = trip.destination.toLowerCase().replace(/\s+/g, "-");
                        (e.target as HTMLImageElement).src =
                          `https://picsum.photos/seed/${seed}/800/400`;
                      }}
                    />

                    {/* Live weather (re-fetched now, not from storage) */}
                    {weatherLoading && (
                      <p className="text-center text-gray-400 text-sm">
                        טוען תחזית מזג אוויר...
                      </p>
                    )}

                    {weather.length > 0 && (
                      <div>
                        <p className="text-xs text-gray-400 text-center mb-2">
                          תחזית חיה — מחר ו-{trip.days} ימים קדימה
                        </p>
                        <div className="grid grid-cols-3 gap-3">
                          {weather.slice(0, trip.days).map((day, i) => (
                            <div
                              key={i}
                              className="bg-blue-50 rounded-xl p-3 text-center flex flex-col gap-1"
                            >
                              <p className="text-xs text-gray-400">
                                {i === 0 ? "מחר" : `יום ${i + 1}`}
                              </p>
                              <p className="text-2xl">
                                {day.description.split(" ")[1] ?? "🌡️"}
                              </p>
                              <p className="text-xs text-gray-600">
                                {day.description.split(" ")[0]}
                              </p>
                              <p className="text-sm font-semibold text-gray-800">
                                {day.maxTemp}° / {day.minTemp}°
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Leaflet map with the saved coordinates
                        The waypoints were stored in trips.json at save time.
                        We pass them directly to TripMap which draws the polyline. */}
                    <TripMap waypoints={trip.waypoints} tripType={trip.tripType} />

                    {/* Waypoint list */}
                    <ul className="flex flex-col gap-1">
                      {trip.waypoints.map((wp, i) => (
                        <li key={i} className="flex items-start gap-2 text-sm">
                          <span className="bg-blue-100 text-blue-700 rounded-full px-2 py-0.5 font-bold shrink-0">
                            {i + 1}
                          </span>
                          <span className="text-gray-700 text-right flex-1">{wp.label}</span>
                          <span className="text-gray-400 text-xs shrink-0">
                            {wp.lat.toFixed(4)}, {wp.lng.toFixed(4)}
                          </span>
                        </li>
                      ))}
                    </ul>

                  </div>
                )}
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
