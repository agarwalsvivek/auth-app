import express, {
  type CookieOptions,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { rateLimit } from "express-rate-limit";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import path from "path";
import fs from "fs";
import https from "https";

declare module "express-serve-static-core" {
  interface Request {
    user?: string; // username, set by requireAuth
  }
}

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
const BCRYPT_ROUNDS = 10;
// Login compares against this when the username is unknown, so that it takes as
// long as it does for a known one.
const DUMMY_HASH = bcrypt.hashSync(crypto.randomBytes(32).toString("hex"), BCRYPT_ROUNDS);

// In-memory stores. Both reset on restart.
const users = new Map<string, { passwordHash: string }>(); // keyed by username
const refreshTokens = new Map<string, { username: string; expiresAt: number }>(); // keyed by sha256(token)

// Behind a TLS-terminating proxy in production, so req.secure reflects X-Forwarded-Proto.
if (isProd) app.set("trust proxy", 1);

app.use(express.json());
app.use(cookieParser());
// The React front end's production build. There are two versions of the same
// UI, one per router; CLIENT picks which one's dist/ to serve. In development,
// run a Vite dev server instead (npm run dev), which proxies /api here.
const clients = ["react-router", "tanstack-router"];
const client = process.env.CLIENT || "react-router";
if (!clients.includes(client)) {
  console.error(`CLIENT must be one of: ${clients.join(", ")}`);
  process.exit(1);
}
// The front ends are sibling projects in apps/; certs/ is at the repo root.
const appsDir = path.join(import.meta.dirname, "..");
const rootDir = path.join(appsDir, "..");
const clientDist = path.join(appsDir, client, "dist");
app.use(express.static(clientDist));

const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

const refreshCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: isProd,
  sameSite: "strict",
  path: "/api", // only sent to API routes
};

// Express types req.body as `any`, so the compiler can't check it. Anything that
// isn't a string becomes "", which the routes treat as missing.
function readCredentials(body: unknown): { username: string; password: string } {
  const { username, password } = (body ?? {}) as Record<string, unknown>;
  return {
    username: typeof username === "string" ? username : "",
    password: typeof password === "string" ? password : "",
  };
}

// cookie-parser turns "j:{...}" cookie values into objects, so check the type.
function readRefreshToken(req: Request): string | undefined {
  const token: unknown = req.cookies[REFRESH_COOKIE];
  return typeof token === "string" ? token : undefined;
}

function signAccessToken(username: string) {
  return jwt.sign({ sub: username }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: ACCESS_TOKEN_TTL,
  });
}

// Issues a new access token and a new refresh token (set as an httpOnly cookie).
function issueTokens(res: Response, username: string) {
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

function requireAuth(req: Request, res: Response, next: NextFunction) {
  const [scheme, token] = (req.get("Authorization") || "").split(" ");
  if (scheme !== "Bearer" || !token) return res.status(401).json({ error: "Not logged in" });
  try {
    const payload = jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });
    if (typeof payload === "string" || !payload.sub) throw new Error("Token has no subject");
    req.user = payload.sub;
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
}

// Limits are per client IP and kept in memory, so they reset on restart. They run
// before the route, so a blocked request does no bcrypt work.
const loginLimiter = rateLimit({
  windowMs: 1000 * 60 * 15, // 15 minutes
  limit: 10,
  skipSuccessfulRequests: true, // only failed logins count
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many failed logins. Try again later." },
});
const registerLimiter = rateLimit({
  windowMs: 1000 * 60 * 60, // 1 hour
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many sign-up attempts. Try again later." },
});

app.post("/api/register", registerLimiter, async (req, res) => {
  const { username, password } = readCredentials(req.body);
  console.log(`user: ${username}, pass: ${password}`);
  if (!username || !password)
    return res.status(400).json({ error: "Username and password required" });
  if (password.length < 5)
    return res.status(400).json({ error: "Password must be at least 5 characters" });

  // Check the username only after hashing. With no await between the check and the
  // set, two simultaneous sign-ups can't both see the username as free.
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  if (users.has(username)) return res.status(409).json({ error: "Username already taken" });
  users.set(username, { passwordHash });
  res.status(201).json(issueTokens(res, username));
});

app.post("/api/login", loginLimiter, async (req, res) => {
  const { username, password } = readCredentials(req.body);
  const user = users.get(username);
  // Same error and same bcrypt work for unknown user / wrong password, to avoid
  // leaking which usernames exist.
  const passwordOk = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !passwordOk) {
    return res.status(401).json({ error: "Invalid username or password" });
  }
  res.json(issueTokens(res, username));
});

// Exchanges a valid refresh token for a new access token. The refresh token is
// single-use: it is deleted and replaced (rotation).
app.post("/api/refresh", (req, res) => {
  const token = readRefreshToken(req);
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
  const token = readRefreshToken(req);
  if (token) refreshTokens.delete(hashToken(token));
  res.clearCookie(REFRESH_COOKIE, refreshCookieOptions);
  res.json({ ok: true });
});

app.get("/api/me", requireAuth, (req, res) => {
  res.json({ username: req.user });
});

// Unknown API routes get a JSON 404, not the SPA's HTML.
app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));

// SPA fallback: any other GET serves index.html so client-side routes like
// /login work on reload or direct visit.
const clientIndex = path.join(clientDist, "index.html");
app.get("/{*splat}", (_req, res) => {
  if (!fs.existsSync(clientIndex)) {
    return res
      .status(503)
      .type("text")
      .send(
        `Client not built. Run \`npm run build\` (builds apps/${client}/dist), or use \`npm run dev\` for development.`,
      );
  }
  res.sendFile(clientIndex);
});

// Local HTTPS: use mkcert-generated certs if present (see README). In production,
// TLS is expected to be terminated by the host/reverse proxy instead.
const keyFile = process.env.HTTPS_KEY || path.join(rootDir, "certs", "localhost-key.pem");
const certFile = process.env.HTTPS_CERT || path.join(rootDir, "certs", "localhost.pem");

if (fs.existsSync(keyFile) && fs.existsSync(certFile)) {
  https
    .createServer({ key: fs.readFileSync(keyFile), cert: fs.readFileSync(certFile) }, app)
    .listen(PORT, () => console.log(`Listening on https://localhost:${PORT}`));
} else {
  app.listen(PORT, () => console.log(`Listening on http://localhost:${PORT}`));
}
