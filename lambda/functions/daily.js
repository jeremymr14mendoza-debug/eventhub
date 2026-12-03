// RC-04: tarea programada (EventBridge Scheduler, todos los días 11:00 PM hora de Costa Rica).
// Un reporte por organizador -> S3 -> el backend lo registra y notifica por correo.
import { organizerReportRows } from './csv.js';
import { buildAndStore } from './reports.js';
import { makeBackend, putObject } from './common.js';

export function makeDaily(deps) {
  return async function handler() {
    const organizers = await deps.backend('/internal/organizers/report-data');
    const results = [];
    for (const entry of organizers) {
      try {
        const out = await buildAndStore({
          put: deps.put, bucket: deps.bucket, rows: organizerReportRows(entry), title: `Reporte diario - ${entry.organizer.name}`,
          format: 'csv', keyPrefix: `reports/daily/${entry.organizer.id}`, baseName: 'reporte-diario',
        });
        await deps.backend('/internal/reports', { method: 'POST', body: JSON.stringify({ organizerId: entry.organizer.id, ...out, source: 'cron' }) });
        results.push({ organizer: entry.organizer.id, ok: true, key: out.key });
      } catch (err) {
        console.error('Reporte diario falló para', entry.organizer.id, err.message); // un fallo no detiene a los demás
        results.push({ organizer: entry.organizer.id, ok: false });
      }
    }
    console.log(`[cron] reportes diarios generados: ${results.filter((r) => r.ok).length}/${results.length}`);
    return results;
  };
}

const env = process.env;
export const handler = makeDaily({
  bucket: env.BUCKET, put: putObject, backend: makeBackend({ url: env.BACKEND_URL, secret: env.INTERNAL_SECRET }),
});
