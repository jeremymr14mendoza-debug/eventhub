class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
    this.isOperational = true;
  }
  static badRequest(msg, code = 'BAD_REQUEST', details) { return new AppError(400, code, msg, details); }
  static unauthorized(msg = 'No autenticado', code = 'UNAUTHORIZED') { return new AppError(401, code, msg); }
  static forbidden(msg = 'No tiene permisos para esta acción', code = 'FORBIDDEN') { return new AppError(403, code, msg); }
  static notFound(msg = 'Recurso no encontrado', code = 'NOT_FOUND') { return new AppError(404, code, msg); }
  static conflict(msg, code = 'CONFLICT') { return new AppError(409, code, msg); }
}
module.exports = AppError;
