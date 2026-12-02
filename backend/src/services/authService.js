const bcrypt = require('bcryptjs');
const { OAuth2Client } = require('google-auth-library');
const env = require('../config/env');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { ROLES } = require('../utils/constants');
const tokens = require('./tokenService');
const email = require('./emailService');

const BCRYPT_ROUNDS = 12;
const googleClient = new OAuth2Client();

async function buildSession(user, userAgent, family) {
  const accessToken = tokens.signAccess(user);
  const refresh = await tokens.issueRefresh(user, { userAgent, family });
  return { user: user.toSafeJSON(), accessToken, refreshToken: refresh.token, refreshExpiresAt: refresh.expiresAt };
}

async function sendVerification(user) {
  const raw = await tokens.createOneTimeToken(user.id, 'verify_email', 24 * 60);
  await email.verifyEmail(user, `${env.frontendUrl}/verify-email?token=${raw}`);
}

async function register({ name, email: mail, password, role }) {
  const exists = await User.findOne({ email: mail });
  if (exists) throw AppError.conflict('El correo ya está registrado', 'EMAIL_TAKEN');
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  // Solo se puede auto-registrar como attendee u organizer; administrator se crea con el seed.
  const user = await User.create({ name, email: mail, passwordHash, role: role || ROLES.ATTENDEE });
  await sendVerification(user);
  return user.toSafeJSON();
}

async function verifyEmail(rawToken) {
  const doc = await tokens.consumeOneTimeToken(rawToken, 'verify_email');
  await User.findByIdAndUpdate(doc.user, { emailVerified: true });
}

async function resendVerification(mail) {
  const user = await User.findOne({ email: mail });
  if (user && !user.emailVerified) await sendVerification(user); // respuesta idéntica exista o no (no filtra cuentas)
}

async function login({ email: mail, password }, userAgent) {
  const user = await User.findOne({ email: mail }).select('+passwordHash +failedLoginAttempts +lockUntil');
  const invalid = AppError.unauthorized('Credenciales inválidas', 'INVALID_CREDENTIALS');
  if (!user || !user.passwordHash) {
    await bcrypt.compare(password, '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvali'); // tiempo constante aprox.
    throw invalid;
  }
  if (user.lockUntil && user.lockUntil > new Date()) {
    throw new AppError(423, 'ACCOUNT_LOCKED', 'Cuenta bloqueada temporalmente por intentos fallidos. Intente más tarde.');
  }
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    // Protección contra fuerza bruta a nivel de cuenta (además del rate limit por IP).
    const attempts = user.failedLoginAttempts + 1;
    const update = { failedLoginAttempts: attempts };
    if (attempts >= env.rules.maxLoginAttempts) {
      update.failedLoginAttempts = 0;
      update.lockUntil = new Date(Date.now() + env.rules.lockMinutes * 60000);
    }
    await User.updateOne({ _id: user.id }, update);
    throw invalid;
  }
  if (!user.active) throw AppError.forbidden('Cuenta desactivada', 'USER_INACTIVE');
  if (!user.emailVerified) throw AppError.forbidden('Debe verificar su correo antes de iniciar sesión', 'EMAIL_NOT_VERIFIED');
  await User.updateOne({ _id: user.id }, { failedLoginAttempts: 0, $unset: { lockUntil: 1 } });
  return buildSession(user, userAgent);
}

// Google OAuth 2.0 / OpenID Connect: el frontend obtiene un ID token con Google Identity Services
// y el backend lo verifica criptográficamente contra Google (firma, audiencia y expiración).
async function googleLogin(idToken, userAgent, role) {
  if (!env.google.clientId) throw new AppError(503, 'GOOGLE_NOT_CONFIGURED', 'Google OAuth no está configurado');
  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({ idToken, audience: env.google.clientId });
    payload = ticket.getPayload();
  } catch {
    throw AppError.unauthorized('Token de Google inválido', 'GOOGLE_TOKEN_INVALID');
  }
  if (!payload.email_verified) throw AppError.unauthorized('El correo de Google no está verificado', 'GOOGLE_EMAIL_UNVERIFIED');
  return loginWithGoogleProfile({ sub: payload.sub, email: payload.email, name: payload.name }, userAgent, role);
}

async function loginWithGoogleProfile({ sub, email: mail, name }, userAgent, role) {
  let user = await User.findOne({ $or: [{ googleId: sub }, { email: mail.toLowerCase() }] });
  if (!user) {
    user = await User.create({ name: name || mail.split('@')[0], email: mail, googleId: sub, emailVerified: true, role: role || ROLES.ATTENDEE });
  } else {
    if (!user.googleId) user.googleId = sub; // vincula cuenta existente con el mismo correo
    user.emailVerified = true;
    await user.save();
  }
  if (!user.active) throw AppError.forbidden('Cuenta desactivada', 'USER_INACTIVE');
  return buildSession(user, userAgent);
}

async function refresh(rawToken, userAgent) {
  if (!rawToken) throw AppError.unauthorized('Sesión requerida', 'REFRESH_MISSING');
  const { userId, family } = await tokens.rotateRefresh(rawToken, userAgent);
  const user = await User.findById(userId);
  if (!user || !user.active) throw AppError.unauthorized('Usuario no disponible', 'USER_INACTIVE');
  return buildSession(user, userAgent, family);
}

const logout = (rawToken) => tokens.revokeRefresh(rawToken);

async function forgotPassword(mail) {
  const user = await User.findOne({ email: mail });
  if (user && user.active) {
    const raw = await tokens.createOneTimeToken(user.id, 'reset_password', 30);
    await email.resetPassword(user, `${env.frontendUrl}/reset-password?token=${raw}`);
  }
  // El controlador responde siempre lo mismo: no se revela si el correo existe.
}

async function resetPassword(rawToken, newPassword) {
  const doc = await tokens.consumeOneTimeToken(rawToken, 'reset_password');
  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await User.updateOne({ _id: doc.user }, { passwordHash, failedLoginAttempts: 0, $unset: { lockUntil: 1 } });
  await tokens.revokeAllForUser(doc.user); // cierra todas las sesiones abiertas
}

module.exports = { register, verifyEmail, resendVerification, login, googleLogin, loginWithGoogleProfile, refresh, logout, forgotPassword, resetPassword };
