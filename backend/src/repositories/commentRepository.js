const mongoose = require('mongoose');
const Comment = require('../models/Comment');
const Event = require('../models/Event');

async function listByEvent(eventId, { skip, limit }, { includeHidden = false } = {}) {
  const filter = { event: eventId, ...(includeHidden ? {} : { hidden: false }) };
  const [items, total] = await Promise.all([
    Comment.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('user', 'name'),
    Comment.countDocuments(filter),
  ]);
  return { items, total };
}

// Recalcula el promedio con una agregación (solo comentarios no ocultos) y lo denormaliza en el evento.
async function recomputeRating(eventId) {
  const [agg] = await Comment.aggregate([
    { $match: { event: new mongoose.Types.ObjectId(eventId), hidden: false } },
    { $group: { _id: '$event', avg: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  await Event.updateOne({ _id: eventId }, { ratingAvg: agg ? Math.round(agg.avg * 10) / 10 : 0, ratingCount: agg ? agg.count : 0 });
}

module.exports = { listByEvent, recomputeRating };
