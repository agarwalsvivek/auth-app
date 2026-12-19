// Builds the Express app. It doesn't start listening (server.ts does), so tests
// can import it without opening a port.
import cookieParser from "cookie-parser";
import express, { type ErrorRequestHandler } from "express";
import swaggerUi from "swagger-ui-express";
import { authRoutes } from "./authRoutes.ts";
import { client } from "./client.ts";
import { isProd } from "./config.ts";
import { openapi } from "./openapi.ts";
import { userRoutes } from "./userRoutes.ts";

export const app = express();

// Behind a TLS-terminating proxy in production, so req.secure reflects X-Forwarded-Proto.
if (isProd) app.set("trust proxy", 1);

app.use(express.json());
app.use(cookieParser());

app.use("/api", authRoutes);
app.use("/api/users", userRoutes);
if (!isProd) app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openapi));
// Unknown API routes get a JSON 404, not the SPA's HTML.
app.use("/api", (_req, res) => res.status(404).json({ error: "Not found" }));

app.use(client);

// A body that isn't valid JSON gets a JSON error, not Express's HTML error page.
const invalidJson: ErrorRequestHandler = (err: { type?: string }, _req, res, next) => {
  if (err.type !== "entity.parse.failed") return next(err);
  res.status(400).json({ error: "Invalid JSON" });
};
app.use(invalidJson);
