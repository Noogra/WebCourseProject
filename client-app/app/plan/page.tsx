"use client"; // דף לקוח — מנהל state וקריאות fetch

// ===== דף תכנון מסלול — /plan =====
// טופס → קריאה ל-/api/generate-trip → הצגת מפה

import { useState } from "react";
import dynamic from "next/dynamic";
import type { Waypoint } from "@/components/TripMap";

// ---- ייבוא דינמי של המפה (ssr: false) ----
// Leaflet משתמש ב-window, שאינו קיים בשלב ה-SSR של Next.js
// dynamic עם ssr:false מבטיח שהרכיב ייטען רק בדפדפן
const TripMap = dynamic(() => import("@/components/TripMap"), {
  ssr: false,
  loading: () => <p className="text-center text-gray-400">טוען מפה...</p>,
});

// ---- ייבוא CSS של Leaflet ----
// חובה — בלעדיו המפה תיראה שבורה
import "leaflet/dist/leaflet.css";

// ======================================================
// הרכיב הראשי של דף תכנון הטיול
// ======================================================
export default function PlanPage() {
  // ---- state של הטופס ----
  const [destination, setDestination] = useState("");
  const [tripType, setTripType] = useState<"Trek" | "Bicycle">("Trek");
  const [days, setDays] = useState(2);

  // ---- state של התוצאה ----
  const [waypoints, setWaypoints] = useState<Waypoint[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [source, setSource] = useState(""); // "gemini" | "mock" | "mock-fallback"

  // ======================================================
  // שליחת הטופס — קריאה ל-API Route שקורא ל-Gemini
  // ======================================================
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setWaypoints([]);

    try {
      // קריאה ל-Next.js API Route (שרת) — שם מוגן ה-API key
      const res = await fetch("/api/generate-trip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ destination, tripType, days }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "שגיאה בשרת");

      setWaypoints(data.route);
      setSource(data.source); // מציג אם זה Gemini או Mock
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "שגיאה לא ידועה");
    } finally {
      setLoading(false);
    }
  }

  // ---- הגבלות ימים לפי סוג טיול ----
  // אופניים: 2–3 ימים | טרק: 1–3 ימים
  const maxDays = tripType === "Bicycle" ? 3 : 3;
  const minDays = tripType === "Bicycle" ? 2 : 1;

  return (
    <main className="min-h-screen bg-gray-50 p-6">
      <h1 className="text-3xl font-bold text-center text-blue-700 mb-6">
        מסלול טיולים אפקה 2026
      </h1>

      {/* ===== טופס תכנון ===== */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-xl shadow p-6 max-w-lg mx-auto flex flex-col gap-4 mb-8"
      >
        {/* שדה יעד */}
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-700 text-right">
            יעד (מדינה / עיר)
          </label>
          <input
            type="text"
            placeholder="לדוגמה: ירושלים, ישראל"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            className="border rounded p-2 text-right"
            required
          />
        </div>

        {/* סוג טיול */}
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-700 text-right">
            סוג טיול
          </label>
          <select
            value={tripType}
            onChange={(e) => {
              setTripType(e.target.value as "Trek" | "Bicycle");
              // אם עוברים לאופניים — מינימום 2 ימים
              if (e.target.value === "Bicycle" && days < 2) setDays(2);
            }}
            className="border rounded p-2 text-right"
          >
            {/* טרק: מסלולים מעגליים, 5-10 ק"מ/יום */}
            <option value="Trek">טרק (הליכה, מסלול מעגלי)</option>
            {/* אופניים: מסלול לינארי, 30-70 ק"מ/יום */}
            <option value="Bicycle">אופניים (מסלול לינארי)</option>
          </select>
        </div>

        {/* מספר ימים */}
        <div className="flex flex-col gap-1">
          <label className="text-sm font-medium text-gray-700 text-right">
            משך הטיול: <strong>{days} ימים</strong>
          </label>
          <input
            type="range"
            min={minDays}
            max={maxDays}
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="w-full"
          />
          <div className="flex justify-between text-xs text-gray-400">
            <span>{minDays}</span>
            <span>{maxDays}</span>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="bg-blue-600 text-white py-2 rounded hover:bg-blue-700 disabled:opacity-50"
        >
          {loading ? "מחשב מסלול..." : "צור מסלול"}
        </button>
      </form>

      {/* ===== שגיאה ===== */}
      {error && (
        <p className="text-center text-red-500 mb-4">{error}</p>
      )}

      {/* ===== תוצאות ===== */}
      {waypoints.length > 0 && (
        <div className="max-w-4xl mx-auto">
          {/* תג מקור — Gemini אמיתי או Mock */}
          <p className="text-center text-xs text-gray-400 mb-2">
            מקור:{" "}
            {source === "gemini"
              ? "Gemini AI"
              : source === "mock-fallback"
              ? "Mock (Gemini נכשל)"
              : "Mock (אין API key)"}
          </p>

          {/* מפת Leaflet */}
          <TripMap waypoints={waypoints} />

          {/* רשימת נקודות הציון */}
          <ul className="mt-4 bg-white rounded-xl shadow p-4 flex flex-col gap-2">
            {waypoints.map((wp, i) => (
              <li key={i} className="flex gap-2 items-start text-sm text-right">
                <span className="bg-blue-100 text-blue-700 rounded-full px-2 py-0.5 font-bold shrink-0">
                  {i + 1}
                </span>
                <span>{wp.label}</span>
                <span className="text-gray-400 text-xs mr-auto">
                  {wp.lat.toFixed(4)}, {wp.lng.toFixed(4)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </main>
  );
}
