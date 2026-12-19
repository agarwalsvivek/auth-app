// Access tokens (JWTs) and the refresh token store. Nothing here depends on
// Express: authRoutes.ts handles the cookie. Both refer to the user by id, so if
// someone signs up with a deleted user's name, the old tokens don't work for them.
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { ACCESS_TOKEN_TTL, JWT_SECRET, REFRESH_TOKEN_TTL_MS } from "./config.ts";

// In memory, so it resets on restart. Keyed by sha256(token).
const refreshTokens = new Map<string, { userId: number; expiresAt: number }>();

const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

export function signAccessToken(userId: number): string {
  return jwt.sign({ sub: String(userId) }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: ACCESS_TOKEN_TTL,
  });
}

// Returns the token's user id, or undefined if the token is invalid or expired.
export function verifyAccessToken(token: string): number | undefined {
  try {
    const payload = jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });
    return typeof payload === "string" ? undefined : Number(payload.sub);
  } catch {
    return undefined;
  }
}

export function createRefreshToken(userId: number): string {
  const token = crypto.randomBytes(32).toString("hex");
  refreshTokens.set(hashToken(token), {
    userId,
    expiresAt: Date.now() + REFRESH_TOKEN_TTL_MS,
  });
  return token;
}

// Returns the token's user id, or undefined if it is unknown or expired. Each
// token works only once: it is deleted here, whether or not it was still valid.
export function consumeRefreshToken(token: string): number | undefined {
  const key = hashToken(token);
  const entry = refreshTokens.get(key);
  refreshTokens.delete(key);
  return entry && entry.expiresAt >= Date.now() ? entry.userId : undefined;
}

export function revokeRefreshToken(token: string): void {
  refreshTokens.delete(hashToken(token));
}
