const env = require('../config/env');
const AppError = require('../utils/AppError');

const notFound = (req, _res, next) => next(AppError.notFound(`Ruta no encontrada: ${req.method} ${req.originalUrl}`, 'ROUTE_NOT_FOUND'));

// Manejador centralizado. Formato único: { success:false, error:{ code, message, details? } }
// En producción nunca se expone el stack ni detalles internos.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  let status = err.status || 500;
  let code = err.code || 'INTERNAL_ERROR';
  let message = err.message;
  let details = err.details;

  if (err.name === 'ValidationError' && err.errors) { // Mongoose
    status = 400; code = 'VALIDATION_ERROR'; message = 'Datos inválidos';
    details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
  } else if (err.name === 'CastError') {
    status = 400; code = 'INVALID_ID'; message = 'Identificador inválido';
  } else if (err.code === 11000) {
    status = 409; code = 'DUPLICATE'; message = 'El registro ya existe';
  } else if (err.type === 'entity.parse.failed') {
    status = 400; code = 'INVALID_JSON'; message = 'JSON inválido';
  }

  if (!(err instanceof AppError) && status === 500) {
    if (env.nodeEnv !== 'test') console.error('[error]', err);
    if (env.isProd) message = 'Error interno del servidor';
  }

  const body = { success: false, error: { code, message } };
  if (details) body.error.details = details;
  if (!env.isProd && status === 500) body.error.stack = err.stack;
  res.status(status).json(body);
}

module.exports = { notFound, errorHandler };
