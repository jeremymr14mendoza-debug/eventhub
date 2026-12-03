const { app, request, connect, disconnect, clear, makeUser, authHeader, makeCategory, makeEvent, futureISO, Event } = require('./helpers');

beforeAll(() => connect('events'));
afterAll(disconnect);
beforeEach(clear);

const body = (category, extra = {}) => ({
  name: 'Festival de Jazz', description: 'Una noche de jazz en vivo en el centro', category,
  location: 'San Carlos', date: futureISO(10), capacity: 50, price: 5000, ...extra,
});

describe('CRUD de eventos y autorización', () => {
  test('un organizer crea un borrador, lo edita y lo publica', async () => {
    const org = await makeUser('organizer');
    const cat = await makeCategory('Jazz');
    const created = await request(app).post('/api/v1/events').set(authHeader(org)).send(body(cat.id));
    expect(created.status).toBe(201);
    expect(created.body.data.status).toBe('draft');
    expect(created.body.data.availableSpots).toBe(50);
    const id = created.body.data.id;

    // un borrador no aparece en el listado público
    expect((await request(app).get('/api/v1/events')).body.data).toHaveLength(0);
    // ni es visible para anónimos
    expect((await request(app).get(`/api/v1/events/${id}`)).status).toBe(404);
    expect((await request(app).get(`/api/v1/events/${id}`).set(authHeader(org))).status).toBe(200);

    const upd = await request(app).put(`/api/v1/events/${id}`).set(authHeader(org)).send({ name: 'Festival de Jazz 2027' });
    expect(upd.body.data.name).toBe('Festival de Jazz 2027');

    expect((await request(app).post(`/api/v1/events/${id}/publish`).set(authHeader(org))).status).toBe(200);
    expect((await request(app).get('/api/v1/events')).body.data).toHaveLength(1);
  });

  test('un attendee NO puede crear eventos (403) y sin token es 401', async () => {
    const att = await makeUser('attendee');
    const cat = await makeCategory();
    expect((await request(app).post('/api/v1/events').set(authHeader(att)).send(body(cat.id))).status).toBe(403);
    expect((await request(app).post('/api/v1/events').send(body(cat.id))).status).toBe(401);
  });

  test('un organizer NO puede editar, publicar ni cancelar eventos de otro (propiedad)', async () => {
    const owner = await makeUser('organizer');
    const intruder = await makeUser('organizer');
    const ev = await makeEvent(owner, { status: 'draft' });
    for (const [method, path, data] of [
      ['put', `/api/v1/events/${ev.id}`, { name: 'Hackeado' }],
      ['post', `/api/v1/events/${ev.id}/publish`],
      ['post', `/api/v1/events/${ev.id}/cancel`],
      ['get', `/api/v1/events/${ev.id}/reservations`],
    ]) {
      const res = await request(app)[method](path).set(authHeader(intruder)).send(data);
      expect(res.status).toBe(403);
    }
    expect((await Event.findById(ev.id)).name).toBe('Concierto de prueba');
    // el admin sí puede
    const admin = await makeUser('administrator');
    expect((await request(app).post(`/api/v1/events/${ev.id}/publish`).set(authHeader(admin))).status).toBe(200);
  });

  test('valida fecha pasada, capacidad y categoría inexistente', async () => {
    const org = await makeUser('organizer');
    const cat = await makeCategory();
    const past = await request(app).post('/api/v1/events').set(authHeader(org)).send(body(cat.id, { date: '2020-01-01T00:00:00Z' }));
    expect(past.body.error.code).toBe('INVALID_DATE');
    expect((await request(app).post('/api/v1/events').set(authHeader(org)).send(body(cat.id, { capacity: 0 }))).status).toBe(400);
    const fake = await request(app).post('/api/v1/events').set(authHeader(org)).send(body('64b000000000000000000000'));
    expect(fake.body.error.code).toBe('CATEGORY_NOT_FOUND');
  });

  test('editar la capacidad recalcula los cupos y no permite bajar de lo reservado', async () => {
    const org = await makeUser('organizer');
    const ev = await makeEvent(org, { capacity: 10, availableSpots: 6 }); // 4 reservados
    const up = await request(app).put(`/api/v1/events/${ev.id}`).set(authHeader(org)).send({ capacity: 20 });
    expect(up.body.data.capacity).toBe(20);
    expect(up.body.data.availableSpots).toBe(16);
    const down = await request(app).put(`/api/v1/events/${ev.id}`).set(authHeader(org)).send({ capacity: 3 });
    expect(down.status).toBe(409);
    expect(down.body.error.code).toBe('CAPACITY_BELOW_RESERVED');
  });

  test('una descripción que empieza con $ se guarda literal (no como campo)', async () => {
    const org = await makeUser('organizer');
    const ev = await makeEvent(org);
    const res = await request(app).put(`/api/v1/events/${ev.id}`).set(authHeader(org)).send({ description: '$capacity entrada general' });
    expect(res.body.data.description).toBe('$capacity entrada general');
  });
});

