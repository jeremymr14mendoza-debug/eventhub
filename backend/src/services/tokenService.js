const jwt = require('jsonwebtoken');
const env = require('../config/env');
const RefreshToken = require('../models/RefreshToken');
const Token = require('../models/Token');
const AppError = require('../utils/AppError');
const { randomToken, sha256, uuid } = require('../utils/crypto');

const signAccess = (user) =>
  jwt.sign({ sub: user.id, role: user.role }, env.jwt.accessSecret, { expiresIn: env.jwt.accessTtl, algorithm: 'HS256' });

async function issueRefresh(user, { family = uuid(), userAgent } = {}) {
  const jti = uuid();
  const expiresAt = new Date(Date.now() + env.jwt.refreshTtlDays * 86400000);
  await RefreshToken.create({ user: user.id, jti, family, expiresAt, userAgent });
  const token = jwt.sign({ sub: user.id, jti, family }, env.jwt.refreshSecret, {
    expiresIn: `${env.jwt.refreshTtlDays}d`,
    algorithm: 'HS256',
  });
  return { token, expiresAt };
}

// Rotación: cada refresh token se usa una sola vez. Si se reutiliza uno ya rotado
// (posible robo), se revoca toda la familia de sesiones.
async function rotateRefresh(rawToken, userAgent) {
  let payload;
  try {
    payload = jwt.verify(rawToken, env.jwt.refreshSecret, { algorithms: ['HS256'] });
  } catch {
    throw AppError.unauthorized('Sesión inválida o expirada', 'REFRESH_INVALID');
  }
  const stored = await RefreshToken.findOneAndUpdate({ jti: payload.jti, revoked: false }, { revoked: true });
  if (!stored) {
    await RefreshToken.updateMany({ family: payload.family }, { revoked: true });
    throw AppError.unauthorized('Sesión inválida o expirada', 'REFRESH_REUSED');
  }
  return { userId: payload.sub, family: payload.family, userAgent };
}

async function revokeRefresh(rawToken) {
  if (!rawToken) return;
  try {
    const payload = jwt.verify(rawToken, env.jwt.refreshSecret, { algorithms: ['HS256'] });
    await RefreshToken.updateMany({ family: payload.family }, { revoked: true });
  } catch { /* token inválido: nada que revocar */ }
}

const revokeAllForUser = (userId) => RefreshToken.updateMany({ user: userId }, { revoked: true });

// Tokens de un solo uso. Se devuelve el valor en claro SOLO para enviarlo por correo.
async function createOneTimeToken(userId, type, ttlMinutes) {
  await Token.deleteMany({ user: userId, type }); // invalida los anteriores
  const raw = randomToken(32);
  await Token.create({ user: userId, type, tokenHash: sha256(raw), expiresAt: new Date(Date.now() + ttlMinutes * 60000) });
  return raw;
}

// findOneAndDelete es atómico: dos requests simultáneos con el mismo token no pueden usarlo ambos.
async function consumeOneTimeToken(raw, type) {
  const doc = await Token.findOneAndDelete({ tokenHash: sha256(raw), type, expiresAt: { $gt: new Date() } });
  if (!doc) throw AppError.badRequest('El enlace es inválido o ya expiró', 'TOKEN_INVALID_OR_EXPIRED');
  return doc;
}

module.exports = { signAccess, issueRefresh, rotateRefresh, revokeRefresh, revokeAllForUser, createOneTimeToken, consumeOneTimeToken };
