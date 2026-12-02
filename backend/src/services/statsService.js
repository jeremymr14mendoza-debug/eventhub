const mongoose = require('mongoose');
const Event = require('../models/Event');
const Reservation = require('../models/Reservation');
const User = require('../models/User');

const oid = (id) => new mongoose.Types.ObjectId(id);
const daysAgo = (n) => new Date(Date.now() - n * 86400000);

// Dashboard del organizador: todo sale de agregaciones reales sobre MongoDB.
async function organizerDashboard(organizerId) {
  const org = oid(organizerId);
  const now = new Date();

  const [byStatus, capacity, resTotals, perDay, upcoming, perEvent] = await Promise.all([
    Event.aggregate([{ $match: { organizer: org } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Event.aggregate([
      { $match: { organizer: org, status: 'published' } },
      { $group: { _id: null, capacity: { $sum: '$capacity' }, available: { $sum: '$availableSpots' } } },
    ]),
    Reservation.aggregate([
      { $lookup: { from: 'events', localField: 'event', foreignField: '_id', as: 'ev' } },
      { $unwind: '$ev' },
      { $match: { 'ev.organizer': org } },
      { $group: { _id: '$status', reservations: { $sum: 1 }, tickets: { $sum: '$quantity' }, revenue: { $sum: '$totalPrice' } } },
    ]),
    Reservation.aggregate([
      { $match: { createdAt: { $gte: daysAgo(30) }, status: 'confirmed' } },
      { $lookup: { from: 'events', localField: 'event', foreignField: '_id', as: 'ev' } },
      { $unwind: '$ev' },
      { $match: { 'ev.organizer': org } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, reservations: { $sum: 1 }, tickets: { $sum: '$quantity' } } },
      { $sort: { _id: 1 } },
    ]),
    Event.find({ organizer: org, status: 'published', date: { $gt: now } }).sort({ date: 1 }).limit(5)
      .select('name date location capacity availableSpots'),
    Event.find({ organizer: org, status: 'published' }).sort({ date: -1 }).limit(10)
      .select('name date capacity availableSpots ratingAvg ratingCount'),
  ]);

  const statusCount = Object.fromEntries(byStatus.map((s) => [s._id, s.count]));
  const confirmed = resTotals.find((r) => r._id === 'confirmed') || { reservations: 0, tickets: 0, revenue: 0 };
  const cancelled = resTotals.find((r) => r._id === 'cancelled') || { reservations: 0 };
  const cap = capacity[0] || { capacity: 0, available: 0 };
  const activeEvents = await Event.countDocuments({ organizer: org, status: 'published', date: { $gt: now } });

  return {
    eventsCreated: byStatus.reduce((a, s) => a + s.count, 0),
    eventsByStatus: { draft: statusCount.draft || 0, published: statusCount.published || 0, cancelled: statusCount.cancelled || 0 },
    activeEvents,
    reservations: confirmed.reservations,
    cancelledReservations: cancelled.reservations,
    ticketsSold: confirmed.tickets,
    revenue: confirmed.revenue,
    availableSpots: cap.available,
    totalCapacity: cap.capacity,
    occupancyPercent: cap.capacity ? Math.round(((cap.capacity - cap.available) / cap.capacity) * 1000) / 10 : 0,
    upcomingEvents: upcoming.map((e) => ({
      id: String(e._id), name: e.name, date: e.date, location: e.location, availableSpots: e.availableSpots,
      occupancyPercent: Math.round(((e.capacity - e.availableSpots) / e.capacity) * 1000) / 10,
    })),
    reservationsPerDay: perDay.map((d) => ({ date: d._id, reservations: d.reservations, tickets: d.tickets })),
    occupancyPerEvent: perEvent.map((e) => ({
      id: String(e._id), name: e.name, capacity: e.capacity, sold: e.capacity - e.availableSpots,
      occupancyPercent: Math.round(((e.capacity - e.availableSpots) / e.capacity) * 1000) / 10,
      ratingAvg: e.ratingAvg, ratingCount: e.ratingCount,
    })),
  };
}

async function adminDashboard() {
  const [users, events, reservations, topEvents, newUsers] = await Promise.all([
    User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
    Event.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Reservation.aggregate([{ $group: { _id: '$status', count: { $sum: 1 }, tickets: { $sum: '$quantity' }, revenue: { $sum: '$totalPrice' } } }]),
    Reservation.aggregate([
      { $match: { status: 'confirmed' } },
      { $group: { _id: '$event', reservations: { $sum: 1 }, tickets: { $sum: '$quantity' } } },
      { $sort: { tickets: -1 } }, { $limit: 5 },
      { $lookup: { from: 'events', localField: '_id', foreignField: '_id', as: 'ev' } }, { $unwind: '$ev' },
      { $project: { name: '$ev.name', reservations: 1, tickets: 1 } },
    ]),
    User.aggregate([
      { $match: { createdAt: { $gte: daysAgo(30) } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
  ]);
  const toMap = (arr) => Object.fromEntries(arr.map((x) => [x._id, x.count]));
  const confirmed = reservations.find((r) => r._id === 'confirmed') || { count: 0, tickets: 0, revenue: 0 };
  return {
    usersByRole: toMap(users),
    totalUsers: users.reduce((a, u) => a + u.count, 0),
    eventsByStatus: toMap(events),
    totalEvents: events.reduce((a, e) => a + e.count, 0),
    reservations: confirmed.count,
    ticketsSold: confirmed.tickets,
    revenue: confirmed.revenue,
    cancelledReservations: (reservations.find((r) => r._id === 'cancelled') || { count: 0 }).count,
    topEvents: topEvents.map((t) => ({ id: String(t._id), name: t.name, reservations: t.reservations, tickets: t.tickets })),
    newUsersPerDay: newUsers.map((n) => ({ date: n._id, count: n.count })),
  };
}

module.exports = { organizerDashboard, adminDashboard };
