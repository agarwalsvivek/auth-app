const express = require("express");
const cookieParser = require("cookie-parser");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const path = require("path");
const fs = require("fs");
const https = require("https");

const app = express();
const PORT = process.env.PORT || 3000;
const isProd = process.env.NODE_ENV === "production";

if (isProd && !process.env.JWT_SECRET) {
  console.error("JWT_SECRET must be set in production");
  process.exit(1);
}
const JWT_SECRET = process.env.JWT_SECRET || "dev-only-change-me";
const ACCESS_TOKEN_TTL = "15m";
const REFRESH_TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const REFRESH_COOKIE = "refresh_token";

// In-memory stores. Both reset on restart.
const users = new Map(); // username -> { passwordHash }
const refreshTokens = new Map(); // sha256(token) -> { username, expiresAt }

// Behind a TLS-terminating proxy in production, so req.secure reflects X-Forwarded-Proto.
if (isProd) app.set("trust proxy", 1);

app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public")));

const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

const refreshCookieOptions = {
  httpOnly: true,
  secure: isProd,
  sameSite: "strict",
  path: "/api", // only sent to API routes
};

function signAccessToken(username) {
  return jwt.sign({ sub: username }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: ACCESS_TOKEN_TTL,
  });
}

// Issues a new access token and a new refresh token (set as an httpOnly cookie).
function issueTokens(res, username) {
  const refreshToken = crypto.randomBytes(32).toString("hex");
  refreshTokens.set(hashToken(refreshToken), {
    username,
    expiresAt: Date.now() + REFRESH_TOKEN_TTL_MS,
  });
  res.cookie(REFRESH_COOKIE, refreshToken, {
    ...refreshCookieOptions,
    maxAge: REFRESH_TOKEN_TTL_MS,
  });
  return { username, accessToken: signAccessToken(username) };
}

function requireAuth(req, res, next) {
  const [scheme, token] = (req.get("Authorization") || "").split(" ");
  if (scheme !== "Bearer" || !token) return res.status(401).json({ error: "Not logged in" });
  try {
    const payload = jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });
    req.user = payload.sub;
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
}

app.post("/api/register", async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password)
    return res.status(400).json({ error: "Username and password required" });
  if (password.length < 8)
    return res.status(400).json({ error: "Password must be at least 8 characters" });
  if (users.has(username)) return res.status(409).json({ error: "Username already taken" });

  users.set(username, { passwordHash: await bcrypt.hash(password, 10) });
  res.status(201).json(issueTokens(res, username));
});

app.post("/api/login", async (req, res) => {
  const { username, password } = req.body || {};
  const user = users.get(username);
  // Same error for unknown user / wrong password to avoid leaking which usernames exist.
  if (!user || !(await bcrypt.compare(password || "", user.passwordHash))) {
    return res.status(401).json({ error: "Invalid username or password" });
  }
  res.json(issueTokens(res, username));
});

// Exchanges a valid refresh token for a new access token. The refresh token is
// single-use: it is deleted and replaced (rotation).
app.post("/api/refresh", (req, res) => {
  const token = req.cookies[REFRESH_COOKIE];
  const key = token && hashToken(token);
  const entry = key && refreshTokens.get(key);
  if (key) refreshTokens.delete(key);
  if (!entry || entry.expiresAt < Date.now() || !users.has(entry.username)) {
    res.clearCookie(REFRESH_COOKIE, refreshCookieOptions);
    return res.status(401).json({ error: "Not logged in" });
  }
  res.json(issueTokens(res, entry.username));
});

app.post("/api/logout", (req, res) => {
  const token = req.cookies[REFRESH_COOKIE];
  if (token) refreshTokens.delete(hashToken(token));
  res.clearCookie(REFRESH_COOKIE, refreshCookieOptions);
  res.json({ ok: true });
});

app.get("/api/me", requireAuth, (req, res) => {
  res.json({ username: req.user });
});

// Local HTTPS: use mkcert-generated certs if present (see README). In production,
// TLS is expected to be terminated by the host/reverse proxy instead.
const keyFile = process.env.HTTPS_KEY || path.join(__dirname, "certs", "localhost-key.pem");
const certFile = process.env.HTTPS_CERT || path.join(__dirname, "certs", "localhost.pem");

if (fs.existsSync(keyFile) && fs.existsSync(certFile)) {
  https
    .createServer({ key: fs.readFileSync(keyFile), cert: fs.readFileSync(certFile) }, app)
    .listen(PORT, () => console.log(`Listening on https://localhost:${PORT}`));
} else {
  app.listen(PORT, () => console.log(`Listening on http://localhost:${PORT}`));
}
