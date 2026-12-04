const { app, request, connect, disconnect, clear, makeUser, authHeader, makeEvent, Reservation } = require('./helpers');
const Comment = require('../src/models/Comment');

beforeAll(() => connect('adminlists'));
afterAll(disconnect);
beforeEach(clear);

describe('Consultas globales del administrador (RF-03 / RF-09)', () => {
  test('lista eventos de todos los organizadores y estados, con filtros y paginación', async () => {
    const admin = await makeUser('administrator');
    const [o1, o2] = await Promise.all([makeUser('organizer'), makeUser('organizer')]);
    await makeEvent(o1, { name: 'Rock Fest' });
    await makeEvent(o1, { name: 'Borrador secreto', status: 'draft' });
    await makeEvent(o2, { name: 'Gala cancelada', status: 'cancelled' });
    const all = await request(app).get('/api/v1/admin/events').set(authHeader(admin));
    expect(all.body.meta.total).toBe(3);                              // incluye borrador y cancelado
    expect(all.body.data[0].organizer.name).toBeDefined();
    expect((await request(app).get('/api/v1/admin/events?status=draft').set(authHeader(admin))).body.meta.total).toBe(1);
    expect((await request(app).get(`/api/v1/admin/events?organizer=${o2.user.id}`).set(authHeader(admin))).body.meta.total).toBe(1);
    expect((await request(app).get('/api/v1/admin/events?q=rock').set(authHeader(admin))).body.data[0].name).toBe('Rock Fest');
    expect((await request(app).get('/api/v1/admin/events?limit=2&page=2').set(authHeader(admin))).body.data).toHaveLength(1);
  });

  test('lista reservaciones de todos los eventos con filtros', async () => {
    const admin = await makeUser('administrator');
    const org = await makeUser('organizer');
    const [a, b] = await Promise.all([makeUser('attendee'), makeUser('attendee')]);
    const e1 = await makeEvent(org); const e2 = await makeEvent(org);
    const r = await request(app).post('/api/v1/reservations').set(authHeader(a)).send({ eventId: e1.id, quantity: 2 });
    await request(app).post('/api/v1/reservations').set(authHeader(b)).send({ eventId: e2.id });
    await request(app).post(`/api/v1/reservations/${r.body.data.id}/cancel`).set(authHeader(a));
    const all = await request(app).get('/api/v1/admin/reservations').set(authHeader(admin));
    expect(all.body.meta.total).toBe(2);
    expect(all.body.data[0].user.email).toBeDefined();
    expect((await request(app).get('/api/v1/admin/reservations?status=cancelled').set(authHeader(admin))).body.meta.total).toBe(1);
    expect((await request(app).get(`/api/v1/admin/reservations?event=${e2.id}`).set(authHeader(admin))).body.meta.total).toBe(1);
  });

  test('lista comentarios para moderación, incluidos los ocultos', async () => {
    const admin = await makeUser('administrator');
    const org = await makeUser('organizer'); const att = await makeUser('attendee');
    const ev = await makeEvent(org);
    await Comment.create({ event: ev.id, user: att.user.id, rating: 1, text: 'ofensivo', hidden: true });
    const all = await request(app).get('/api/v1/admin/comments').set(authHeader(admin));
    expect(all.body.meta.total).toBe(1);
    expect(all.body.data[0]).toMatchObject({ hidden: true, event: { name: 'Concierto de prueba' } });
    expect((await request(app).get('/api/v1/admin/comments?hidden=false').set(authHeader(admin))).body.meta.total).toBe(0);
  });

  test('solo el administrador puede usar estos endpoints', async () => {
    for (const path of ['events', 'reservations', 'comments']) {
      expect((await request(app).get(`/api/v1/admin/${path}`)).status).toBe(401);
      for (const role of ['attendee', 'organizer']) {
        expect((await request(app).get(`/api/v1/admin/${path}`).set(authHeader(await makeUser(role)))).status).toBe(403);
      }
    }
  });
});
