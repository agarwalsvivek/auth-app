// The five API endpoints. app.ts mounts them under /api.
import {
  Router,
  type CookieOptions,
  type Request,
  type RequestHandler,
  type Response,
} from "express";
import { STATUS_CODES } from "http";
import { isProd, REFRESH_TOKEN_TTL_MS } from "./config.ts";
import { loginLimiter, registerLimiter } from "./rateLimits.ts";
import { requireAuth } from "./requireAuth.ts";
import {
  consumeRefreshToken,
  createRefreshToken,
  revokeRefreshToken,
  signAccessToken,
} from "./tokens.ts";
import { addUser, checkPassword, userExists } from "./users.ts";

const REFRESH_COOKIE = "refresh_token";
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

// Issues a new access token and a new refresh token (set as an httpOnly cookie).
function issueTokens(res: Response, username: string) {
  res.cookie(REFRESH_COOKIE, createRefreshToken(username), {
    ...refreshCookieOptions,
    maxAge: REFRESH_TOKEN_TTL_MS,
  });
  return { username, accessToken: signAccessToken(username) };
}

// For 405 and 415. Same payload as api-java, where Spring Boot generates it.
function sendHttpError(req: Request, res: Response, status: 405 | 415) {
  res.status(status).json({
    timestamp: new Date().toISOString(),
    status,
    error: STATUS_CODES[status],
    path: req.baseUrl + req.path, // without the query string
  });
}

// Rejects a body that express.json() skipped because of its Content-Type. An empty
// body is let through, and the routes treat its fields as missing.
const requireJson: RequestHandler = (req, res, next) => {
  const hasBody = req.get("Content-Length") !== "0";
  if (hasBody && req.is("application/json") === false) return sendHttpError(req, res, 415);
  next();
};

// Goes after a path's real route, so it only sees the methods that route doesn't
// handle. Express answers OPTIONS itself.
const allowOnly =
  (method: "GET" | "POST"): RequestHandler =>
  (req, res, next) => {
    if (req.method === "OPTIONS") return next();
    res.set("Allow", method);
    sendHttpError(req, res, 405);
  };

export const authRoutes = Router();

authRoutes.post("/register", registerLimiter, requireJson, async (req, res) => {
  const { username, password } = readCredentials(req.body);
  if (!username || !password)
    return res.status(400).json({ error: "Username and password required" });
  if (password.length < 5)
    return res.status(400).json({ error: "Password must be at least 5 characters" });
  // bcrypt ignores everything after the first 72 bytes.
  if (Buffer.byteLength(password) > 72)
    return res.status(400).json({ error: "Password is too long" });

  if (!(await addUser(username, password)))
    return res.status(409).json({ error: "Username already taken" });
  res.status(201).json(issueTokens(res, username));
});

authRoutes.post("/login", loginLimiter, requireJson, async (req, res) => {
  const { username, password } = readCredentials(req.body);
  if (!(await checkPassword(username, password)))
    return res.status(401).json({ error: "Invalid username or password" });
  res.json(issueTokens(res, username));
});

// Exchanges a valid refresh token for a new access token. The refresh token is
// single-use: it is deleted and replaced (rotation).
authRoutes.post("/refresh", (req, res) => {
  const token = readRefreshToken(req);
  const username = token && consumeRefreshToken(token);
  if (!username || !userExists(username)) {
    res.clearCookie(REFRESH_COOKIE, refreshCookieOptions);
    return res.status(401).json({ error: "Not logged in" });
  }
  res.json(issueTokens(res, username));
});

authRoutes.post("/logout", (req, res) => {
  const token = readRefreshToken(req);
  if (token) revokeRefreshToken(token);
  res.clearCookie(REFRESH_COOKIE, refreshCookieOptions);
  res.json({ ok: true });
});

authRoutes.get("/me", requireAuth, (req, res) => {
  res.json({ username: req.user });
});

authRoutes.all(["/register", "/login", "/refresh", "/logout"], allowOnly("POST"));
authRoutes.all("/me", allowOnly("GET"));
