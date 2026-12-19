// Managing users and their roles. app.ts mounts these under /api.
import { Router } from "express";
import { allowOnly, requireJson } from "./httpErrors.ts";
import { requireAuth, requirePermission } from "./requireAuth.ts";
import { isRole, ROLES } from "./roles.ts";
import { deleteUser, getUser, listUsers, setRole } from "./users.ts";

const LAST_ADMIN = "There must be at least one admin";
const mayChangeRole = requirePermission("users:change-role");

export const userRoutes = Router();

// The roles that a user can be given.
userRoutes.get("/roles", requireAuth, mayChangeRole, (_req, res) => {
  res.json(ROLES);
});

userRoutes.get("/users", requireAuth, requirePermission("users:list"), (_req, res) => {
  res.json(listUsers());
});

userRoutes.patch("/users/:id", requireAuth, mayChangeRole, requireJson, (req, res) => {
  const { role } = (req.body ?? {}) as Record<string, unknown>;
  if (!isRole(role))
    return res.status(400).json({ error: `Role must be one of: ${ROLES.join(", ")}` });

  const user = getUser(Number(req.params.id));
  if (!user) return res.status(404).json({ error: "User not found" });
  if (!setRole(user.id, role)) return res.status(409).json({ error: LAST_ADMIN });
  res.json({ ...user, role });
});

userRoutes.delete("/users/:id", requireAuth, requirePermission("users:delete"), (req, res) => {
  const user = getUser(Number(req.params.id));
  if (!user) return res.status(404).json({ error: "User not found" });
  if (!deleteUser(user.id)) return res.status(409).json({ error: LAST_ADMIN });
  res.json({ ok: true });
});

userRoutes.all(["/roles", "/users"], allowOnly("GET"));
userRoutes.all("/users/:id", allowOnly("PATCH", "DELETE"));
