const jwt = require('jsonwebtoken');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const User = require('../models/User');

// Authentication: valida el access token (Bearer) y carga el usuario en req.user.
async function authenticate(req, _res, next) {
  try {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) throw AppError.unauthorized('Token requerido', 'TOKEN_MISSING');

    let payload;
    try {
      payload = jwt.verify(token, env.jwt.accessSecret, { algorithms: ['HS256'] });
    } catch (err) {
      throw AppError.unauthorized(
        err.name === 'TokenExpiredError' ? 'Token expirado' : 'Token inválido',
        err.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'TOKEN_INVALID'
      );
    }
    const user = await User.findById(payload.sub);
    if (!user || !user.active) throw AppError.unauthorized('Usuario no disponible', 'USER_INACTIVE');
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

// Variante opcional: no falla si no hay token (para endpoints públicos que cambian según el usuario).
async function optionalAuth(req, res, next) {
  if (!req.headers.authorization) return next();
  return authenticate(req, res, next);
}

module.exports = { authenticate, optionalAuth };
