const Comment = require('../models/Comment');
const Event = require('../models/Event');
const Reservation = require('../models/Reservation');
const AppError = require('../utils/AppError');
const { ROLES } = require('../utils/constants');
const { parsePagination, pageResult } = require('../utils/pagination');
const repo = require('../repositories/commentRepository');

const dto = (c) => {
  const o = c.toObject ? c.toObject() : c;
  return {
    id: String(o._id), event: String(o.event),
    user: o.user && o.user.name ? { id: String(o.user._id), name: o.user.name } : String(o.user),
    rating: o.rating, text: o.text, hidden: o.hidden, createdAt: o.createdAt, updatedAt: o.updatedAt,
  };
};

async function list(eventId, query, user) {
  const pg = parsePagination(query);
  const { items, total } = await repo.listByEvent(eventId, pg, { includeHidden: user && user.role === ROLES.ADMIN });
  return pageResult(items.map(dto), total, pg);
}

// Regla anti-reseñas falsas: se requiere una reservación confirmada y que el evento ya haya iniciado.
async function create(user, eventId, { rating, text }) {
  const event = await Event.findById(eventId);
  if (!event) throw AppError.notFound('Evento no encontrado', 'EVENT_NOT_FOUND');
  const reservation = await Reservation.findOne({ user: user.id, event: eventId, status: 'confirmed' });
  if (!reservation) throw AppError.forbidden('Solo quienes reservaron este evento pueden calificarlo', 'NO_RESERVATION');
  if (event.date > new Date()) throw AppError.conflict('Podrá calificar cuando el evento haya iniciado', 'EVENT_NOT_STARTED');
  try {
    const comment = await Comment.create({ event: eventId, user: user.id, rating, text });
    await repo.recomputeRating(eventId);
    return dto(comment);
  } catch (err) {
    if (err.code === 11000) throw AppError.conflict('Ya calificó este evento; puede editar su comentario', 'ALREADY_REVIEWED');
    throw err;
  }
}

async function update(user, commentId, data) {
  const comment = await Comment.findOneAndUpdate({ _id: commentId, user: user.id }, data, { new: true });
  if (!comment) throw AppError.notFound('Comentario no encontrado', 'COMMENT_NOT_FOUND');
  await repo.recomputeRating(comment.event);
  return dto(comment);
}

async function remove(user, commentId) {
  const filter = user.role === ROLES.ADMIN ? { _id: commentId } : { _id: commentId, user: user.id };
  const comment = await Comment.findOneAndDelete(filter);
  if (!comment) throw AppError.notFound('Comentario no encontrado', 'COMMENT_NOT_FOUND');
  await repo.recomputeRating(comment.event);
}

async function moderate(commentId, hidden) {
  const comment = await Comment.findByIdAndUpdate(commentId, { hidden }, { new: true });
  if (!comment) throw AppError.notFound('Comentario no encontrado', 'COMMENT_NOT_FOUND');
  await repo.recomputeRating(comment.event);
  return dto(comment);
}

module.exports = { list, create, update, remove, moderate };
