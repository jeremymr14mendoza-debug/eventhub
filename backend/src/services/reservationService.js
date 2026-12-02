const env = require('../config/env');
const AppError = require('../utils/AppError');
const { uuid } = require('../utils/crypto');
const { parsePagination, pageResult } = require('../utils/pagination');
const eventRepo = require('../repositories/eventRepository');
const resRepo = require('../repositories/reservationRepository');
const email = require('./emailService');
const eventService = require('./eventService');

const dto = (r) => {
  const o = r.toObject ? r.toObject() : r;
  return {
    id: String(o._id),
    event: o.event && o.event.name ? { id: String(o.event._id), name: o.event.name, date: o.event.date, location: o.event.location, status: o.event.status } : String(o.event),
    user: o.user && o.user.name ? { id: String(o.user._id), name: o.user.name, email: o.user.email } : String(o.user),
    quantity: o.quantity, totalPrice: o.totalPrice, status: o.status, ticketCode: o.ticketCode,
    usedAt: o.usedAt, cancelledAt: o.cancelledAt, createdAt: o.createdAt,
  };
};

async function reserve(user, { eventId, quantity }) {
  if (quantity > env.rules.maxTicketsPerReservation) {
    throw AppError.badRequest(`Máximo ${env.rules.maxTicketsPerReservation} entradas por reservación`, 'QUANTITY_EXCEEDED');
  }
  // 1) Validaciones de negocio con mensajes claros
  const event = await eventRepo.findRawById(eventId);
  if (!event) throw AppError.notFound('Evento no encontrado', 'EVENT_NOT_FOUND');
  if (event.status !== 'published') throw AppError.conflict('El evento no está disponible para reservaciones', 'EVENT_NOT_PUBLISHED');
  if (event.date <= new Date()) throw AppError.conflict('El evento ya finalizó', 'EVENT_FINISHED');
  if (String(event.organizer) === String(user.id)) throw AppError.forbidden('No puede reservar su propio evento', 'OWN_EVENT');
  if (await resRepo.findConfirmed(user.id, eventId)) throw AppError.conflict('Ya tiene una reservación para este evento', 'ALREADY_RESERVED');

  // 2) Decremento atómico de cupos (evita sobreventa bajo concurrencia)
  const updated = await eventRepo.reserveSpots(eventId, quantity);
  if (!updated) throw AppError.conflict('No hay cupos suficientes', 'NOT_ENOUGH_SPOTS');

  // 3) Registrar la reservación; si algo falla se devuelven los cupos (compensación)
  let reservation;
  try {
    reservation = await resRepo.create({
      user: user.id, event: eventId, quantity, totalPrice: event.price * quantity, ticketCode: uuid(),
    });
  } catch (err) {
    await eventRepo.releaseSpots(eventId, quantity);
    if (err.code === 11000) throw AppError.conflict('Ya tiene una reservación para este evento', 'ALREADY_RESERVED');
    throw err;
  }
  email.reservationConfirmed(user, event, reservation).catch(() => {});
  return dto(reservation);
}

async function cancel(user, reservationId) {
  const existing = await resRepo.findById(reservationId);
  if (!existing || String(existing.user._id) !== String(user.id)) throw AppError.notFound('Reservación no encontrada', 'RESERVATION_NOT_FOUND');
  if (existing.status === 'cancelled') throw AppError.conflict('La reservación ya está cancelada', 'ALREADY_CANCELLED');
  if (existing.usedAt) throw AppError.conflict('La entrada ya fue utilizada', 'TICKET_USED');

  const limit = new Date(existing.event.date.getTime() - env.rules.cancelHoursBefore * 3600000);
  if (new Date() > limit) {
    throw AppError.conflict(`Solo se puede cancelar hasta ${env.rules.cancelHoursBefore} horas antes del evento`, 'CANCEL_WINDOW_CLOSED');
  }
  const cancelled = await resRepo.cancelAtomic(reservationId, user.id);
  if (!cancelled) throw AppError.conflict('La reservación ya no se puede cancelar', 'ALREADY_CANCELLED');
  await eventRepo.releaseSpots(cancelled.event, cancelled.quantity);
  email.reservationCancelled(user, existing.event).catch(() => {});
  return dto(cancelled);
}

async function listMine(user, query) {
  const pg = parsePagination(query);
  const { items, total } = await resRepo.findByUser(user.id, query, pg);
  return pageResult(items.map(dto), total, pg);
}

async function listByEvent(user, eventId, query) {
  await eventService.loadOwned(user, eventId); // solo el organizador dueño o admin
  const pg = parsePagination(query, { defaultLimit: 20 });
  const { items, total } = await resRepo.findByEvent(eventId, pg);
  return pageResult(items.map(dto), total, pg);
}

module.exports = { reserve, cancel, listMine, listByEvent, dto };
