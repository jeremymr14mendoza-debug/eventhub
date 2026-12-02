const QRCode = require('qrcode');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const { ROLES } = require('../utils/constants');
const resRepo = require('../repositories/reservationRepository');

const verifyUrl = (code) => `${env.apiPublicUrl}/api/v1/tickets/verify/${code}`;

// Entrada digital: datos del evento + asistente + QR (data URL PNG) que apunta al endpoint de verificación.
async function getTicket(user, reservationId) {
  const r = await resRepo.findById(reservationId);
  const isOwner = r && String(r.user._id) === String(user.id);
  if (!r || (!isOwner && user.role !== ROLES.ADMIN)) throw AppError.notFound('Entrada no encontrada', 'TICKET_NOT_FOUND');
  if (r.status !== 'confirmed') throw AppError.conflict('La reservación está cancelada', 'RESERVATION_CANCELLED');
  const qr = await QRCode.toDataURL(verifyUrl(r.ticketCode), { margin: 1, width: 320 });
  return {
    id: String(r._id),
    ticketCode: r.ticketCode,
    qr,
    verifyUrl: verifyUrl(r.ticketCode),
    event: { id: String(r.event._id), name: r.event.name, date: r.event.date, location: r.event.location },
    attendee: { name: r.user.name, email: r.user.email },
    quantity: r.quantity,
    reservedAt: r.createdAt,
    used: !!r.usedAt,
  };
}

// Verificación pública (la abre quien escanea el QR). No consume la entrada y no expone datos sensibles.
async function verify(code) {
  const r = await resRepo.findByCode(code);
  if (!r) return { valid: false, reason: 'NOT_FOUND' };
  let reason = null;
  if (r.status !== 'confirmed') reason = 'CANCELLED';
  else if (r.event.status === 'cancelled') reason = 'EVENT_CANCELLED';
  else if (r.usedAt) reason = 'ALREADY_USED';
  return {
    valid: !reason,
    reason,
    event: { name: r.event.name, date: r.event.date, location: r.event.location },
    attendeeName: r.user.name,
    quantity: r.quantity,
    usedAt: r.usedAt,
  };
}

// Validación en puerta (organizador/admin): marca la entrada como usada de forma atómica.
async function validate(user, code) {
  const r = await resRepo.findByCode(code);
  if (!r) throw AppError.notFound('Entrada no encontrada', 'TICKET_NOT_FOUND');
  const owns = String(r.event.organizer) === String(user.id);
  if (!owns && user.role !== ROLES.ADMIN) throw AppError.forbidden('Esta entrada no pertenece a uno de sus eventos');
  if (r.status !== 'confirmed') throw AppError.conflict('La entrada fue cancelada', 'TICKET_CANCELLED');
  if (r.event.status === 'cancelled') throw AppError.conflict('El evento fue cancelado', 'EVENT_CANCELLED');

  const used = await resRepo.markUsed(code);
  if (!used) throw AppError.conflict('La entrada ya fue utilizada', 'TICKET_ALREADY_USED');
  return { valid: true, event: { name: r.event.name }, attendeeName: r.user.name, quantity: r.quantity, usedAt: used.usedAt };
}

module.exports = { getTicket, verify, validate };
