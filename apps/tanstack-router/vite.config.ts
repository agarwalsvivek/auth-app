import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { tanstackRouter } from "@tanstack/router-plugin/vite";

// Reuse the APIs' mkcert certificates (certs/ at the repo root) so the dev server
// is HTTPS too. Both api-node and api-java use HTTPS when these exist, so the proxy
// target follows the same rule.
const certDir = path.resolve(import.meta.dirname, "../../certs");
const keyFile = path.join(certDir, "localhost-key.pem");
const certFile = path.join(certDir, "localhost.pem");
const hasCerts = fs.existsSync(keyFile) && fs.existsSync(certFile);

// Both APIs use the same port, so this reaches whichever one is running.
const apiPort = process.env.API_PORT ?? "3000";
const apiTarget = `${hasCerts ? "https" : "http"}://localhost:${apiPort}`;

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
