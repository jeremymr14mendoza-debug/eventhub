const { app, request } = require('./helpers');
const av = require('../src/validators/authValidators');
const ev = require('../src/validators/eventValidators');
const ov = require('../src/validators/otherValidators');
const validate = require('../src/middlewares/validate');

describe('Esquemas Zod', () => {
  const ok = (schema, data) => schema.safeParse(data).success;

  test('registro: correo, contraseña fuerte y rol permitido', () => {
    const base = { name: 'Ana', email: 'ANA@Test.com', password: 'Password1' };
    expect(av.register.body.parse(base).email).toBe('ana@test.com');   // normaliza a minúsculas
    for (const bad of [
      { ...base, email: 'no-es-correo' }, { ...base, password: 'corta1A' }, { ...base, password: 'sinmayuscula1' },
      { ...base, password: 'SINMINUSCULA1' }, { ...base, password: 'SinNumeros' }, { ...base, name: 'A' }, { ...base, role: 'administrator' },
    ]) expect(ok(av.register.body, bad)).toBe(false);
  });

  test('login rechaza objetos (inyección NoSQL)', () => {
    expect(ok(av.login.body, { email: { $ne: null }, password: { $ne: null } })).toBe(false);
  });

  test('evento: campos obligatorios, capacidad y precio', () => {
    const base = { name: 'Concierto', description: 'Descripción suficientemente larga', category: 'a'.repeat(24), location: 'San José', date: '2030-01-01T10:00:00Z', capacity: 10 };
    expect(ok(ev.create.body, base)).toBe(true);
    expect(ev.create.body.parse(base).price).toBe(0);                  // precio por defecto: gratis
    for (const bad of [{ ...base, capacity: 0 }, { ...base, capacity: 1.5 }, { ...base, price: -1 }, { ...base, category: '123' }, { ...base, name: 'ab' }, { ...base, date: 'ayer' }]) {
      expect(ok(ev.create.body, bad)).toBe(false);
    }
  });

  test('filtros de búsqueda: límites de paginación y orden permitido', () => {
    expect(ok(ev.list.query, { page: '2', limit: '10', sort: 'price' })).toBe(true);
    expect(ok(ev.list.query, { limit: '500' })).toBe(false);
    expect(ok(ev.list.query, { sort: 'cualquiera' })).toBe(false);
  });

  test('reservación y comentarios', () => {
    expect(ov.reserve.body.parse({ eventId: 'a'.repeat(24) }).quantity).toBe(1);
    expect(ok(ov.reserve.body, { eventId: 'xyz' })).toBe(false);
    expect(ok(ov.commentCreate.body, { rating: 6 })).toBe(false);
    expect(ok(ov.commentCreate.body, { rating: 5, text: 'x'.repeat(1001) })).toBe(false);
    expect(ok(ov.ticketCode.params, { code: 'no-uuid' })).toBe(false);
  });
});

describe('Middleware validate (unitaria)', () => {
  test('acumula errores de params y body con su campo', () => {
    const next = jest.fn();
    validate({ ...ev.create, params: ov.ticketCode.params })({ params: { code: 'x' }, body: {}, query: {} }, {}, next);
    const err = next.mock.calls[0][0];
    expect(err.code).toBe('VALIDATION_ERROR');
    expect(err.details.map((d) => d.field)).toEqual(expect.arrayContaining(['params.code', 'body.name']));
  });
  test('deja pasar datos válidos y aplica los valores por defecto', () => {
    const next = jest.fn(); const req = { body: { eventId: 'a'.repeat(24) } };
    validate(ov.reserve)(req, {}, next);
    expect(next).toHaveBeenCalledWith();
    expect(req.body.quantity).toBe(1);
  });
});

describe('Validaciones a nivel de endpoint', () => {
  test('rechazan datos inválidos con 400 y formato estándar', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({ name: 'A', email: 'x', password: '1' });
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d) => d.field)).toEqual(expect.arrayContaining(['body.name', 'body.email', 'body.password']));
  });
  test('un id con formato inválido no llega a la base de datos', async () => {
    expect((await request(app).get('/api/v1/events/abc')).status).toBe(400);
    expect((await request(app).get('/api/v1/tickets/verify/abc')).status).toBe(400);
  });
});
