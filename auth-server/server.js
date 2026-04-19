// ===== Auth Server — Afeka Travel 2026 =====
// Runs on port 5001. Handles user registration, login, and token verification.
// Kept intentionally separate from the Next.js app so auth concerns are isolated.

require("dotenv").config(); // Load environment variables from .env (JWT_SECRET, PORT)
const express = require("express");
const bcrypt  = require("bcrypt");
const jwt     = require("jsonwebtoken");
const cors    = require("cors");
const fs      = require("fs");
const path    = require("path");

const app = express();
app.use(express.json()); // Parse JSON bodies sent by the client
app.use(cors());         // Allow cross-origin requests from Next.js on port 3000

// ----- Persistent user store -----
// Users are stored in a JSON file so they survive server restarts.
// On startup we load existing users; on registration we write back to disk.
const USERS_PATH = path.join(__dirname, "data", "users.json");

function loadUsers() {
  if (!fs.existsSync(USERS_PATH)) return [];
  return JSON.parse(fs.readFileSync(USERS_PATH, "utf-8"));
}

function saveUsers() {
  const dir = path.dirname(USERS_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(USERS_PATH, JSON.stringify(users, null, 2), "utf-8");
}

const users = loadUsers();

// ----- Constants -----
const SALT_ROUNDS = 10;               // bcrypt work factor — higher = slower but safer
const JWT_SECRET  = process.env.JWT_SECRET;
const TOKEN_EXPIRY = "1h";            // Tokens expire after one hour

// ======================================================
// Route: POST /register
// Receives a name + password, hashes the password, stores the user.
// ======================================================
app.post("/register", async (req, res) => {
  const { name, password } = req.body;

  // Validate that both fields were provided
  if (!name || !password) {
    return res.status(400).json({ error: "שם וסיסמה הם שדות חובה" });
  }

  // Reject duplicate usernames
  const exists = users.find((u) => u.name === name);
  if (exists) {
    return res.status(409).json({ error: "המשתמש כבר רשום" });
  }

  // --- Password hashing with salt ---
  // bcrypt.hash(password, SALT_ROUNDS) does two things in one call:
  //   1. Generates a random "salt" — a unique random string added to the password
  //      before hashing. This means two users with the same password get
  //      different hashes, preventing rainbow-table attacks.
  //   2. Runs the bcrypt hashing algorithm SALT_ROUNDS (10) times (cost factor).
  //      More rounds = more CPU time per attempt, making brute-force attacks slow.
  // The resulting hash embeds the salt inside it, so bcrypt.compare() can verify
  // later without storing the salt separately.
  const hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);

  // Store only the hash — the plaintext password is never saved
  users.push({ name, password: hashedPassword });
  saveUsers(); // Persist to disk so users survive server restarts

  res.status(201).json({ message: `משתמש ${name} נרשם בהצלחה` });
});

// ======================================================
// Route: POST /login
// Verifies credentials and returns a signed JWT.
// ======================================================
app.post("/login", async (req, res) => {
  const { name, password } = req.body;

  // Look up the user by name
  const user = users.find((u) => u.name === name);
  if (!user) {
    return res.status(401).json({ error: "משתמש לא קיים" });
  }

  // --- bcrypt.compare: verify the password without decrypting ---
  // bcrypt.compare() hashes the incoming plaintext password using the same
  // salt that is embedded in the stored hash, then compares the two hashes.
  // It NEVER decrypts the stored hash — bcrypt is one-way only.
  // Returns true if they match, false otherwise.
  const isValid = await bcrypt.compare(password, user.password);
  if (!isValid) {
    return res.status(401).json({ error: "סיסמה שגויה" });
  }

  // --- Build and sign the JWT ---
  // jwt.sign(payload, secret, options) creates a token with three parts:
  //   Header  — algorithm (HS256)
  //   Payload — { name: "Eden" } — the data we embed in the token.
  //             The client can read this but cannot forge it without the secret.
  //   Signature — HMAC-SHA256(header + payload, JWT_SECRET)
  //               The server uses this to verify the token was not tampered with.
  const token = jwt.sign(
    { name: user.name },        // Payload: student name embedded in the token
    JWT_SECRET,                  // Secret: must match the secret in client-app/.env.local
    { expiresIn: TOKEN_EXPIRY }  // Token becomes invalid after 1 hour
  );

  res.json({ token, name: user.name });
});

// ======================================================
// Route: GET /verify
// Helper endpoint — verifies a token and returns its payload.
// The Next.js middleware verifies tokens directly using `jose`,
// but this route can be used for manual testing or debugging.
// ======================================================
app.get("/verify", (req, res) => {
  // The token arrives in the Authorization header as: "Bearer <token>"
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ error: "אין token" });

  const token = authHeader.split(" ")[1]; // Extract the token part after "Bearer "

  try {
    // jwt.verify() checks the signature AND the expiry.
    // If either is invalid, it throws an error and we fall to catch.
    const decoded = jwt.verify(token, JWT_SECRET);
    res.json({ valid: true, name: decoded.name });
  } catch (err) {
    res.status(401).json({ valid: false, error: "Token לא תקין או פג תוקף" });
  }
});

// ===== Start the server =====
const PORT = process.env.PORT || 5001;
app.listen(PORT, () => {
  console.log(`Auth Server running on http://localhost:${PORT}`);
});
