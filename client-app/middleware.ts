// ===== Next.js Middleware — JWT Guard =====
// This file runs on the Edge Runtime (not full Node.js) before every
// request to a protected route. If the JWT cookie is missing or invalid,
// the user is redirected to /login before the page even loads.
//
// WHY the Edge Runtime?
//   Next.js runs middleware at the CDN/edge layer for maximum speed.
//   The Edge Runtime is a restricted environment — it cannot use Node.js-only
//   packages like `jsonwebtoken`. That is why we use `jose` instead,
//   which is built for web-standard APIs (Uint8Array, crypto.subtle).

import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose"; // Edge-compatible JWT library

// The secret must be identical to JWT_SECRET in auth-server/.env.
// TextEncoder converts the string into a Uint8Array, which jose requires.
const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET || "afeka_travel_secret_2026"
);

// ======================================================
// middleware() — called automatically before every matched route.
//
// How JWT verification works here:
//   1. Read the "token" cookie set by the login page.
//   2. Call jwtVerify(token, secret):
//      - Decodes the token's header and payload (base64).
//      - Re-computes the HMAC-SHA256 signature using JWT_SECRET.
//      - Compares it with the signature embedded in the token.
//      - Also checks the `exp` (expiry) claim.
//   3. If valid → call NextResponse.next() to let the request through.
//   4. If invalid or missing → redirect to /login.
// ======================================================
export async function middleware(req: NextRequest) {
  // Read the JWT from the browser cookie (saved there after login)
  const token = req.cookies.get("token")?.value;

  // No token at all — user is not logged in
  if (!token) {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  try {
    // Verify signature + expiry. Throws if either check fails.
    await jwtVerify(token, JWT_SECRET);

    // Token is valid — allow the request to continue to the page
    return NextResponse.next();
  } catch (err) {
    // Token is expired, tampered with, or signed with the wrong secret
    console.error("JWT verification failed:", err);
    return NextResponse.redirect(new URL("/login", req.url));
  }
}

// ======================================================
// config.matcher — defines WHICH routes this middleware guards.
// Routes NOT listed here (e.g. /login, /register, /) are public.
// ======================================================
export const config = {
  matcher: [
    "/dashboard/:path*", // Trip planner page
    "/history/:path*",   // Saved trips page
    "/plan/:path*",      // Reserved for future use
    "/trip/:path*",      // Reserved for future use
  ],
};
