const { app, request, connect, disconnect, clear, makeUser, authHeader, makeEvent, Event, Reservation } = require('./helpers');

beforeAll(() => connect('reservations'));
afterAll(disconnect);
beforeEach(clear);

const reserve = (user, eventId, quantity = 1) =>
  request(app).post('/api/v1/reservations').set(authHeader(user)).send({ eventId, quantity });

describe('Reservaciones: reglas de negocio', () => {
  test('reserva, descuenta cupos y genera la entrada', async () => {
    const org = await makeUser('organizer');
    const att = await makeUser('attendee');
    const ev = await makeEvent(org, { capacity: 10, price: 2500 });
    const res = await reserve(att, ev.id, 2);
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ quantity: 2, totalPrice: 5000, status: 'confirmed' });
    expect(res.body.data.ticketCode).toMatch(/^[0-9a-f-]{36}$/);
    expect((await Event.findById(ev.id)).availableSpots).toBe(8);
  });

  test('valida evento inexistente, no publicado, finalizado y cancelado', async () => {
    const org = await makeUser('organizer');
    const att = await makeUser('attendee');
    expect((await reserve(att, '64b000000000000000000000')).body.error.code).toBe('EVENT_NOT_FOUND');
    const draft = await makeEvent(org, { status: 'draft' });
    expect((await reserve(att, draft.id)).body.error.code).toBe('EVENT_NOT_PUBLISHED');
    const cancelled = await makeEvent(org, { status: 'cancelled' });
    expect((await reserve(att, cancelled.id)).body.error.code).toBe('EVENT_NOT_PUBLISHED');
    const past = await makeEvent(org, { date: new Date(Date.now() - 3600000) });
    expect((await reserve(att, past.id)).body.error.code).toBe('EVENT_FINISHED');
  });

  test('no excede la capacidad ni el máximo por reservación', async () => {
    const org = await makeUser('organizer');
    const att = await makeUser('attendee');
    const ev = await makeEvent(org, { capacity: 3 });
    expect((await reserve(att, ev.id, 4)).body.error.code).toBe('NOT_ENOUGH_SPOTS');
    expect((await reserve(att, ev.id, 5)).body.error.code).toBe('QUANTITY_EXCEEDED');
    expect((await Event.findById(ev.id)).availableSpots).toBe(3);
  });

  test('un usuario no puede reservar dos veces el mismo evento ni el suyo', async () => {
    const org = await makeUser('organizer');
    const att = await makeUser('attendee');
    const ev = await makeEvent(org);
    expect((await reserve(att, ev.id)).status).toBe(201);
    expect((await reserve(att, ev.id)).body.error.code).toBe('ALREADY_RESERVED');
    expect((await Event.findById(ev.id)).availableSpots).toBe(9);
    expect((await reserve(org, ev.id)).status).toBe(403); // organizer no tiene rol attendee
  });

  test('solo el rol attendee reserva', async () => {
    const org = await makeUser('organizer');
    const ev = await makeEvent(org);
    expect((await reserve(await makeUser('administrator'), ev.id)).status).toBe(403);
    expect((await request(app).post('/api/v1/reservations').send({ eventId: ev.id })).status).toBe(401);
  });
});

