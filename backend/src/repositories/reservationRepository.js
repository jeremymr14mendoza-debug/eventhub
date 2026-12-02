const Reservation = require('../models/Reservation');

const create = (data) => Reservation.create(data);
const findById = (id) => Reservation.findById(id).populate('event').populate('user', 'name email');
const findByCode = (code) => Reservation.findOne({ ticketCode: code }).populate('event').populate('user', 'name email');
const findConfirmed = (user, event) => Reservation.findOne({ user, event, status: 'confirmed' });

async function findByUser(userId, { status }, { skip, limit }) {
  const filter = { user: userId, ...(status ? { status } : {}) };
  const [items, total] = await Promise.all([
    Reservation.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('event'),
    Reservation.countDocuments(filter),
  ]);
  return { items, total };
}

async function findByEvent(eventId, { skip, limit }) {
  const filter = { event: eventId };
  const [items, total] = await Promise.all([
    Reservation.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('user', 'name email'),
    Reservation.countDocuments(filter),
  ]);
  return { items, total };
}

// Cancelación atómica: solo pasa de confirmed -> cancelled una vez y si la entrada no se ha usado.
const cancelAtomic = (id, userId) =>
  Reservation.findOneAndUpdate(
    { _id: id, user: userId, status: 'confirmed', usedAt: null },
    { status: 'cancelled', cancelledAt: new Date() },
    { new: true }
  );

// Uso de entrada atómico: evita que la misma entrada se valide dos veces (doble ingreso).
const markUsed = (code) =>
  Reservation.findOneAndUpdate({ ticketCode: code, status: 'confirmed', usedAt: null }, { usedAt: new Date() }, { new: true });

module.exports = { create, findById, findByCode, findConfirmed, findByUser, findByEvent, cancelAtomic, markUsed };
