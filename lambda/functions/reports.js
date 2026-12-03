// RC-01 / RC-02: función serverless expuesta por API Gateway (HTTP API).
// Flujo: recibe solicitud -> pide datos al backend -> genera CSV/PDF -> guarda en S3 -> retorna la llave.
import { randomUUID } from 'node:crypto';
import { eventReportRows, toCsv } from './csv.js';
import { rowsToPdf } from './pdf.js';
import { json, makeBackend, putObject, secretMatches, slug } from './common.js';

// Genera el documento y lo sube a S3 (también lo reutiliza la función del cron diario).
export async function buildAndStore({ put, bucket, rows, title, format, keyPrefix, baseName }) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `${baseName}-${stamp}.${format}`;
  const key = `${keyPrefix}/${randomUUID()}-${filename}`;
  const body = format === 'pdf' ? Buffer.from(await rowsToPdf(title, rows)) : toCsv(rows);
  await put(bucket, key, body, format === 'pdf' ? 'application/pdf' : 'text/csv; charset=utf-8');
  return { key, filename, format, size: Buffer.byteLength(body) };
}

export function makeHandler(deps) {
  return async function handler(event) {
    const method = event.requestContext?.http?.method;
    const path = event.rawPath || '';
    if (method === 'GET' && path.endsWith('/health')) return json(200, { status: 'ok', service: 'eventhub-reports' });
    if (method !== 'POST' || !path.endsWith('/reports')) return json(404, { error: 'No encontrado' });

    // Los headers en HTTP API (payload v2) llegan en minúsculas.
    if (!secretMatches(event.headers?.['x-internal-secret'], deps.secret)) return json(401, { error: 'No autorizado' });

    let payload = {};
    try {
      const raw = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString() : event.body || '{}';
      payload = JSON.parse(raw);
    } catch { return json(400, { error: 'JSON inválido' }); }

    const { eventId, format = 'csv' } = payload;
    if (!/^[0-9a-fA-F]{24}$/.test(eventId || '')) return json(400, { error: 'eventId inválido' });
    if (!['csv', 'pdf'].includes(format)) return json(400, { error: 'format debe ser csv o pdf' });

    try {
      const data = await deps.backend(`/internal/events/${eventId}/report-data`);
      const out = await buildAndStore({
        put: deps.put, bucket: deps.bucket, rows: eventReportRows(data), title: `Reporte: ${data.event.name}`,
        format, keyPrefix: 'reports/events', baseName: `evento-${slug(data.event.name)}`,
      });
      return json(201, out);
    } catch (err) {
      console.error('Error generando reporte:', err.message);
      return json(502, { error: 'No se pudo generar el reporte' });
    }
  };
}

const env = process.env;
export const handler = makeHandler({
  secret: env.INTERNAL_SECRET, bucket: env.BUCKET, put: putObject,
  backend: makeBackend({ url: env.BACKEND_URL, secret: env.INTERNAL_SECRET }),
});
