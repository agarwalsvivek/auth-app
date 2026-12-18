import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { tanstackRouter } from "@tanstack/router-plugin/vite";

// Reuse the Express server's mkcert certificates (certs/ at the repo root) so the dev server
// is HTTPS too. The Express server uses HTTPS when these exist, so the proxy
// target follows the same rule.
const certDir = path.resolve(import.meta.dirname, "../../certs");
const keyFile = path.join(certDir, "localhost-key.pem");
const certFile = path.join(certDir, "localhost.pem");
const hasCerts = fs.existsSync(keyFile) && fs.existsSync(certFile);

const apiPort = process.env.API_PORT ?? "3000";
// API_TARGET points at an API that doesn't follow that rule, such as api-java (always HTTP).
const apiTarget = process.env.API_TARGET ?? `${hasCerts ? "https" : "http"}://localhost:${apiPort}`;

export default defineConfig({
  // The router plugin must come before the React plugin.
  plugins: [tanstackRouter({ target: "react", autoCodeSplitting: true }), react()],
  server: {
    https: hasCerts
      ? { key: fs.readFileSync(keyFile), cert: fs.readFileSync(certFile) }
      : undefined,
    // Same-origin /api calls: the browser only ever talks to Vite, so the
    // sameSite=strict, path=/api refresh cookie works unchanged.
    proxy: {
      "/api": { target: apiTarget, secure: false },
    },
  },
});
