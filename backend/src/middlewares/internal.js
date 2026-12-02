const env = require('../config/env');
const AppError = require('../utils/AppError');
const { safeEqual } = require('../utils/crypto');

// Protege /internal/*: solo las Lambdas (que conocen el secreto compartido) puede llamar.
module.exports = (req, _res, next) => {
  const provided = req.headers['x-internal-secret'];
  if (!env.worker.secret || !provided || !safeEqual(provided, env.worker.secret)) {
    return next(AppError.unauthorized('Acceso interno denegado', 'INTERNAL_DENIED'));
  }
  return next();
};
