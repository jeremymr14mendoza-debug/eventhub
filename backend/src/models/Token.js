const mongoose = require('mongoose');

// Tokens de un solo uso (verificación de correo y reset de contraseña).
// Solo se guarda el hash SHA-256: si la BD se filtra, los tokens no sirven.
const tokenSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, enum: ['verify_email', 'reset_password'], required: true },
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
});
tokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // TTL: Mongo limpia los vencidos

module.exports = mongoose.model('Token', tokenSchema);
