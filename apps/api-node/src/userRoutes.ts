// Managing users. app.ts mounts these under /api/users.
import { Router } from "express";
import { allowOnly, requireJson } from "./httpErrors.ts";
import { requireAuth, requireRole } from "./requireAuth.ts";
import { deleteUser, getUser, isRole, listUsers, ROLES, setRole } from "./users.ts";

const LAST_ADMIN = "There must be at least one admin";

export const userRoutes = Router();

userRoutes.get("/", requireAuth, requireRole("support"), (_req, res) => {
  res.json(listUsers());
});

userRoutes.patch("/:id", requireAuth, requireRole("admin"), requireJson, (req, res) => {
  const { role } = (req.body ?? {}) as Record<string, unknown>;
  if (!isRole(role))
    return res.status(400).json({ error: `Role must be one of: ${ROLES.join(", ")}` });

  const user = getUser(Number(req.params.id));
  if (!user) return res.status(404).json({ error: "User not found" });
  if (!setRole(user.id, role)) return res.status(409).json({ error: LAST_ADMIN });
  res.json({ ...user, role });
});

userRoutes.delete("/:id", requireAuth, requireRole("admin"), (req, res) => {
  const user = getUser(Number(req.params.id));
  if (!user) return res.status(404).json({ error: "User not found" });
  if (!deleteUser(user.id)) return res.status(409).json({ error: LAST_ADMIN });
  res.json({ ok: true });
});

userRoutes.all("/", allowOnly("GET"));
userRoutes.all("/:id", allowOnly("PATCH", "DELETE"));
