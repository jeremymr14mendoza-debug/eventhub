const rateLimit = require('express-rate-limit');
const env = require('../config/env');

const make = (windowMs, limit, code) =>
  rateLimit({
    windowMs,
    limit: env.nodeEnv === 'test' ? 10000 : limit,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) =>
      res.status(429).json({ success: false, error: { code, message: 'Demasiadas solicitudes, intente más tarde' } }),
  });

// Límite global y uno más estricto para endpoints sensibles (fuerza bruta / abuso de correo).
module.exports = {
  globalLimiter: make(15 * 60 * 1000, 300, 'RATE_LIMITED'),
  authLimiter: make(15 * 60 * 1000, 20, 'AUTH_RATE_LIMITED'),
  emailLimiter: make(60 * 60 * 1000, 5, 'EMAIL_RATE_LIMITED'),
};
