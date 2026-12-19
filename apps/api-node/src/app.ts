// Builds the Express app. It doesn't start listening (server.ts does), so tests
// can import it without opening a port.
import cookieParser from "cookie-parser";
import express from "express";
import { authRoutes } from "./authRoutes.ts";
import { client } from "./client.ts";
import { isProd } from "./config.ts";

export const app = express();

// Behind a TLS-terminating proxy in production, so req.secure reflects X-Forwarded-Proto.
if (isProd) app.set("trust proxy", 1);

app.use(express.json());
app.use(cookieParser());

app.use("/api", authRoutes);
// Unknown API routes get a JSON 404, not the SPA's HTML.
app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));

app.use(client);
