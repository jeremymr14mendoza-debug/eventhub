const mongoose = require('mongoose');
const Event = require('../models/Event');
const { EVENT_STATUS } = require('../utils/constants');

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function buildPublicFilter(f = {}) {
  const filter = { status: EVENT_STATUS.PUBLISHED, date: { $gt: new Date() } };
  if (f.category) filter.category = new mongoose.Types.ObjectId(f.category);
  if (f.q) filter.$text = { $search: f.q };
  if (f.location) filter.location = { $regex: escapeRegex(f.location), $options: 'i' };
  if (f.dateFrom || f.dateTo) {
    filter.date = { $gt: new Date() };
    if (f.dateFrom && f.dateFrom > new Date()) filter.date.$gte = f.dateFrom;
    if (f.dateTo) filter.date.$lte = f.dateTo;
  }
  if (f.free === 'true') filter.price = 0;
  else if (f.minPrice !== undefined || f.maxPrice !== undefined) {
    filter.price = {};
    if (f.minPrice !== undefined) filter.price.$gte = f.minPrice;
    if (f.maxPrice !== undefined) filter.price.$lte = f.maxPrice;
  }
  return filter;
}

const SORTS = {
  date: { date: 1 }, '-date': { date: -1 }, price: { price: 1 }, '-price': { price: -1 },
  newest: { createdAt: -1 }, rating: { ratingAvg: -1, ratingCount: -1 },
};

async function findPublic(filters, { skip, limit }) {
  const filter = buildPublicFilter(filters);
  const sort = SORTS[filters.sort] || SORTS.date;
  const [items, total] = await Promise.all([
    Event.find(filter).sort(sort).skip(skip).limit(limit).populate('category', 'name slug').populate('organizer', 'name'),
    Event.countDocuments(filter),
  ]);
  return { items, total };
}

async function findByOrganizer(organizerId, { status }, { skip, limit }) {
  const filter = { organizer: organizerId, ...(status ? { status } : {}) };
  const [items, total] = await Promise.all([
    Event.find(filter).sort({ date: -1 }).skip(skip).limit(limit).populate('category', 'name slug'),
    Event.countDocuments(filter),
  ]);
  return { items, total };
}

const findById = (id) => Event.findById(id).populate('category', 'name slug').populate('organizer', 'name');
const findRawById = (id) => Event.findById(id);
const create = (data) => Event.create(data);

// Reserva de cupos ATÓMICA: la condición (cupos suficientes, publicado, no finalizado) y el
// decremento ocurren en UNA sola operación de MongoDB. Dos requests simultáneos por el último
// cupo no pueden ganar ambos: el segundo no cumple el filtro y recibe null.
const reserveSpots = (eventId, quantity) =>
  Event.findOneAndUpdate(
    { _id: eventId, status: EVENT_STATUS.PUBLISHED, date: { $gt: new Date() }, availableSpots: { $gte: quantity } },
    { $inc: { availableSpots: -quantity } },
    { new: true }
  );
const releaseSpots = (eventId, quantity) => Event.updateOne({ _id: eventId }, { $inc: { availableSpots: quantity } });

module.exports = { findPublic, findByOrganizer, findById, findRawById, create, reserveSpots, releaseSpots, buildPublicFilter };
