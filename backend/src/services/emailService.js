const env = require('../config/env');

// Envío real con Amazon SES o con la API REST de Resend (se elige con EMAIL_PROVIDER).
// Sin proveedor (desarrollo) el correo se imprime en consola para poder probar el flujo completo.
let ses;
async function sendWithSes({ to, subject, html }) {
  const { SESv2Client, SendEmailCommand } = require('@aws-sdk/client-sesv2');
  ses ||= new SESv2Client({ region: env.aws.region });
  const out = await ses.send(new SendEmailCommand({
    FromEmailAddress: env.email.from,
    Destination: { ToAddresses: [to] },
    Content: { Simple: { Subject: { Data: subject, Charset: 'UTF-8' }, Body: { Html: { Data: html, Charset: 'UTF-8' } } } },
  }));
  return { id: out.MessageId };
}

async function sendWithResend({ to, subject, html }) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.email.apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.email.from, to: [to], subject, html }),
  });
  if (!res.ok) throw new Error(`Resend respondió ${res.status}: ${await res.text()}`);
  return res.json();
}

async function sendEmail(payload) {
  if (env.email.provider === 'ses') return sendWithSes(payload);
  if (env.email.provider === 'resend') return sendWithResend(payload);
  if (env.nodeEnv !== 'test') console.log(`[email:dev] To: ${payload.to}\nSubject: ${payload.subject}\n${payload.html}\n`);
  return { id: 'dev-noop' };
}

// Los correos nunca deben romper el flujo principal: se registran los fallos y se continúa.
async function safeSend(payload) {
  try {
    return await sendEmail(payload);
  } catch (err) {
    console.error('[email] fallo al enviar:', err.message);
    return null;
  }
}

const layout = (title, body) => `
<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px">
  <h2 style="color:#4f46e5;margin-top:0">EventHub</h2>
  <h3>${title}</h3>${body}
  <p style="color:#9ca3af;font-size:12px;margin-top:32px">Este es un mensaje automático de EventHub.</p>
</div>`;
const button = (url, label) =>
  `<p><a href="${url}" style="background:#4f46e5;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;display:inline-block">${label}</a></p><p style="font-size:12px;color:#6b7280">Si el botón no funciona, copie este enlace: ${url}</p>`;
const fmtDate = (d) => new Date(d).toLocaleString('es-CR', { dateStyle: 'full', timeStyle: 'short', timeZone: 'America/Costa_Rica' });
const esc = (s = '') => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

module.exports = {
  sendEmail,
  verifyEmail: (user, url) =>
    safeSend({ to: user.email, subject: 'Verifique su correo - EventHub', html: layout(`Hola ${esc(user.name)}`, `<p>Confirme su correo para activar su cuenta. El enlace vence en 24 horas.</p>${button(url, 'Verificar correo')}`) }),
  resetPassword: (user, url) =>
    safeSend({ to: user.email, subject: 'Restablecer contraseña - EventHub', html: layout('Restablecer contraseña', `<p>Recibimos una solicitud para restablecer su contraseña. El enlace vence en 30 minutos y solo se puede usar una vez. Si no fue usted, ignore este mensaje.</p>${button(url, 'Crear nueva contraseña')}`) }),
  reservationConfirmed: (user, event, reservation) =>
    safeSend({ to: user.email, subject: `Reservación confirmada: ${event.name}`, html: layout('¡Reservación confirmada!', `<p><b>${esc(event.name)}</b><br>${fmtDate(event.date)}<br>${esc(event.location)}</p><p>Entradas: ${reservation.quantity} &middot; Total: ₡${reservation.totalPrice}</p><p>Código de entrada: <b>${reservation.ticketCode}</b></p>${button(`${env.frontendUrl}/tickets`, 'Ver mis entradas')}`) }),
  reservationCancelled: (user, event, { byOrganizer = false } = {}) =>
    safeSend({ to: user.email, subject: `Reservación cancelada: ${event.name}`, html: layout('Reservación cancelada', `<p>${byOrganizer ? 'El organizador canceló el evento' : 'Su reservación fue cancelada'}: <b>${esc(event.name)}</b> (${fmtDate(event.date)}).</p>`) }),
  eventReminder: (user, event, reservation) =>
    safeSend({ to: user.email, subject: `Recordatorio: ${event.name} es pronto`, html: layout('Su evento se acerca', `<p><b>${esc(event.name)}</b><br>${fmtDate(event.date)}<br>${esc(event.location)}</p><p>Presente su código QR (${reservation.ticketCode}) al ingresar.</p>${button(`${env.frontendUrl}/tickets`, 'Ver mi entrada')}`) }),
  reportReady: (organizer, { filename, url }) =>
    safeSend({ to: organizer.email, subject: 'Su reporte de EventHub está listo', html: layout('Reporte generado', `<p>Se generó el reporte <b>${esc(filename)}</b>.</p>${button(url, 'Ver mis reportes')}`) }),
};
