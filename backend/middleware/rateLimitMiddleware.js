
const { rateLimit } = require("express-rate-limit");

const loginRateLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  limit: 2, // Maximum 2 requests

  standardHeaders: "draft-8",
  legacyHeaders: false,

  // Count every request, including successful logins.
  handler: (req, res) => {
    return res.status(429).json({
      success: false,
      message: "Too many login requests. Please try again after one minute.",
    });
  },
});

module.exports = {
  loginRateLimiter,
};
