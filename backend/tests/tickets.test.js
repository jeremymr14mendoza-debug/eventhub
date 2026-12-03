const { app, request, connect, disconnect, clear, makeUser, authHeader, makeEvent, Reservation } = require('./helpers');

beforeAll(() => connect('tickets'));
afterAll(disconnect);
beforeEach(clear);

async function setup() {
  const org = await makeUser('organizer');
  const att = await makeUser('attendee');
  const ev = await makeEvent(org);
  const r = await request(app).post('/api/v1/reservations').set(authHeader(att)).send({ eventId: ev.id, quantity: 2 });
  return { org, att, ev, reservation: r.body.data };
}

describe('Entradas digitales', () => {
  test('genera la entrada con QR (PNG), datos del evento y del asistente', async () => {
    const { att, reservation, ev } = await setup();
    const res = await request(app).get(`/api/v1/reservations/${reservation.id}/ticket`).set(authHeader(att));
    expect(res.status).toBe(200);
    expect(res.body.data.qr).toMatch(/^data:image\/png;base64,/);
    expect(res.body.data.verifyUrl).toContain(`/api/v1/tickets/verify/${reservation.ticketCode}`);
    expect(res.body.data.event.id).toBe(ev.id);
    expect(res.body.data.attendee.email).toBe(att.user.email);
    expect(res.body.data.quantity).toBe(2);
  });

  test('solo el dueño puede ver su entrada', async () => {
    const { reservation } = await setup();
    const other = await makeUser('attendee');
    expect((await request(app).get(`/api/v1/reservations/${reservation.id}/ticket`).set(authHeader(other))).status).toBe(404);
    expect((await request(app).get(`/api/v1/reservations/${reservation.id}/ticket`)).status).toBe(401);
  });

  test('la verificación pública informa la validez sin exponer el correo', async () => {
    const { reservation } = await setup();
    const res = await request(app).get(`/api/v1/tickets/verify/${reservation.ticketCode}`);
    expect(res.body.data.valid).toBe(true);
    expect(JSON.stringify(res.body)).not.toMatch(/@/);
    const bad = await request(app).get('/api/v1/tickets/verify/00000000-0000-4000-8000-000000000000');
    expect(bad.body.data).toMatchObject({ valid: false, reason: 'NOT_FOUND' });
    expect((await request(app).get('/api/v1/tickets/verify/no-es-uuid')).status).toBe(400);
  });
});

describe('Validación en puerta (una sola vez)', () => {
  const validate = (user, code) => request(app).post('/api/v1/tickets/validate').set(authHeader(user)).send({ code });

  test('la primera validación funciona y la segunda es rechazada', async () => {
    const { org, reservation } = await setup();
    expect((await validate(org, reservation.ticketCode)).status).toBe(200);
    const again = await validate(org, reservation.ticketCode);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('TICKET_ALREADY_USED');
    const verify = await request(app).get(`/api/v1/tickets/verify/${reservation.ticketCode}`);
    expect(verify.body.data).toMatchObject({ valid: false, reason: 'ALREADY_USED' });
  });

  test('validaciones simultáneas: solo una pasa (no hay doble ingreso)', async () => {
    const { org, reservation } = await setup();
    const results = await Promise.all(Array.from({ length: 8 }, () => validate(org, reservation.ticketCode)));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(7);
  });

  test('un organizer ajeno no valida entradas y el attendee tampoco', async () => {
    const { att, reservation } = await setup();
    const stranger = await makeUser('organizer');
    expect((await validate(stranger, reservation.ticketCode)).status).toBe(403);
    expect((await validate(att, reservation.ticketCode)).status).toBe(403);
  });

  test('una entrada cancelada o ya usada no se puede cancelar/validar', async () => {
    const { org, att, reservation } = await setup();
    await request(app).post(`/api/v1/reservations/${reservation.id}/cancel`).set(authHeader(att));
    expect((await validate(org, reservation.ticketCode)).body.error.code).toBe('TICKET_CANCELLED');

    const s2 = await setup();
    await validate(s2.org, s2.reservation.ticketCode);
    const cancel = await request(app).post(`/api/v1/reservations/${s2.reservation.id}/cancel`).set(authHeader(s2.att));
    expect(cancel.body.error.code).toBe('TICKET_USED');
    expect((await Reservation.findById(s2.reservation.id)).status).toBe('confirmed');
  });
});
