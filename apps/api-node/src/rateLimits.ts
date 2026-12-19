// Limits are per client IP and kept in memory, so they reset on restart. They run
// before the route, so a blocked request does no bcrypt work.
import { rateLimit } from "express-rate-limit";

export const loginLimiter = rateLimit({
  windowMs: 1000 * 60 * 15, // 15 minutes
  limit: 10,
  skipSuccessfulRequests: true, // only failed logins count
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many failed logins. Try again later." },
});

export const registerLimiter = rateLimit({
  windowMs: 1000 * 60 * 60, // 1 hour
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many sign-up attempts. Try again later." },
});