describe('Búsqueda, filtros y paginación', () => {
  test('filtra por categoría, ubicación, precio y texto; pagina y ordena', async () => {
    const org = await makeUser('organizer');
    const rock = await makeCategory('Rock');
    const tech = await makeCategory('Tech');
    await makeEvent(org, { name: 'Rock en el Parque', category: rock.id, location: 'Alajuela', price: 0, date: new Date(Date.now() + 2 * 86400000) });
    await makeEvent(org, { name: 'Conferencia de Node', category: tech.id, location: 'San José', price: 20000, date: new Date(Date.now() + 5 * 86400000) });
    await makeEvent(org, { name: 'Taller de Mongo', category: tech.id, location: 'San José', price: 10000, date: new Date(Date.now() + 9 * 86400000) });
    await makeEvent(org, { name: 'Evento en borrador', status: 'draft' });
    await makeEvent(org, { name: 'Evento pasado', date: new Date(Date.now() - 86400000) });

    const get = (qs) => request(app).get(`/api/v1/events?${qs}`);
    expect((await get('')).body.meta.total).toBe(3);
    expect((await get(`category=${tech.id}`)).body.meta.total).toBe(2);
    expect((await get('location=alajuela')).body.data[0].name).toBe('Rock en el Parque');
    expect((await get('free=true')).body.meta.total).toBe(1);
    expect((await get('minPrice=15000')).body.data[0].name).toBe('Conferencia de Node');
    expect((await get('q=Mongo')).body.data[0].name).toBe('Taller de Mongo');

    const page = await get('limit=2&page=2&sort=date');
    expect(page.body.data).toHaveLength(1);
    expect(page.body.meta).toMatchObject({ total: 3, page: 2, limit: 2, totalPages: 2 });
    expect((await get('sort=-price')).body.data[0].price).toBe(20000);
  });

  test('rechaza parámetros inválidos con formato de error consistente', async () => {
    const res = await request(app).get('/api/v1/events?limit=9999&category=nope');
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ success: false, error: { code: 'VALIDATION_ERROR' } });
    expect(res.body.error.details.length).toBeGreaterThan(0);
  });

  test('"mis eventos" solo devuelve los del organizer autenticado', async () => {
    const a = await makeUser('organizer');
    const b = await makeUser('organizer');
    await makeEvent(a); await makeEvent(a, { status: 'draft' }); await makeEvent(b);
    const res = await request(app).get('/api/v1/events/mine').set(authHeader(a));
    expect(res.body.meta.total).toBe(2);
  });
});

describe('Categorías (solo admin)', () => {
  test('el admin las administra; otros roles no', async () => {
    const admin = await makeUser('administrator');
    const org = await makeUser('organizer');
    expect((await request(app).post('/api/v1/categories').set(authHeader(org)).send({ name: 'Cine' })).status).toBe(403);
    const created = await request(app).post('/api/v1/categories').set(authHeader(admin)).send({ name: 'Cine y TV' });
    expect(created.body.data.slug).toBe('cine-y-tv');
    expect((await request(app).post('/api/v1/categories').set(authHeader(admin)).send({ name: 'Cine y TV' })).status).toBe(409);
    expect((await request(app).get('/api/v1/categories')).body.data).toHaveLength(1);
    const ev = await makeEvent(org, { category: created.body.data.id });
    expect((await request(app).delete(`/api/v1/categories/${created.body.data.id}`).set(authHeader(admin))).body.error.code).toBe('CATEGORY_IN_USE');
    await Event.deleteOne({ _id: ev.id });
    expect((await request(app).delete(`/api/v1/categories/${created.body.data.id}`).set(authHeader(admin))).status).toBe(200);
  });
});
