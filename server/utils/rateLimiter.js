 import rateLimit, { ipKeyGenerator } from "express-rate-limit";

// ---- Per-minute limiter ----
export const aiPerMinuteLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 20, // max 10 requests per IP per minute
  message: {
    status: 429,
    error: "Too many requests! Please wait a minute before trying again.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// ---- Per-day limiter ----
export const aiDailyLimiter = rateLimit({
  windowMs: 24 * 60 * 60 * 1000, // 24 hours
  max: 1000, // max 500 requests per IP per day
  message: {
    status: 429,
    error: "Daily limit reached. Please try again tomorrow.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// ---- Voice transcription limiter ----
// Counted per signed-in user and not per IP, because people working from the
// same office share one IP. Use it after requiredSignIn.
export const aiTranscriptionLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 15, // max 15 recordings per user per minute
  keyGenerator: (req) =>
    req.user?.id ? `user:${req.user.id}` : ipKeyGenerator(req.ip),
  message: {
    success: false,
    code: "RATE_LIMITED",
    message: "Too many voice requests. Please wait a minute and try again.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

 