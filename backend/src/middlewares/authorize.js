const AppError = require('../utils/AppError');

// Authorization (RBAC): permite la ruta solo a los roles indicados.
// La validación de propiedad (ej. "es MI evento") vive en los services.
const authorize = (...roles) => (req, _res, next) => {
  if (!req.user) return next(AppError.unauthorized());
  if (!roles.includes(req.user.role)) return next(AppError.forbidden());
  return next();
};

module.exports = authorize;
