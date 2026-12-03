const esc = (v) => {
  let s = v === null || v === undefined ? '' : String(v);
  // Mitiga CSV/Formula injection: celdas que empiezan con = + - @ se neutralizan para Excel.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (rows) => `\uFEFF${rows.map((r) => r.map(esc).join(',')).join('\r\n')}\r\n`;

const dt = (d) => new Date(d).toLocaleString('es-CR', { timeZone: 'America/Costa_Rica' });

// Reporte de UN evento: resumen + detalle de reservaciones.
export function eventReportRows({ event, organizer, reservations }) {
  const confirmed = reservations.filter((r) => r.status === 'confirmed');
  const tickets = confirmed.reduce((a, r) => a + r.quantity, 0);
  const revenue = confirmed.reduce((a, r) => a + r.totalPrice, 0);
  const sold = event.capacity - event.availableSpots;
  return [
    ['Reporte de evento'], ['Evento', event.name], ['Organizador', organizer.name], ['Fecha', dt(event.date)],
    ['Ubicación', event.location], ['Estado', event.status], ['Capacidad', event.capacity], ['Cupos disponibles', event.availableSpots],
    ['Ocupación (%)', event.capacity ? Math.round((sold / event.capacity) * 1000) / 10 : 0],
    ['Reservaciones confirmadas', confirmed.length], ['Entradas vendidas', tickets], ['Ingresos', revenue],
    ['Calificación promedio', event.ratingAvg], [],
    ['Asistente', 'Correo', 'Cantidad', 'Total', 'Estado', 'Entrada usada', 'Código', 'Fecha de reservación'],
    ...reservations.map((r) => [r.attendee, r.email, r.quantity, r.totalPrice, r.status, r.used ? 'Sí' : 'No', r.ticketCode, dt(r.createdAt)]),
  ];
}

// Reporte diario de un organizador: una fila por evento publicado.
export function organizerReportRows({ organizer, events }, generatedAt = new Date()) {
  const totals = events.reduce((a, e) => ({ t: a.t + e.tickets, r: a.r + e.revenue }), { t: 0, r: 0 });
  return [
    ['Reporte diario de EventHub'], ['Organizador', organizer.name], ['Generado', dt(generatedAt)], [],
    ['Evento', 'Fecha', 'Capacidad', 'Disponibles', 'Ocupación (%)', 'Reservaciones', 'Entradas', 'Ingresos'],
    ...events.map((e) => [e.name, dt(e.date), e.capacity, e.availableSpots, e.occupancyPercent, e.reservations, e.tickets, e.revenue]),
    [], ['Total entradas', totals.t], ['Total ingresos', totals.r],
  ];
}
