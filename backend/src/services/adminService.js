const mongoose = require('mongoose');
const Event = require('../models/Event');
const Reservation = require('../models/Reservation');
const Comment = require('../models/Comment');
const { parsePagination, pageResult } = require('../utils/pagination');
const eventService = require('./eventService');
const reservationService = require('./reservationService');

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// RF-03 / RF-09: el administrador consulta TODOS los eventos (borradores, publicados y cancelados de cualquier organizador).
async function listEvents({ status, q, organizer, ...rest }) {
  const pg = parsePagination(rest);
  const filter = {};
  if (status) filter.status = status;
  if (organizer) filter.organizer = new mongoose.Types.ObjectId(organizer);
  if (q) filter.name = { $regex: escapeRegex(q), $options: 'i' };
  const [items, total] = await Promise.all([
    Event.find(filter).sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit).populate('category', 'name slug').populate('organizer', 'name'),
    Event.countDocuments(filter),
  ]);
  return pageResult(await Promise.all(items.map(eventService.toDTO)), total, pg);
}

async function listReservations({ status, event, ...rest }) {
  const pg = parsePagination(rest, { defaultLimit: 15 });
  const filter = {};
  if (status) filter.status = status;
  if (event) filter.event = new mongoose.Types.ObjectId(event);
  const [items, total] = await Promise.all([
    Reservation.find(filter).sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit).populate('event', 'name date location status').populate('user', 'name email'),
    Reservation.countDocuments(filter),
  ]);
  return pageResult(items.map(reservationService.dto), total, pg);
}

// Moderación: lista comentarios (incluidos los ocultos) con el evento y el autor.
async function listComments({ hidden, event, ...rest }) {
  const pg = parsePagination(rest, { defaultLimit: 15 });
  const filter = {};
  if (hidden) filter.hidden = hidden === 'true';
  if (event) filter.event = new mongoose.Types.ObjectId(event);
  const [items, total] = await Promise.all([
    Comment.find(filter).sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit).populate('user', 'name email').populate('event', 'name'),
    Comment.countDocuments(filter),
  ]);
  return pageResult(items.map((c) => ({
    id: String(c._id), rating: c.rating, text: c.text, hidden: c.hidden, createdAt: c.createdAt,
    user: c.user ? { id: String(c.user._id), name: c.user.name, email: c.user.email } : null,
    event: c.event ? { id: String(c.event._id), name: c.event.name } : null,
  })), total, pg);
}

module.exports = { listEvents, listReservations, listComments };
