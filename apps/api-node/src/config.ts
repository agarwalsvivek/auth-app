// Settings and file paths. This is the only file that reads process.env.
import path from "path";

export const PORT = process.env.PORT || 3000;
export const isProd = process.env.NODE_ENV === "production";

if (isProd && !process.env.JWT_SECRET) {
  console.error("JWT_SECRET must be set in production");
  process.exit(1);
}
export const JWT_SECRET = process.env.JWT_SECRET || "dev-only-change-me";
export const ACCESS_TOKEN_TTL = "15m";
export const REFRESH_TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
export const BCRYPT_ROUNDS = 10;

// There are two versions of the same UI, one per router. CLIENT picks which
// one's production build to serve.
const clients = ["react-router", "tanstack-router"];
export const CLIENT = process.env.CLIENT || "tanstack-router";
if (!clients.includes(CLIENT)) {
  console.error(`CLIENT must be one of: ${clients.join(", ")}`);
  process.exit(1);
}

// The front ends are sibling projects in apps/; certs/ and data/ are at the repo root.
const appsDir = path.join(import.meta.dirname, "..", "..");
const rootDir = path.join(appsDir, "..");
export const CLIENT_DIST = path.join(appsDir, CLIENT, "dist");
export const DB_PATH = process.env.DB_PATH || path.join(rootDir, "data", "auth.db");
export const DB_SCHEMA = path.join(rootDir, "data", "schema.sql");
export const ROLES_FILE = path.join(rootDir, "data", "roles.json");
export const HTTPS_KEY = process.env.HTTPS_KEY || path.join(rootDir, "certs", "localhost-key.pem");
export const HTTPS_CERT = process.env.HTTPS_CERT || path.join(rootDir, "certs", "localhost.pem");
