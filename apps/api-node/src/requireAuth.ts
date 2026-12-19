// Middleware for routes that need a logged-in user. It sets req.user.
import type { NextFunction, Request, Response } from "express";
import { verifyAccessToken } from "./tokens.ts";

declare module "express-serve-static-core" {
  interface Request {
    user?: string; // username, set by requireAuth
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const [scheme, token] = (req.get("Authorization") || "").split(" ");
  if (scheme !== "Bearer" || !token) return res.status(401).json({ error: "Not logged in" });
  const username = verifyAccessToken(token);
  if (!username) return res.status(401).json({ error: "Invalid or expired token" });
  req.user = username;
  next();
}
