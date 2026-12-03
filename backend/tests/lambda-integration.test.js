// RC-02: demuestra la comunicación entre el backend y la Lambda (API Gateway + función serverless).
const http = require('http');
const { app, request, connect, disconnect, clear, makeUser, authHeader, makeEvent } = require('./helpers');

let fakeLambda; const received = [];
beforeAll(async () => {
  await connect('worker');
  fakeLambda = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      received.push({ url: req.url, secret: req.headers['x-internal-secret'], body: JSON.parse(body) });
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ key: 'reports/events/abc.csv', filename: 'reporte.csv', format: 'csv', size: 321 }));
    });
  });
  await new Promise((r) => fakeLambda.listen(0, '127.0.0.1', r));
  const env = require('../src/config/env');
  env.worker.url = `http://127.0.0.1:${fakeLambda.address().port}`;
});
afterAll(async () => { fakeLambda.close(); await disconnect(); });
beforeEach(clear);

test('el backend invoca al Worker con el secreto y guarda el reporte devuelto', async () => {
  const org = await makeUser('organizer');
  const ev = await makeEvent(org);
  const res = await request(app).post(`/api/v1/events/${ev.id}/reports`).set(authHeader(org)).send({ format: 'csv' });
  expect(res.status).toBe(201);
  expect(res.body.data).toMatchObject({ format: 'csv', filename: 'reporte.csv', size: 321, source: 'manual' });
  expect(received[0]).toMatchObject({ url: '/reports', secret: 'internal-test-secret', body: { eventId: ev.id, format: 'csv' } });
  const list = await request(app).get('/api/v1/reports').set(authHeader(org));
  expect(list.body.meta.total).toBe(1);
});

test('un organizer no puede pedir reportes de eventos ajenos', async () => {
  const owner = await makeUser('organizer');
  const intruder = await makeUser('organizer');
  const ev = await makeEvent(owner);
  const before = received.length;
  const res = await request(app).post(`/api/v1/events/${ev.id}/reports`).set(authHeader(intruder)).send({ format: 'pdf' });
  expect(res.status).toBe(403);
  expect(received.length).toBe(before); // ni siquiera se llamó al Worker
});
