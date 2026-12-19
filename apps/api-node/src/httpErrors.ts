// 405 and 415 responses, shared by the route files.
import type { Request, RequestHandler, Response } from "express";
import { STATUS_CODES } from "http";

// Same payload as api-java, where Spring Boot generates it.
function sendHttpError(req: Request, res: Response, status: 405 | 415) {
  res.status(status).json({
    timestamp: new Date().toISOString(),
    status,
    error: STATUS_CODES[status],
    path: req.originalUrl.split("?")[0],
  });
}

// Rejects a body that express.json() skipped because of its Content-Type. An empty
// body is let through, and the routes treat its fields as missing.
export const requireJson: RequestHandler = (req, res, next) => {
  const hasBody = req.get("Content-Length") !== "0";
  if (hasBody && req.is("application/json") === false) return sendHttpError(req, res, 415);
  next();
};

// Goes after a path's real routes, so it only sees the methods they don't handle.
// Express answers OPTIONS itself.
export const allowOnly =
  (...methods: ("GET" | "POST" | "PATCH" | "DELETE")[]): RequestHandler =>
  (req, res, next) => {
    if (req.method === "OPTIONS") return next();
    res.set("Allow", methods.join(", "));
    sendHttpError(req, res, 405);
  };
