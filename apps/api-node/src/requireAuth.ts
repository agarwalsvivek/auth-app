// Middleware for routes that need a logged-in user, or one with a certain permission.
import type { NextFunction, Request, RequestHandler, Response } from "express";
import { permissionsOf } from "./roles.ts";
import { verifyAccessToken } from "./tokens.ts";
import { getUser, type User } from "./users.ts";

declare module "express-serve-static-core" {
  interface Request {
    user?: User; // set by requireAuth
  }
}

// Loads the user from the database each time, so that deleting a user or changing
// their role takes effect at once, not when their access token expires.
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const [scheme, token] = (req.get("Authorization") || "").split(" ");
  if (scheme !== "Bearer" || !token) return res.status(401).json({ error: "Not logged in" });
  const userId = verifyAccessToken(token);
  req.user = userId ? getUser(userId) : undefined;
  if (!req.user) return res.status(401).json({ error: "Invalid or expired token" });
  next();
}

// Goes after requireAuth. Lets through users whose role has this permission.
export const requirePermission =
  (permission: string): RequestHandler =>
  (req, res, next) => {
    if (!req.user || !permissionsOf(req.user.role).includes(permission))
      return res.status(403).json({ error: "Not allowed" });
    next();
  };
