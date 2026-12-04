const mongoose = require('mongoose');
const Event = require('../models/Event');
const Category = require('../models/Category');
const Reservation = require('../models/Reservation');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { ROLES, EVENT_STATUS } = require('../utils/constants');
const { parsePagination, pageResult } = require('../utils/pagination');
const repo = require('../repositories/eventRepository');
const storage = require('./storageService');
const email = require('./emailService');

async function toDTO(e) {
  const obj = e.toObject ? e.toObject() : e;
  return {
    id: String(obj._id),
    name: obj.name,
    description: obj.description,
    category: obj.category && obj.category.name ? { id: String(obj.category._id), name: obj.category.name, slug: obj.category.slug } : obj.category,
    imageUrl: await storage.getDownloadUrl(obj.imageKey),
    imageKey: obj.imageKey,
    location: obj.location,
    date: obj.date,
    capacity: obj.capacity,
    availableSpots: obj.availableSpots,
    price: obj.price,
    status: obj.status,
    organizer: obj.organizer && obj.organizer.name ? { id: String(obj.organizer._id), name: obj.organizer.name } : obj.organizer,
    ratingAvg: obj.ratingAvg,
    ratingCount: obj.ratingCount,
    createdAt: obj.createdAt,
  };
}

const isOwnerOrAdmin = (user, event) =>
  user && (user.role === ROLES.ADMIN || String(event.organizer._id || event.organizer) === String(user.id));

// Propiedad: un organizer solo gestiona SUS eventos (el admin puede gestionar cualquiera).
async function loadOwned(user, id) {
  const event = await repo.findRawById(id);
  if (!event) throw AppError.notFound('Evento no encontrado', 'EVENT_NOT_FOUND');
  if (!isOwnerOrAdmin(user, event)) throw AppError.forbidden('Este evento pertenece a otro organizador');
  return event;
}

async function listPublic(filters) {
  const pg = parsePagination(filters);
  const { items, total } = await repo.findPublic(filters, pg);
  return pageResult(await Promise.all(items.map(toDTO)), total, pg);
}

async function listMine(user, query) {
  const pg = parsePagination(query);
  const { items, total } = await repo.findByOrganizer(user.id, query, pg);
  return pageResult(await Promise.all(items.map(toDTO)), total, pg);
}

async function getById(id, user) {
  const event = await repo.findById(id);
  if (!event) throw AppError.notFound('Evento no encontrado', 'EVENT_NOT_FOUND');
  // Los borradores solo los ve su organizador (o un admin).
  if (event.status === EVENT_STATUS.DRAFT && !isOwnerOrAdmin(user, event)) {
    throw AppError.notFound('Evento no encontrado', 'EVENT_NOT_FOUND');
  }
  return toDTO(event);
}

async function create(user, data) {
  if (data.date <= new Date()) throw AppError.badRequest('La fecha del evento debe ser futura', 'INVALID_DATE');
  if (!(await Category.exists({ _id: data.category }))) throw AppError.badRequest('La categoría no existe', 'CATEGORY_NOT_FOUND');
  const event = await repo.create({ ...data, organizer: user.id, availableSpots: data.capacity, status: EVENT_STATUS.DRAFT });
  return toDTO(await repo.findById(event.id));
}

async function update(user, id, data) {
  const event = await loadOwned(user, id);
  if (event.status === EVENT_STATUS.CANCELLED) throw AppError.conflict('Un evento cancelado no se puede editar', 'EVENT_CANCELLED');
  if (data.date && data.date <= new Date()) throw AppError.badRequest('La fecha del evento debe ser futura', 'INVALID_DATE');
  if (data.category && !(await Category.exists({ _id: data.category }))) throw AppError.badRequest('La categoría no existe', 'CATEGORY_NOT_FOUND');

  const { capacity, ...rest } = data;
  // Los updates con pipeline no pasan por el casteo de Mongoose: se convierte el ObjectId a mano.
  if (rest.category) rest.category = new mongoose.Types.ObjectId(rest.category);
  // En un update con pipeline los strings que empiezan con "$" se interpretan como campos;
  // $literal garantiza que el valor se guarde tal cual (ej. una descripción que empiece con "$").
  const set = Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, { $literal: v }]));
  const filter = { _id: id };
  if (capacity !== undefined) {
    // Cambiar la capacidad recalcula los cupos DENTRO de la misma operación atómica
    // y se rechaza si la nueva capacidad es menor a lo ya reservado.
    filter.$expr = { $lte: [{ $subtract: ['$capacity', '$availableSpots'] }, capacity] };
    set.capacity = { $literal: capacity };
    set.availableSpots = { $subtract: [capacity, { $subtract: ['$capacity', '$availableSpots'] }] };
  }
  const updated = await Event.findOneAndUpdate(filter, [{ $set: set }], { new: true });
  if (!updated) throw AppError.conflict('La nueva capacidad es menor a las reservaciones existentes', 'CAPACITY_BELOW_RESERVED');
  return toDTO(await repo.findById(id));
}

async function publish(user, id) {
  const event = await loadOwned(user, id);
  if (event.status !== EVENT_STATUS.DRAFT) throw AppError.conflict('Solo se pueden publicar borradores', 'INVALID_STATE');
  if (event.date <= new Date()) throw AppError.badRequest('No se puede publicar un evento con fecha pasada', 'INVALID_DATE');
  event.status = EVENT_STATUS.PUBLISHED;
  await event.save();
  return toDTO(await repo.findById(id));
}

async function cancel(user, id) {
  const event = await loadOwned(user, id);
  if (event.status === EVENT_STATUS.CANCELLED) throw AppError.conflict('El evento ya está cancelado', 'INVALID_STATE');
  const wasLive = event.status === EVENT_STATUS.PUBLISHED;
  event.status = EVENT_STATUS.CANCELLED;
  await event.save();

  if (wasLive) {
    // Cancela las reservaciones confirmadas y avisa por correo (sin bloquear la respuesta).
    const pending = await Reservation.find({ event: id, status: 'confirmed' });
    await Reservation.updateMany({ event: id, status: 'confirmed' }, { status: 'cancelled', cancelledAt: new Date() });
    const users = await User.find({ _id: { $in: pending.map((r) => r.user) } });
    Promise.all(users.map((u) => email.reservationCancelled(u, event, { byOrganizer: true }))).catch(() => {});
  }
  return toDTO(await repo.findById(id));
}

const createImageUpload = (user, contentType) => storage.createImageUploadUrl(user.id, contentType);

module.exports = { toDTO, listPublic, listMine, getById, create, update, publish, cancel, createImageUpload, loadOwned, isOwnerOrAdmin };
