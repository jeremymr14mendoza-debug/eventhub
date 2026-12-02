const AppError = require('../utils/AppError');

// Validación con Zod. schema = { body?, query?, params? }
const validate = (schema) => (req, _res, next) => {
  const details = [];
  for (const part of ['params', 'query', 'body']) {
    if (!schema[part]) continue;
    const result = schema[part].safeParse(req[part]);
    if (!result.success) {
      result.error.issues.forEach((i) => details.push({ field: [part, ...i.path].join('.'), message: i.message }));
    } else if (part === 'query') {
      // Express 4 permite reasignar; guardamos los valores ya convertidos/limpios.
      req.validatedQuery = result.data;
    } else {
      req[part] = result.data;
    }
  }
  if (details.length) return next(AppError.badRequest('Datos inválidos', 'VALIDATION_ERROR', details));
  return next();
};

module.exports = validate;
