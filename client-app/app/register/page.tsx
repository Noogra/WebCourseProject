"use client"; // Required — this page uses state and browser events

import { useState } from "react";
import { useRouter } from "next/navigation";

// ======================================================
// Register Page — creates a new user account on the auth server.
//
// Flow:
//   1. User submits a name + password.
//   2. POST to Express auth server at localhost:5001/register.
//   3. Auth server hashes the password with bcrypt and stores the user in memory.
//   4. On success, redirect to /login after 1 second.
// ======================================================
export default function RegisterPage() {
  const [name, setName]       = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const router = useRouter();

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();

    // Send registration data to the Express auth server
    const res = await fetch("http://localhost:5001/register", {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify({ name, password }),
    });

    const data = await res.json();

    if (!res.ok) {
      setMessage(data.error || "Registration failed");
      return;
    }

    // Registration succeeded — automatically log in with the same credentials.
    // Small delay: saving users.json may trigger nodemon to restart the auth
    // server, so we wait briefly for it to come back up before calling /login.
    setMessage("נרשמת בהצלחה! מתחבר...");

    try {
      await new Promise((r) => setTimeout(r, 500));

      const loginRes = await fetch("http://localhost:5001/login", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ name, password }),
      });

      const loginData = await loginRes.json();

      if (loginRes.ok) {
        document.cookie = `token=${loginData.token}; path=/; max-age=3600`;
        router.push("/dashboard");
      } else {
        setMessage(loginData.error || "Login failed after registration");
      }
    } catch {
      // Auth server may still be restarting — fall back to manual login
      setMessage("נרשמת בהצלחה! עובר לדף כניסה...");
      setTimeout(() => router.push("/login"), 1000);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-green-50">
      <form
        onSubmit={handleRegister}
        className="bg-white p-8 rounded-xl shadow-md w-80 flex flex-col gap-4"
      >
        <h1 className="text-2xl font-bold text-center text-green-700">הרשמה</h1>

        <input
          type="text"
          placeholder="שם (Eden / Your Name)"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="border rounded p-2 text-right text-gray-900 placeholder:text-gray-500 bg-white"
          required
        />
        <input
          type="password"
          placeholder="סיסמה"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="border rounded p-2 text-right text-gray-900 placeholder:text-gray-500 bg-white"
          required
        />

        {/* Show server response (success message or error) */}
        {message && <p className="text-center text-sm text-gray-600">{message}</p>}

        <button
          type="submit"
          className="bg-green-600 text-white py-2 rounded hover:bg-green-700"
        >
          הירשם
        </button>

        <a href="/login" className="text-center text-sm text-green-500 hover:underline">
          כבר יש לך חשבון? כניסה
        </a>
      </form>
    </main>
  );
}
