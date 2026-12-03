// Tarea programada (todos los días 8:00 AM Costa Rica): el backend envía los recordatorios de eventos próximos.
import { makeBackend } from './common.js';

export function makeReminders(deps) {
  return async function handler() {
    const out = await deps.backend('/internal/cron/reminders', { method: 'POST', body: '{}' });
    console.log(`[cron] recordatorios enviados: ${out.sent} (eventos: ${out.events})`);
    return out;
  };
}

const env = process.env;
export const handler = makeReminders({ backend: makeBackend({ url: env.BACKEND_URL, secret: env.INTERNAL_SECRET }) });
