// The roles and what each one can do, from data/roles.json, which api-java uses too.
// Code checks permissions, not roles, so adding a role only means editing that file.
import fs from "fs";
import { ROLES_FILE } from "./config.ts";

const roles = new Map(
  Object.entries(JSON.parse(fs.readFileSync(ROLES_FILE, "utf8")) as Record<string, string[]>),
);

export const ROLES = [...roles.keys()];
export const isRole = (value: unknown): value is string =>
  typeof value === "string" && roles.has(value);

// Empty for a role that is no longer in the file, so its users lose its permissions.
export const permissionsOf = (role: string): string[] => roles.get(role) ?? [];
