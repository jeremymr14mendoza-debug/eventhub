const env = require('../config/env');
const Event = require('../models/Event');
const Reservation = require('../models/Reservation');
const Report = require('../models/Report');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { parsePagination, pageResult } = require('../utils/pagination');
const eventService = require('./eventService');
const storage = require('./storageService');
const email = require('./emailService');

const reportDTO = async (r) => ({
  id: String(r._id), event: r.event ? String(r.event) : null, format: r.format, filename: r.filename, size: r.size,
  source: r.source, createdAt: r.createdAt,
  downloadUrl: await storage.getDownloadUrl(r.key, { filename: r.filename }),
});

// RC-01/RC-02: el backend NO genera el reporte. Llama por HTTP a la Lambda de reportes (API Gateway + función
// serverless). La Lambda consulta los datos, genera el CSV/PDF, lo guarda en S3 y responde con la llave.
async function requestEventReport(user, eventId, format) {
  if (!env.worker.url || !env.worker.secret) throw new AppError(503, 'WORKER_NOT_CONFIGURED', 'El servicio de reportes no está configurado');
  await eventService.loadOwned(user, eventId);

  let res;
  try {
    res = await fetch(`${env.worker.url}/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-internal-secret': env.worker.secret },
      body: JSON.stringify({ eventId, format }),
      signal: AbortSignal.timeout(25000),
    });
  } catch {
    throw new AppError(502, 'WORKER_UNREACHABLE', 'No se pudo contactar el servicio de reportes');
  }
  if (!res.ok) throw new AppError(502, 'WORKER_ERROR', `El servicio de reportes respondió ${res.status}`);
  const out = await res.json();

  const report = await Report.create({
    organizer: (await Event.findById(eventId)).organizer, event: eventId, format: out.format || format,
    key: out.key, filename: out.filename, size: out.size, source: 'manual',
  });
  return reportDTO(report);
}

async function listMine(user, query) {
  const pg = parsePagination(query);
  const filter = { organizer: user.id };
  const [items, total] = await Promise.all([
    Report.find(filter).sort({ createdAt: -1 }).skip(pg.skip).limit(pg.limit), Report.countDocuments(filter),
  ]);
  return pageResult(await Promise.all(items.map(reportDTO)), total, pg);
}

async function getMine(user, id) {
  const report = await Report.findOne({ _id: id, organizer: user.id });
  if (!report) throw AppError.notFound('Reporte no encontrado', 'REPORT_NOT_FOUND');
  return reportDTO(report);
}

// ---- Endpoints internos (consumidos por las Lambdas) ----

async function eventReportData(eventId) {
  const event = await Event.findById(eventId).populate('category', 'name').populate('organizer', 'name email');
  if (!event) throw AppError.notFound('Evento no encontrado', 'EVENT_NOT_FOUND');
  const reservations = await Reservation.find({ event: eventId }).sort({ createdAt: 1 }).populate('user', 'name email');
  return {
    event: {
      id: String(event._id), name: event.name, date: event.date, location: event.location, status: event.status,
      category: event.category && event.category.name, capacity: event.capacity, availableSpots: event.availableSpots, price: event.price,
      ratingAvg: event.ratingAvg, ratingCount: event.ratingCount,
    },
    organizer: { id: String(event.organizer._id), name: event.organizer.name },
    reservations: reservations.map((r) => ({
      attendee: r.user ? r.user.name : '-', email: r.user ? r.user.email : '-', quantity: r.quantity,
      totalPrice: r.totalPrice, status: r.status, ticketCode: r.ticketCode, used: !!r.usedAt, createdAt: r.createdAt,
    })),
  };
}

// Para el cron diario: un resumen por organizador que tenga eventos publicados.
async function organizersReportData() {
  const events = await Event.find({ status: 'published' }).select('name date capacity availableSpots price organizer');
  const grouped = new Map();
  for (const e of events) {
    const key = String(e.organizer);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(e);
  }
  const sales = await Reservation.aggregate([
    { $match: { status: 'confirmed', event: { $in: events.map((e) => e._id) } } },
    { $group: { _id: '$event', reservations: { $sum: 1 }, tickets: { $sum: '$quantity' }, revenue: { $sum: '$totalPrice' } } },
  ]);
  const byEvent = new Map(sales.map((s) => [String(s._id), s]));
  const organizers = await User.find({ _id: { $in: [...grouped.keys()] } }).select('name');
  return organizers.map((o) => ({
    organizer: { id: String(o._id), name: o.name },
    events: grouped.get(String(o._id)).map((e) => {
      const s = byEvent.get(String(e._id)) || { reservations: 0, tickets: 0, revenue: 0 };
      return {
        id: String(e._id), name: e.name, date: e.date, capacity: e.capacity, availableSpots: e.availableSpots,
        reservations: s.reservations, tickets: s.tickets, revenue: s.revenue,
        occupancyPercent: Math.round(((e.capacity - e.availableSpots) / e.capacity) * 1000) / 10,
      };
    }),
  }));
}

// La Lambda avisa que ya guardó un reporte en S3: se registra y se notifica al organizador por correo.
async function registerReport({ organizerId, eventId, key, format, filename, size, source }) {
  const organizer = await User.findById(organizerId);
  if (!organizer) throw AppError.notFound('Organizador no encontrado');
  const report = await Report.create({ organizer: organizerId, event: eventId, key, format, filename, size, source });
  await email.reportReady(organizer, { filename, url: `${env.frontendUrl}/organizer/reports` });
  return { id: String(report._id) };
}

// Recordatorios: eventos que inician en las próximas 24h. El flag reminderSent se reclama de forma
// atómica ANTES de enviar para que una ejecución repetida del cron no duplique correos.
async function sendReminders() {
  const now = new Date();
  const events = await Event.find({ status: 'published', date: { $gt: now, $lte: new Date(now.getTime() + 24 * 3600000) } });
  let sent = 0;
  for (const event of events) {
    const reservations = await Reservation.find({ event: event._id, status: 'confirmed', reminderSent: false }).populate('user');
    for (const r of reservations) {
      const claimed = await Reservation.findOneAndUpdate({ _id: r._id, reminderSent: false }, { reminderSent: true });
      if (!claimed) continue;
      await email.eventReminder(r.user, event, r);
      sent += 1;
    }
  }
  return { events: events.length, sent };
}

module.exports = { requestEventReport, listMine, getMine, eventReportData, organizersReportData, registerReport, sendReminders };
