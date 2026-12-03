const { app, request, connect, disconnect, clear, makeUser, authHeader, makeEvent, Reservation } = require('./helpers');

jest.mock('../src/services/emailService', () => ({
  eventReminder: jest.fn(async () => {}), reportReady: jest.fn(async () => {}),
  reservationConfirmed: jest.fn(async () => {}), reservationCancelled: jest.fn(async () => {}),
  verifyEmail: jest.fn(), resetPassword: jest.fn(),
}));
const email = require('../src/services/emailService');

beforeAll(() => connect('internal'));
afterAll(disconnect);
beforeEach(async () => { await clear(); jest.clearAllMocks(); });

const secret = { 'x-internal-secret': 'internal-test-secret' };

describe('Endpoints internos (Lambdas de AWS)', () => {
  test('rechazan llamadas sin el secreto compartido o con uno incorrecto', async () => {
    expect((await request(app).get('/api/v1/internal/organizers/report-data')).status).toBe(401);
    expect((await request(app).post('/api/v1/internal/cron/reminders').set({ 'x-internal-secret': 'incorrecto' })).status).toBe(401);
    const org = await makeUser('organizer');
    expect((await request(app).post('/api/v1/internal/cron/reminders').set(authHeader(org))).status).toBe(401); // un JWT no sirve
  });

  test('entregan los datos del evento y el resumen por organizador', async () => {
    const org = await makeUser('organizer');
    const att = await makeUser('attendee');
    const ev = await makeEvent(org, { capacity: 10 });
    await request(app).post('/api/v1/reservations').set(authHeader(att)).send({ eventId: ev.id, quantity: 2 });

    const data = await request(app).get(`/api/v1/internal/events/${ev.id}/report-data`).set(secret);
    expect(data.body.data.event.name).toBe('Concierto de prueba');
    expect(data.body.data.reservations).toHaveLength(1);
    expect(data.body.data.reservations[0].quantity).toBe(2);

    const all = await request(app).get('/api/v1/internal/organizers/report-data').set(secret);
    expect(all.body.data).toHaveLength(1);
    expect(all.body.data[0].events[0]).toMatchObject({ tickets: 2, occupancyPercent: 20 });
  });

  test('registrar un reporte lo guarda y notifica al organizador por correo', async () => {
    const org = await makeUser('organizer');
    const res = await request(app).post('/api/v1/internal/reports').set(secret).send({
      organizerId: org.user.id, key: 'reports/daily/x.csv', format: 'csv', filename: 'x.csv', size: 120, source: 'cron',
    });
    expect(res.status).toBe(201);
    expect(email.reportReady).toHaveBeenCalledTimes(1);
    const mine = await request(app).get('/api/v1/reports').set(authHeader(org));
    expect(mine.body.meta.total).toBe(1);
    expect(mine.body.data[0].source).toBe('cron');
  });

  test('recordatorios: solo eventos en las próximas 24h y sin duplicar aunque el cron se repita', async () => {
    const org = await makeUser('organizer');
    const [a, b] = await Promise.all([makeUser('attendee'), makeUser('attendee')]);
    const soon = await makeEvent(org, { date: new Date(Date.now() + 10 * 3600000) });
    const later = await makeEvent(org, { date: new Date(Date.now() + 5 * 86400000) });
    for (const u of [a, b]) {
      await Reservation.create({ user: u.user.id, event: soon.id, quantity: 1, totalPrice: 0, ticketCode: require('crypto').randomUUID() });
    }
    await Reservation.create({ user: a.user.id, event: later.id, quantity: 1, totalPrice: 0, ticketCode: require('crypto').randomUUID() });

    const first = await request(app).post('/api/v1/internal/cron/reminders').set(secret);
    expect(first.body.data).toEqual({ events: 1, sent: 2 });
    const second = await Promise.all([1, 2, 3].map(() => request(app).post('/api/v1/internal/cron/reminders').set(secret)));
    expect(second.every((r) => r.body.data.sent === 0)).toBe(true);
    expect(email.eventReminder).toHaveBeenCalledTimes(2);
  });

  test('generar un reporte sin Worker configurado responde 503 claro (no un 500)', async () => {
    const org = await makeUser('organizer');
    const ev = await makeEvent(org);
    const res = await request(app).post(`/api/v1/events/${ev.id}/reports`).set(authHeader(org)).send({ format: 'csv' });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('WORKER_NOT_CONFIGURED');
  });
});

describe('Errores y seguridad HTTP', () => {
  test('ruta inexistente y JSON inválido usan el formato de error estándar', async () => {
    const nf = await request(app).get('/api/v1/no-existe');
    expect(nf.status).toBe(404);
    expect(nf.body).toMatchObject({ success: false, error: { code: 'ROUTE_NOT_FOUND' } });
    const bad = await request(app).post('/api/v1/auth/login').set('Content-Type', 'application/json').send('{malo');
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('INVALID_JSON');
  });

  test('un id mal formado devuelve 400, no 500', async () => {
    const res = await request(app).get('/api/v1/events/123');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('Helmet agrega cabeceras de seguridad y CORS solo permite orígenes configurados', async () => {
    const res = await request(app).get('/health').set('Origin', 'http://localhost:3001');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:3001');
    const evil = await request(app).get('/health').set('Origin', 'https://evil.com');
    expect(evil.headers['access-control-allow-origin']).toBeUndefined();
  });

  test('operadores NoSQL en el body no se aceptan como credenciales', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({ email: { $ne: null }, password: { $ne: null } });
    expect(res.status).toBe(400);
  });

  test('la documentación OpenAPI está disponible', async () => {
    const res = await request(app).get('/openapi.json');
    expect(res.body.info.title).toBe('EventHub API');
    expect(Object.keys(res.body.paths).length).toBeGreaterThan(30);
    expect((await request(app).get('/docs/')).status).toBe(200);
  });
});
