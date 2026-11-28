// Envuelve controladores async para que cualquier error llegue al middleware centralizado.
module.exports = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
