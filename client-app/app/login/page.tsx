"use client"; // Required — this page uses state (useState) and browser events

import { useState } from "react";
import { useRouter } from "next/navigation";

// ======================================================
// Login Page — sends credentials to the auth server and stores the JWT.
//
// Flow:
//   1. User submits name + password.
//   2. POST to Express auth server at localhost:5001/login.
//   3. Auth server verifies password with bcrypt, returns a signed JWT.
//   4. We store the JWT in a browser cookie named "token".
//   5. Next.js middleware reads that cookie on every subsequent navigation
//      to decide whether the user is allowed to see protected pages.
// ======================================================
export default function LoginPage() {
  const [name, setName]       = useState("");
  const [password, setPassword] = useState("");
  const [error, setError]     = useState("");
  const router = useRouter();

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    try {
      // Send credentials to the separate Express auth server (port 5001)
      const res = await fetch("http://localhost:5001/login", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ name, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Login failed");
        return;
      }

      // Save the JWT in a cookie so the Next.js middleware can read it.
      // path=/ means the cookie is sent with every request (not just /login).
      // max-age=3600 matches the token's 1-hour expiry on the auth server.
      document.cookie = `token=${data.token}; path=/; max-age=3600`;

      // Navigate to the protected dashboard after successful login
      router.push("/dashboard");
    } catch {
      setError("Cannot reach auth server");
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-blue-50">
      <form
        onSubmit={handleLogin}
        className="bg-white p-8 rounded-xl shadow-md w-80 flex flex-col gap-4"
      >
        <h1 className="text-2xl font-bold text-center text-blue-700">
          Afeka Travel 2026
        </h1>
        <h2 className="text-center text-gray-500">כניסה</h2>

        {/* Name field */}
        <input
          type="text"
          placeholder="שם (Eden / Your Name)"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="border rounded p-2 text-right text-gray-900 placeholder:text-gray-500 bg-white"
          required
        />

        {/* Password field */}
        <input
          type="password"
          placeholder="סיסמה"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="border rounded p-2 text-right text-gray-900 placeholder:text-gray-500 bg-white"
          required
        />

        {/* Show error message if login failed */}
        {error && <p className="text-red-500 text-sm text-center">{error}</p>}

        <button
          type="submit"
          className="bg-blue-600 text-white py-2 rounded hover:bg-blue-700"
        >
          כניסה
        </button>

        <a href="/register" className="text-center text-sm text-blue-500 hover:underline">
          עדיין אין לך חשבון? הירשם
        </a>
      </form>
    </main>
  );
}
