const env = require('../config/env');
const asyncHandler = require('../utils/asyncHandler');
const auth = require('../services/authService');

const COOKIE = 'refresh_token';
const cookieOpts = (expires) => ({
  httpOnly: true, secure: env.cookie.secure, sameSite: env.cookie.sameSite, path: '/api/v1/auth', expires,
});
const ok = (res, data, status = 200) => res.status(status).json({ success: true, data });

// El refresh token viaja en una cookie httpOnly (JavaScript del navegador no puede leerla -> mitiga XSS).
function sendSession(res, session, status = 200) {
  res.cookie(COOKIE, session.refreshToken, cookieOpts(session.refreshExpiresAt));
  return ok(res, { user: session.user, accessToken: session.accessToken }, status);
}

exports.register = asyncHandler(async (req, res) => {
  const user = await auth.register(req.body);
  ok(res, { user, message: 'Cuenta creada. Revise su correo para verificarla.' }, 201);
});
exports.verifyEmail = asyncHandler(async (req, res) => { await auth.verifyEmail(req.body.token); ok(res, { message: 'Correo verificado' }); });
exports.resendVerification = asyncHandler(async (req, res) => {
  await auth.resendVerification(req.body.email);
  ok(res, { message: 'Si la cuenta existe y no está verificada, recibirá un correo.' });
});
exports.login = asyncHandler(async (req, res) => sendSession(res, await auth.login(req.body, req.headers['user-agent'])));
exports.google = asyncHandler(async (req, res) =>
  sendSession(res, await auth.googleLogin(req.body.idToken, req.headers['user-agent'], req.body.role)));
exports.refresh = asyncHandler(async (req, res) =>
  sendSession(res, await auth.refresh(req.cookies[COOKIE], req.headers['user-agent'])));
exports.logout = asyncHandler(async (req, res) => {
  await auth.logout(req.cookies[COOKIE]);
  res.clearCookie(COOKIE, cookieOpts());
  ok(res, { message: 'Sesión cerrada' });
});
exports.me = asyncHandler(async (req, res) => ok(res, { user: req.user.toSafeJSON() }));
exports.forgotPassword = asyncHandler(async (req, res) => {
  await auth.forgotPassword(req.body.email);
  ok(res, { message: 'Si el correo está registrado, recibirá instrucciones para restablecer su contraseña.' });
});
exports.resetPassword = asyncHandler(async (req, res) => {
  await auth.resetPassword(req.body.token, req.body.password);
  ok(res, { message: 'Contraseña actualizada. Inicie sesión con su nueva contraseña.' });
});
