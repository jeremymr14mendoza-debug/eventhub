import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { makeHandler } from '../functions/reports.js';
import { makeDaily } from '../functions/daily.js';
import { makeReminders } from '../functions/reminders.js';
import { toCsv } from '../functions/csv.js';
import { makeBackend } from '../functions/common.js';

const stored = new Map();
const calls = [];
const put = async (bucket, key, body, contentType) => { stored.set(key, { bucket, body, contentType }); };

const eventData = {
  event: { id: 'a'.repeat(24), name: 'Festival "Jazz" ñandú', date: new Date().toISOString(), location: 'San Carlos', status: 'published', capacity: 10, availableSpots: 7, price: 1000, ratingAvg: 4.5 },
  organizer: { id: 'o1', name: 'Org' },
  reservations: [
    { attendee: '=cmd|calc', email: 'a@x.com', quantity: 2, totalPrice: 2000, status: 'confirmed', ticketCode: 'c1', used: false, createdAt: new Date().toISOString() },
    { attendee: 'Luis, Pérez', email: 'l@x.com', quantity: 1, totalPrice: 1000, status: 'confirmed', ticketCode: 'c2', used: true, createdAt: new Date().toISOString() },
  ],
};
const organizers = [{ organizer: { id: 'o1', name: 'Org Uno' }, events: [{ id: 'e1', name: 'Ev', date: new Date().toISOString(), capacity: 10, availableSpots: 5, reservations: 3, tickets: 5, revenue: 5000, occupancyPercent: 50 }] }];

const fakeFetch = async (url, init = {}) => {
  calls.push({ url, method: init.method || 'GET', secret: init.headers?.['x-internal-secret'], body: init.body });
  const data = url.includes('/events/') ? eventData : url.includes('/organizers/') ? organizers : url.includes('reminders') ? { sent: 2, events: 1 } : { id: 'r1' };
  return new Response(JSON.stringify({ success: true, data }), { status: 200 });
};
const backend = makeBackend({ url: 'http://backend.test', secret: 's3cret', fetchFn: fakeFetch });
const handler = makeHandler({ secret: 's3cret', bucket: 'bkt', put, backend });

const req = (body, { secret = 's3cret', method = 'POST', path = '/reports', raw } = {}) => ({
  rawPath: path, requestContext: { http: { method } }, headers: secret ? { 'x-internal-secret': secret } : {}, body: raw ?? JSON.stringify(body),
});

beforeEach(() => { stored.clear(); calls.length = 0; });

test('rechaza solicitudes sin secreto o con secreto incorrecto', async () => {
  assert.equal((await handler(req({ eventId: 'a'.repeat(24) }, { secret: 'malo' }))).statusCode, 401);
  assert.equal((await handler(req({ eventId: 'a'.repeat(24) }, { secret: null }))).statusCode, 401);
  assert.equal(stored.size, 0);
});

test('valida JSON, eventId y formato', async () => {
  assert.equal((await handler(req(null, { raw: '{malo' }))).statusCode, 400);
  assert.equal((await handler(req({ eventId: 'x' }))).statusCode, 400);
  assert.equal((await handler(req({ eventId: 'a'.repeat(24), format: 'xls' }))).statusCode, 400);
});

test('genera un CSV, lo guarda en S3 y devuelve la llave', async () => {
  const res = await handler(req({ eventId: 'a'.repeat(24), format: 'csv' }));
  assert.equal(res.statusCode, 201);
  const out = JSON.parse(res.body);
  assert.match(out.key, /^reports\/events\/.+\.csv$/);
  const file = stored.get(out.key);
  assert.equal(file.bucket, 'bkt');
  assert.equal(file.contentType, 'text/csv; charset=utf-8');
  assert.match(file.body, /Reservaciones confirmadas,2/);
  assert.match(file.body, /"Festival ""Jazz"" ñandú"/);   // comillas escapadas
  assert.match(file.body, /'=cmd\|calc/);                  // inyección de fórmulas neutralizada
  assert.equal(calls[0].secret, 's3cret');                 // la Lambda se autentica ante el backend
  assert.equal(out.size, Buffer.byteLength(file.body));
});

test('genera un PDF válido y lo guarda en S3', async () => {
  const out = JSON.parse((await handler(req({ eventId: 'a'.repeat(24), format: 'pdf' }))).body);
  const pdf = stored.get(out.key);
  assert.equal(pdf.body.subarray(0, 5).toString(), '%PDF-');
  assert.equal(pdf.contentType, 'application/pdf');
  assert.equal(out.size, pdf.body.length);
});

test('si el backend falla responde 502 sin filtrar detalles', async () => {
  const bad = makeHandler({ secret: 's3cret', bucket: 'b', put, backend: async () => { throw new Error('interno secreto'); } });
  const res = await bad(req({ eventId: 'a'.repeat(24) }));
  assert.equal(res.statusCode, 502);
  assert.doesNotMatch(res.body, /secreto/);
});

test('cron diario: un reporte por organizador, guardado en S3 y registrado en el backend', async () => {
  const results = await makeDaily({ bucket: 'bkt', put, backend })();
  assert.equal(results.length, 1);
  assert.equal(results[0].ok, true);
  const register = calls.find((c) => c.url.endsWith('/internal/reports'));
  const sent = JSON.parse(register.body);
  assert.equal(sent.organizerId, 'o1');
  assert.equal(sent.source, 'cron');
  assert.match(sent.key, /^reports\/daily\/o1\//);
  assert.equal(stored.size, 1);
});

test('cron diario: el fallo con un organizador no detiene a los demás', async () => {
  const two = [...organizers, { organizer: { id: 'o2', name: 'Dos' }, events: [] }];
  const flaky = async (path, init) => {
    if (path === '/internal/organizers/report-data') return two;
    if (JSON.parse(init.body).organizerId === 'o1') throw new Error('boom');
    return { id: 'r' };
  };
  const results = await makeDaily({ bucket: 'b', put, backend: flaky })();
  assert.deepEqual(results.map((r) => r.ok), [false, true]);
});

test('cron de recordatorios llama al endpoint interno', async () => {
  const out = await makeReminders({ backend })();
  assert.equal(out.sent, 2);
  assert.ok(calls.some((c) => c.url.endsWith('/internal/cron/reminders') && c.method === 'POST'));
});

test('health y rutas desconocidas', async () => {
  assert.equal((await handler(req(null, { method: 'GET', path: '/health' }))).statusCode, 200);
  assert.equal((await handler(req(null, { method: 'GET', path: '/otra' }))).statusCode, 404);
});

test('toCsv escapa comas, comillas y saltos de línea', () => {
  assert.equal(toCsv([['a,b', 'c"d', 'e\nf']]), '\uFEFF"a,b","c""d","e\nf"\r\n');
});
