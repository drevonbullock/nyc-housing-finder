const rateLimit = require('express-rate-limit');

// IP-based rate limiter for the search endpoint — abuse/DDOS prevention.
// Per-user daily limits (free tier: 10/day) will be enforced in the search
// route once auth is wired up.
const searchLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15-minute window
  max: 60,                   // 60 requests per window per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many requests from this IP. Please wait and try again.',
  },
});

module.exports = { searchLimiter };
