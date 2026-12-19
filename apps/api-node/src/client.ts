// Serves the React front end's production build. In development, run a Vite dev
// server instead (npm run dev:ui), which proxies /api here.
import express, { Router } from "express";
import fs from "fs";
import path from "path";
import { CLIENT, CLIENT_DIST } from "./config.ts";

export const client = Router();

client.use(express.static(CLIENT_DIST));

// SPA fallback: any other GET serves index.html so client-side routes like
// /login work on reload or direct visit.
const clientIndex = path.join(CLIENT_DIST, "index.html");
client.get("/{*splat}", (_req, res) => {
  if (!fs.existsSync(clientIndex)) {
    return res
      .status(503)
      .type("text")
      .send(
        `Client not built. Run \`npm run build\` (builds apps/${CLIENT}/dist), or use \`npm run dev:ui\` for development.`,
      );
  }
  res.sendFile(clientIndex);
});
