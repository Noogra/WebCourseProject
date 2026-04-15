"use client"; // needed for usePathname and onClick (logout)

// ===== Navbar — shared navigation bar for all protected pages =====
// Imported directly by each protected page (dashboard, history).
// Not in layout.tsx so it only appears after login.

import Link      from "next/link";
import { usePathname } from "next/navigation";

export default function Navbar() {
  const pathname = usePathname();

  // Highlight the active link with a blue color
  function linkClass(href: string) {
    return pathname === href
      ? "text-blue-600 font-semibold text-sm"
      : "text-gray-500 hover:text-blue-600 text-sm";
  }

  function handleLogout() {
    // Delete the JWT cookie — middleware will block access on next request
    document.cookie = "token=; max-age=0; path=/";
    window.location.href = "/login";
  }

  return (
    <nav className="bg-white border-b shadow-sm mb-6">
      <div className="max-w-4xl mx-auto px-6 py-3 flex items-center justify-between">

        {/* Brand */}
        <span className="font-bold text-blue-700 text-lg">
          ✈ Afeka Travel 2026
        </span>

        {/* Navigation links */}
        <div className="flex items-center gap-6">
          <Link href="/dashboard" className={linkClass("/dashboard")}>
            תכנון מסלול
          </Link>
          <Link href="/history" className={linkClass("/history")}>
            היסטוריה
          </Link>
          <button
            onClick={handleLogout}
            className="text-sm text-red-400 hover:text-red-600"
          >
            התנתק
          </button>
        </div>

      </div>
    </nav>
  );
}
