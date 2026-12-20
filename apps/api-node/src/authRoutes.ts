// Signing up, logging in and sessions. app.ts mounts these under /api.
import { Router, type CookieOptions, type Request, type Response } from "express";
import { isProd, REFRESH_TOKEN_TTL_MS } from "./config.ts";
import { allowOnly, requireJson } from "./httpErrors.ts";
import { loginLimiter, registerLimiter } from "./rateLimits.ts";
import { requireAuth } from "./requireAuth.ts";
import { permissionsOf } from "./roles.ts";
import {
  consumeRefreshToken,
  createRefreshToken,
  revokeRefreshToken,
  signAccessToken,
} from "./tokens.ts";
import { addUser, checkPassword, getUser, type User } from "./users.ts";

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

// The UI decides what to show by the permissions. The role is only for display.
const describe = ({ username, role }: User) => ({
  username,
  role,
  permissions: permissionsOf(role),
});

// Issues a new access token and a new refresh token (set as an httpOnly cookie).
// The new cookie replaces the browser's old one, so the old token is revoked too.
function issueTokens(req: Request, res: Response, user: User) {
  const oldToken = readRefreshToken(req);
  if (oldToken) revokeRefreshToken(oldToken);
  res.cookie(REFRESH_COOKIE, createRefreshToken(user.id), {
    ...refreshCookieOptions,
    maxAge: REFRESH_TOKEN_TTL_MS,
  });
  return { ...describe(user), accessToken: signAccessToken(user.id) };
}

export const authRoutes = Router();

authRoutes.post("/register", registerLimiter, requireJson, async (req, res) => {
  const { username, password } = readCredentials(req.body);
  if (!username || !password)
    return res.status(400).json({ error: "Username and password required" });
  if (username.length > 20)
    return res.status(400).json({ error: "Username must be at most 20 characters" });
  if (password.length < 5)
    return res.status(400).json({ error: "Password must be at least 5 characters" });
  // bcrypt ignores everything after the first 72 bytes.
  if (Buffer.byteLength(password) > 72)
    return res.status(400).json({ error: "Password is too long" });

  const user = await addUser(username, password);
  if (!user) return res.status(409).json({ error: "Username already taken" });
  res.status(201).json(issueTokens(req, res, user));
});

authRoutes.post("/login", loginLimiter, requireJson, async (req, res) => {
  const { username, password } = readCredentials(req.body);
  const user = await checkPassword(username, password);
  if (!user) return res.status(401).json({ error: "Invalid username or password" });
  res.json(issueTokens(req, res, user));
});

// Exchanges a valid refresh token for a new access token. The refresh token is
// single-use: it is deleted and replaced (rotation).
authRoutes.post("/refresh", (req, res) => {
  const token = readRefreshToken(req);
  const userId = token && consumeRefreshToken(token);
  const user = userId ? getUser(userId) : undefined;
  if (!user) {
    res.clearCookie(REFRESH_COOKIE, refreshCookieOptions);
    return res.status(401).json({ error: "Not logged in" });
  }
  res.json(issueTokens(req, res, user));
});

authRoutes.post("/logout", (req, res) => {
  const token = readRefreshToken(req);
  if (token) revokeRefreshToken(token);
  res.clearCookie(REFRESH_COOKIE, refreshCookieOptions);
  res.json({ ok: true });
});

authRoutes.get("/me", requireAuth, (req, res) => {
  res.json(req.user && describe(req.user));
});

authRoutes.all(["/register", "/login", "/refresh", "/logout"], allowOnly("POST"));
authRoutes.all("/me", allowOnly("GET"));
