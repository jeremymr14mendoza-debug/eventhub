const { app, request, connect, disconnect, clear, makeUser, authHeader, makeEvent, User } = require('./helpers');

beforeAll(() => connect('admin'));
afterAll(disconnect);
beforeEach(clear);

describe('Autorización por rol (en el backend)', () => {
  const matrix = [
    ['get', '/api/v1/stats/admin', ['administrator']],
    ['get', '/api/v1/stats/organizer', ['organizer']],
    ['get', '/api/v1/admin/users', ['administrator']],
    ['get', '/api/v1/events/mine', ['organizer', 'administrator']],
    ['get', '/api/v1/reports', ['organizer', 'administrator']],
  ];
  test.each(matrix)('%s %s solo para %j', async (method, path, allowed) => {
    expect((await request(app)[method](path)).status).toBe(401);
    for (const role of ['attendee', 'organizer', 'administrator']) {
      const u = await makeUser(role);
      const res = await request(app)[method](path).set(authHeader(u));
      expect(allowed.includes(role) ? res.status !== 403 : res.status === 403).toBe(true);
    }
  });

  test('un token firmado con otro secreto o expirado es rechazado', async () => {
    const jwt = require('jsonwebtoken');
    const u = await makeUser('administrator');
    const forged = jwt.sign({ sub: u.user.id, role: 'administrator' }, 'otro-secreto', { expiresIn: '1h' });
    expect((await request(app).get('/api/v1/stats/admin').set('Authorization', `Bearer ${forged}`)).status).toBe(401);
    const expired = jwt.sign({ sub: u.user.id }, process.env.JWT_ACCESS_SECRET, { expiresIn: -10 });
    const res = await request(app).get('/api/v1/stats/admin').set('Authorization', `Bearer ${expired}`);
    expect(res.body.error.code).toBe('TOKEN_EXPIRED');
  });

  test('el rol dentro del JWT no se confía: manda el rol actual en la BD', async () => {
    const u = await makeUser('attendee');
    const jwt = require('jsonwebtoken');
    const lying = jwt.sign({ sub: u.user.id, role: 'administrator' }, process.env.JWT_ACCESS_SECRET, { expiresIn: '1h' });
    expect((await request(app).get('/api/v1/stats/admin').set('Authorization', `Bearer ${lying}`)).status).toBe(403);
  });

  test('un usuario desactivado pierde el acceso inmediatamente', async () => {
    const u = await makeUser('attendee');
    await User.updateOne({ _id: u.user.id }, { active: false });
    expect((await request(app).get('/api/v1/auth/me').set(authHeader(u))).status).toBe(401);
  });
});

describe('Administración de usuarios', () => {
  test('lista con filtros y paginación; cambia roles; no permite auto-modificarse', async () => {
    const admin = await makeUser('administrator');
    const target = await makeUser('attendee');
    await makeUser('organizer');
    const list = await request(app).get('/api/v1/admin/users?role=organizer').set(authHeader(admin));
    expect(list.body.meta.total).toBe(1);

    const promote = await request(app).patch(`/api/v1/admin/users/${target.user.id}`).set(authHeader(admin)).send({ role: 'organizer' });
    expect(promote.body.data.role).toBe('organizer');
    expect((await request(app).patch(`/api/v1/admin/users/${admin.user.id}`).set(authHeader(admin)).send({ active: false })).body.error.code).toBe('SELF_UPDATE');
    const off = await request(app).patch(`/api/v1/admin/users/${target.user.id}`).set(authHeader(admin)).send({ active: false });
    expect(off.body.data.active).toBe(false);
  });
});

describe('Dashboards', () => {
  test('el organizer ve estadísticas reales de SUS eventos', async () => {
    const org = await makeUser('organizer');
    const other = await makeUser('organizer');
    const [a1, a2] = await Promise.all([makeUser('attendee'), makeUser('attendee')]);
    const ev = await makeEvent(org, { capacity: 10, price: 1000 });
    await makeEvent(org, { capacity: 10, status: 'draft' });
    const foreign = await makeEvent(other, { capacity: 100 });
    await request(app).post('/api/v1/reservations').set(authHeader(a1)).send({ eventId: ev.id, quantity: 3 });
    await request(app).post('/api/v1/reservations').set(authHeader(a2)).send({ eventId: ev.id, quantity: 2 });
    await request(app).post('/api/v1/reservations').set(authHeader(a1)).send({ eventId: foreign.id, quantity: 1 });

    const res = await request(app).get('/api/v1/stats/organizer').set(authHeader(org));
    expect(res.body.data).toMatchObject({
      eventsCreated: 2, activeEvents: 1, reservations: 2, ticketsSold: 5, revenue: 5000,
      availableSpots: 5, totalCapacity: 10, occupancyPercent: 50,
    });
    expect(res.body.data.upcomingEvents).toHaveLength(1);
    expect(res.body.data.reservationsPerDay[0].tickets).toBe(5);
  });

  test('el admin ve estadísticas globales', async () => {
    const admin = await makeUser('administrator');
    const org = await makeUser('organizer');
    const att = await makeUser('attendee');
    const ev = await makeEvent(org, { price: 2000 });
    await request(app).post('/api/v1/reservations').set(authHeader(att)).send({ eventId: ev.id, quantity: 2 });
    const res = await request(app).get('/api/v1/stats/admin').set(authHeader(admin));
    expect(res.body.data).toMatchObject({ totalUsers: 3, totalEvents: 1, reservations: 1, ticketsSold: 2, revenue: 4000 });
    expect(res.body.data.usersByRole).toMatchObject({ administrator: 1, organizer: 1, attendee: 1 });
    expect(res.body.data.topEvents[0].name).toBe('Concierto de prueba');
  });
});
