// Access tokens (JWTs) and the refresh token store. Nothing here depends on
// Express: authRoutes.ts handles the cookie.
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { ACCESS_TOKEN_TTL, JWT_SECRET, REFRESH_TOKEN_TTL_MS } from "./config.ts";

// In memory, so it resets on restart. Keyed by sha256(token).
const refreshTokens = new Map<string, { username: string; expiresAt: number }>();

const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

export function signAccessToken(username: string): string {
  return jwt.sign({ sub: username }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: ACCESS_TOKEN_TTL,
  });
}

// Returns the token's username, or undefined if the token is invalid or expired.
export function verifyAccessToken(token: string): string | undefined {
  try {
    const payload = jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });
    return typeof payload === "string" ? undefined : payload.sub;
  } catch {
    return undefined;
  }
}

export function createRefreshToken(username: string): string {
  const token = crypto.randomBytes(32).toString("hex");
  refreshTokens.set(hashToken(token), {
    username,
    expiresAt: Date.now() + REFRESH_TOKEN_TTL_MS,
  });
  return token;
}

// Returns the token's username, or undefined if it is unknown or expired. Each
// token works only once: it is deleted here, whether or not it was still valid.
export function consumeRefreshToken(token: string): string | undefined {
  const key = hashToken(token);
  const entry = refreshTokens.get(key);
  refreshTokens.delete(key);
  return entry && entry.expiresAt >= Date.now() ? entry.username : undefined;
}

export function revokeRefreshToken(token: string): void {
  refreshTokens.delete(hashToken(token));
}
