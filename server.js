const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const path = require("path");
const fs = require("fs");
const https = require("https");

const app = express();
const PORT = process.env.PORT || 3000;
const isProd = process.env.NODE_ENV === "production";

if (isProd && !process.env.SESSION_SECRET) {
  console.error("SESSION_SECRET must be set in production");
  process.exit(1);
}

// In-memory user store: { username -> { passwordHash } }. Resets on restart.
const users = new Map();

// Behind a TLS-terminating proxy in production, so req.secure reflects X-Forwarded-Proto.
if (isProd) app.set("trust proxy", 1);

app.use(express.json());
app.use(
  session({
    secret: process.env.SESSION_SECRET || "dev-only-change-me",
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, secure: isProd, sameSite: "lax", maxAge: 1000 * 60 * 60 }, // 1 hour
  }),
);
app.use(express.static(path.join(__dirname, "public")));

function requireAuth(req, res, next) {
  if (req.session.user) return next();
  res.status(401).json({ error: "Not logged in" });
}

app.post("/api/register", async (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password)
    return res.status(400).json({ error: "Username and password required" });
  if (password.length < 8)
    return res.status(400).json({ error: "Password must be at least 8 characters" });
  if (users.has(username)) return res.status(409).json({ error: "Username already taken" });

  users.set(username, { passwordHash: await bcrypt.hash(password, 10) });
  req.session.regenerate((err) => {
    if (err) return res.status(500).json({ error: "Session error" });
    req.session.user = username;
    res.status(201).json({ username });
  });
});

app.post("/api/login", async (req, res) => {
  const { username, password } = req.body || {};
  const user = users.get(username);
  // Same error for unknown user / wrong password to avoid leaking which usernames exist.
  if (!user || !(await bcrypt.compare(password || "", user.passwordHash))) {
    return res.status(401).json({ error: "Invalid username or password" });
  }
  req.session.regenerate((err) => {
    if (err) return res.status(500).json({ error: "Session error" });
    req.session.user = username;
    res.json({ username });
  });
});

app.post("/api/logout", (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("connect.sid");
    res.json({ ok: true });
  });
});

app.get("/api/me", requireAuth, (req, res) => {
  res.json({ username: req.session.user });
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
