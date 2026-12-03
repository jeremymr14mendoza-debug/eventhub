const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const request = require('supertest');
const app = require('../src/app');
const User = require('../src/models/User');
const Event = require('../src/models/Event');
const Category = require('../src/models/Category');
const Reservation = require('../src/models/Reservation');
const tokenService = require('../src/services/tokenService');

const MONGO = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017';

async function connect(name) {
  await mongoose.connect(`${MONGO}/eventhub_test_${name}`);
  await mongoose.connection.dropDatabase();
  await mongoose.syncIndexes();
}
async function disconnect() {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
async function clear() {
  await Promise.all(Object.values(mongoose.connection.collections).map((c) => c.deleteMany({})));
}

let counter = 0;
async function makeUser(role = 'attendee', extra = {}) {
  counter += 1;
  const user = await User.create({
    name: `User ${counter}`, email: `user${counter}_${Date.now()}@test.com`, role, emailVerified: true,
    passwordHash: await bcrypt.hash('Password1', 4), ...extra,
  });
  return { user, token: tokenService.signAccess(user) };
}
const authHeader = (t) => ({ Authorization: `Bearer ${t.token}` });

const makeCategory = (name = 'Música') => Category.create({ name, slug: name.toLowerCase() + Math.random().toString(36).slice(2, 6) });

async function makeEvent(organizer, overrides = {}) {
  const category = overrides.category || (await makeCategory(`Cat${++counter}`)).id;
  const capacity = overrides.capacity ?? 10;
  return Event.create({
    name: 'Concierto de prueba', description: 'Una descripción suficientemente larga', category,
    location: 'San José', date: new Date(Date.now() + 7 * 86400000), capacity, availableSpots: capacity,
    price: 1000, status: 'published', organizer: (organizer.user || organizer).id, ...overrides,
  });
}

const futureISO = (days = 5) => new Date(Date.now() + days * 86400000).toISOString();

module.exports = { app, request, connect, disconnect, clear, makeUser, authHeader, makeCategory, makeEvent, futureISO, User, Event, Reservation };
