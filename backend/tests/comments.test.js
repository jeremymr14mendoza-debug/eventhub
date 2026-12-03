const { app, request, connect, disconnect, clear, makeUser, authHeader, makeEvent, Reservation, Event } = require('./helpers');

beforeAll(() => connect('comments'));
afterAll(disconnect);
beforeEach(clear);

// Evento que ya inició + reservación confirmada (insertada directo, porque la API no reserva eventos pasados).
async function startedEventWith(...attendees) {
  const org = await makeUser('organizer');
  const ev = await makeEvent(org, { date: new Date(Date.now() - 3600000) });
  for (const a of attendees) {
    await Reservation.create({ user: a.user.id, event: ev.id, quantity: 1, totalPrice: 0, ticketCode: require('crypto').randomUUID() });
  }
  return { org, ev };
}
const post = (u, id, data) => request(app).post(`/api/v1/events/${id}/comments`).set(authHeader(u)).send(data);

describe('Comentarios y calificaciones', () => {
  test('con reservación y evento iniciado se puede calificar; el promedio se recalcula', async () => {
    const [a, b] = await Promise.all([makeUser('attendee'), makeUser('attendee')]);
    const { ev } = await startedEventWith(a, b);
    expect((await post(a, ev.id, { rating: 5, text: 'Excelente' })).status).toBe(201);
    expect((await post(b, ev.id, { rating: 2 })).status).toBe(201);
    const fresh = await Event.findById(ev.id);
    expect(fresh.ratingAvg).toBe(3.5);
    expect(fresh.ratingCount).toBe(2);
    const list = await request(app).get(`/api/v1/events/${ev.id}/comments`);
    expect(list.body.meta.total).toBe(2);
    expect(list.body.data[0].user.name).toBeDefined();
  });

  test('sin reservación NO se puede calificar', async () => {
    const stranger = await makeUser('attendee');
    const { ev } = await startedEventWith();
    const res = await post(stranger, ev.id, { rating: 5 });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('NO_RESERVATION');
  });

  test('antes de que el evento inicie no se puede calificar', async () => {
    const org = await makeUser('organizer');
    const att = await makeUser('attendee');
    const ev = await makeEvent(org);
    await request(app).post('/api/v1/reservations').set(authHeader(att)).send({ eventId: ev.id });
    expect((await post(att, ev.id, { rating: 4 })).body.error.code).toBe('EVENT_NOT_STARTED');
  });

  test('una sola reseña por usuario; puede editar y eliminar la suya pero no la ajena', async () => {
    const [a, b] = await Promise.all([makeUser('attendee'), makeUser('attendee')]);
    const { ev } = await startedEventWith(a, b);
    const c = await post(a, ev.id, { rating: 3 });
    expect((await post(a, ev.id, { rating: 4 })).body.error.code).toBe('ALREADY_REVIEWED');

    const upd = await request(app).put(`/api/v1/comments/${c.body.data.id}`).set(authHeader(a)).send({ rating: 5, text: 'Mejoró' });
    expect(upd.body.data.rating).toBe(5);
    expect((await Event.findById(ev.id)).ratingAvg).toBe(5);

    expect((await request(app).put(`/api/v1/comments/${c.body.data.id}`).set(authHeader(b)).send({ rating: 1 })).status).toBe(404);
    expect((await request(app).delete(`/api/v1/comments/${c.body.data.id}`).set(authHeader(b))).status).toBe(404);
    expect((await request(app).delete(`/api/v1/comments/${c.body.data.id}`).set(authHeader(a))).status).toBe(200);
    expect((await Event.findById(ev.id)).ratingCount).toBe(0);
  });

  test('la calificación debe estar entre 1 y 5', async () => {
    const a = await makeUser('attendee');
    const { ev } = await startedEventWith(a);
    expect((await post(a, ev.id, { rating: 6 })).status).toBe(400);
    expect((await post(a, ev.id, { rating: 0 })).status).toBe(400);
  });

  test('el admin modera: oculta (sale del listado y del promedio) y elimina', async () => {
    const a = await makeUser('attendee');
    const admin = await makeUser('administrator');
    const { ev } = await startedEventWith(a);
    const c = await post(a, ev.id, { rating: 1, text: 'Contenido ofensivo' });

    expect((await request(app).patch(`/api/v1/comments/${c.body.data.id}/moderate`).set(authHeader(a)).send({ hidden: true })).status).toBe(403);
    const hide = await request(app).patch(`/api/v1/comments/${c.body.data.id}/moderate`).set(authHeader(admin)).send({ hidden: true });
    expect(hide.body.data.hidden).toBe(true);
    expect((await request(app).get(`/api/v1/events/${ev.id}/comments`)).body.meta.total).toBe(0);
    expect((await request(app).get(`/api/v1/events/${ev.id}/comments`).set(authHeader(admin))).body.meta.total).toBe(1);
    expect((await Event.findById(ev.id)).ratingCount).toBe(0);
    expect((await request(app).delete(`/api/v1/comments/${c.body.data.id}`).set(authHeader(admin))).status).toBe(200);
  });
});