describe('Concurrencia: sin sobreventa', () => {
  test('20 usuarios compiten por 5 cupos: exactamente 5 ganan', async () => {
    const org = await makeUser('organizer');
    const ev = await makeEvent(org, { capacity: 5 });
    const users = await Promise.all(Array.from({ length: 20 }, () => makeUser('attendee')));

    const results = await Promise.all(users.map((u) => reserve(u, ev.id, 1)));
    const ok = results.filter((r) => r.status === 201);
    const rejected = results.filter((r) => r.status === 409);

    expect(ok).toHaveLength(5);
    expect(rejected).toHaveLength(15);
    expect(rejected.every((r) => r.body.error.code === 'NOT_ENOUGH_SPOTS')).toBe(true);
    const fresh = await Event.findById(ev.id);
    expect(fresh.availableSpots).toBe(0);
    expect(await Reservation.countDocuments({ event: ev.id, status: 'confirmed' })).toBe(5);
  });

  test('dos usuarios por el último cupo: solo uno lo obtiene (repetido 10 veces)', async () => {
    const org = await makeUser('organizer');
    const [a, b] = await Promise.all([makeUser('attendee'), makeUser('attendee')]);
    for (let i = 0; i < 10; i += 1) {
      const ev = await makeEvent(org, { capacity: 1 });
      const [r1, r2] = await Promise.all([reserve(a, ev.id), reserve(b, ev.id)]);
      expect([r1.status, r2.status].sort()).toEqual([201, 409]);
      expect((await Event.findById(ev.id)).availableSpots).toBe(0);
    }
  });

  test('doble clic del mismo usuario (requests simultáneos): una sola reservación y cupos consistentes', async () => {
    const org = await makeUser('organizer');
    const att = await makeUser('attendee');
    const ev = await makeEvent(org, { capacity: 10 });
    const results = await Promise.all(Array.from({ length: 6 }, () => reserve(att, ev.id, 2)));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(await Reservation.countDocuments({ event: ev.id, status: 'confirmed' })).toBe(1);
    expect((await Event.findById(ev.id)).availableSpots).toBe(8); // los cupos de las rechazadas se devolvieron
  });

  test('cancelar libera exactamente los cupos, una sola vez, aun con cancelaciones simultáneas', async () => {
    const org = await makeUser('organizer');
    const att = await makeUser('attendee');
    const ev = await makeEvent(org, { capacity: 10 });
    const r = await reserve(att, ev.id, 3);
    const cancels = await Promise.all(Array.from({ length: 4 }, () =>
      request(app).post(`/api/v1/reservations/${r.body.data.id}/cancel`).set(authHeader(att))));
    expect(cancels.filter((c) => c.status === 200)).toHaveLength(1);
    expect((await Event.findById(ev.id)).availableSpots).toBe(10);
  });
});

describe('Cancelación', () => {
  test('permite cancelar con anticipación y vuelve a habilitar la reserva', async () => {
    const org = await makeUser('organizer');
    const att = await makeUser('attendee');
    const ev = await makeEvent(org);
    const r = await reserve(att, ev.id, 2);
    const c = await request(app).post(`/api/v1/reservations/${r.body.data.id}/cancel`).set(authHeader(att));
    expect(c.status).toBe(200);
    expect(c.body.data.status).toBe('cancelled');
    expect((await reserve(att, ev.id)).status).toBe(201); // el índice parcial permite reservar de nuevo
  });

  test('no permite cancelar dentro de las 24h previas', async () => {
    const org = await makeUser('organizer');
    const att = await makeUser('attendee');
    const ev = await makeEvent(org, { date: new Date(Date.now() + 5 * 3600000) });
    const r = await reserve(att, ev.id);
    const c = await request(app).post(`/api/v1/reservations/${r.body.data.id}/cancel`).set(authHeader(att));
    expect(c.status).toBe(409);
    expect(c.body.error.code).toBe('CANCEL_WINDOW_CLOSED');
  });

  test('no se puede cancelar la reservación de otro usuario', async () => {
    const org = await makeUser('organizer');
    const [owner, other] = await Promise.all([makeUser('attendee'), makeUser('attendee')]);
    const ev = await makeEvent(org);
    const r = await reserve(owner, ev.id);
    expect((await request(app).post(`/api/v1/reservations/${r.body.data.id}/cancel`).set(authHeader(other))).status).toBe(404);
  });

  test('cancelar el evento cancela todas las reservaciones', async () => {
    const org = await makeUser('organizer');
    const ev = await makeEvent(org);
    await reserve(await makeUser('attendee'), ev.id);
    await reserve(await makeUser('attendee'), ev.id);
    const res = await request(app).post(`/api/v1/events/${ev.id}/cancel`).set(authHeader(org));
    expect(res.body.data.status).toBe('cancelled');
    expect(await Reservation.countDocuments({ event: ev.id, status: 'confirmed' })).toBe(0);
    expect(await Reservation.countDocuments({ event: ev.id, status: 'cancelled' })).toBe(2);
  });

  test('historial: cada usuario ve solo lo suyo, paginado', async () => {
    const org = await makeUser('organizer');
    const [a, b] = await Promise.all([makeUser('attendee'), makeUser('attendee')]);
    for (let i = 0; i < 3; i += 1) await reserve(a, (await makeEvent(org)).id);
    await reserve(b, (await makeEvent(org)).id);
    const res = await request(app).get('/api/v1/reservations/mine?limit=2').set(authHeader(a));
    expect(res.body.meta.total).toBe(3);
    expect(res.body.data).toHaveLength(2);
  });
});
