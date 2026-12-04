// Especificación OpenAPI 3 construida con un pequeño helper para no repetir boilerplate.
const bearer = [{ bearerAuth: [] }];
const internalSec = [{ internalSecret: [] }];
const json = (props, required = []) => ({
  required: true,
  content: { 'application/json': { schema: { type: 'object', properties: props, required } } },
});
const s = { type: 'string' };
const n = { type: 'number' };
const idParam = { name: 'id', in: 'path', required: true, schema: s };
const pageQ = [
  { name: 'page', in: 'query', schema: { type: 'integer' } },
  { name: 'limit', in: 'query', schema: { type: 'integer' } },
];

const op = (tag, summary, { auth, body, params = [], roles } = {}) => ({
  tags: [tag],
  summary: roles ? `${summary} (roles: ${roles})` : summary,
  ...(auth === 'internal' ? { security: internalSec } : auth ? { security: bearer } : {}),
  ...(params.length ? { parameters: params } : {}),
  ...(body ? { requestBody: body } : {}),
  responses: { 200: { description: 'OK' }, 400: { description: 'Datos inválidos' }, 401: { description: 'No autenticado' }, 403: { description: 'Sin permisos' } },
});

module.exports = {
  openapi: '3.0.3',
  info: { title: 'EventHub API', version: '1.0.0', description: 'API REST de gestión de eventos y reservaciones. Respuestas: { success, data, meta? } o { success:false, error:{ code, message, details? } }.' },
  servers: [{ url: '/api/v1' }],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      internalSecret: { type: 'apiKey', in: 'header', name: 'x-internal-secret' },
    },
  },
  paths: {
    '/auth/register': { post: op('Auth', 'Registrar usuario (envía correo de verificación)', { body: json({ name: s, email: s, password: s, role: { type: 'string', enum: ['attendee', 'organizer'] } }, ['name', 'email', 'password']) }) },
    '/auth/login': { post: op('Auth', 'Login con email y contraseña', { body: json({ email: s, password: s }, ['email', 'password']) }) },
    '/auth/google': { post: op('Auth', 'Login con Google OAuth 2.0 (ID token)', { body: json({ idToken: s, role: s }, ['idToken']) }) },
    '/auth/refresh': { post: op('Auth', 'Renovar access token (cookie httpOnly refresh_token, con rotación)') },
    '/auth/logout': { post: op('Auth', 'Cerrar sesión y revocar refresh token') },
    '/auth/me': { get: op('Auth', 'Usuario autenticado', { auth: true }) },
    '/auth/verify-email': { post: op('Auth', 'Verificar correo con token', { body: json({ token: s }, ['token']) }) },
    '/auth/resend-verification': { post: op('Auth', 'Reenviar correo de verificación', { body: json({ email: s }, ['email']) }) },
    '/auth/forgot-password': { post: op('Auth', 'Solicitar recuperación de contraseña', { body: json({ email: s }, ['email']) }) },
    '/auth/reset-password': { post: op('Auth', 'Restablecer contraseña (token de un solo uso)', { body: json({ token: s, password: s }, ['token', 'password']) }) },

    '/categories': {
      get: op('Categorías', 'Listar categorías'),
      post: op('Categorías', 'Crear categoría', { auth: true, roles: 'administrator', body: json({ name: s, description: s }, ['name']) }),
    },
    '/categories/{id}': {
      put: op('Categorías', 'Actualizar categoría', { auth: true, roles: 'administrator', params: [idParam], body: json({ name: s, description: s }, ['name']) }),
      delete: op('Categorías', 'Eliminar categoría', { auth: true, roles: 'administrator', params: [idParam] }),
    },

    '/events': {
      get: op('Eventos', 'Buscar eventos publicados (filtros, orden y paginación)', {
        params: [...pageQ, ...['q', 'category', 'location', 'dateFrom', 'dateTo', 'minPrice', 'maxPrice', 'free', 'sort'].map((name) => ({ name, in: 'query', schema: s }))],
      }),
      post: op('Eventos', 'Crear evento (borrador)', { auth: true, roles: 'organizer, administrator', body: json({ name: s, description: s, category: s, location: s, date: s, capacity: n, price: n, imageKey: s }, ['name', 'description', 'category', 'location', 'date', 'capacity']) }),
    },
    '/events/mine': { get: op('Eventos', 'Mis eventos', { auth: true, roles: 'organizer, administrator', params: pageQ }) },
    '/events/image-upload-url': { post: op('Eventos', 'URL firmada para subir imagen directo a S3', { auth: true, roles: 'organizer, administrator', body: json({ contentType: s }, ['contentType']) }) },
    '/events/{id}': {
      get: op('Eventos', 'Detalle de evento', { params: [idParam] }),
      put: op('Eventos', 'Editar evento propio', { auth: true, roles: 'organizer, administrator', params: [idParam], body: json({ name: s, capacity: n }) }),
    },
    '/events/{id}/publish': { post: op('Eventos', 'Publicar evento', { auth: true, roles: 'organizer, administrator', params: [idParam] }) },
    '/events/{id}/cancel': { post: op('Eventos', 'Cancelar evento (cancela reservaciones y notifica)', { auth: true, roles: 'organizer, administrator', params: [idParam] }) },
    '/events/{id}/reservations': { get: op('Eventos', 'Reservaciones del evento', { auth: true, roles: 'organizer, administrator', params: [idParam, ...pageQ] }) },
    '/events/{id}/comments': {
      get: op('Comentarios', 'Comentarios del evento', { params: [idParam, ...pageQ] }),
      post: op('Comentarios', 'Calificar/comentar (requiere reservación y evento iniciado)', { auth: true, roles: 'attendee', params: [idParam], body: json({ rating: n, text: s }, ['rating']) }),
    },
    '/events/{id}/reports': { post: op('Reportes', 'Generar reporte vía Lambda serverless (CSV/PDF en S3)', { auth: true, roles: 'organizer, administrator', params: [idParam], body: json({ format: { type: 'string', enum: ['csv', 'pdf'] } }) }) },

    '/reservations': { post: op('Reservaciones', 'Reservar cupos (atómico, sin sobreventa)', { auth: true, roles: 'attendee', body: json({ eventId: s, quantity: n }, ['eventId']) }) },
    '/reservations/mine': { get: op('Reservaciones', 'Mi historial de reservaciones', { auth: true, params: pageQ }) },
    '/reservations/{id}/cancel': { post: op('Reservaciones', 'Cancelar reservación (hasta 24h antes)', { auth: true, roles: 'attendee', params: [idParam] }) },
    '/reservations/{id}/ticket': { get: op('Entradas', 'Entrada digital con QR', { auth: true, params: [idParam] }) },
    '/tickets/verify/{code}': { get: op('Entradas', 'Verificar validez de una entrada (público, lo abre el QR)', { params: [{ name: 'code', in: 'path', required: true, schema: s }] }) },
    '/tickets/validate': { post: op('Entradas', 'Validar entrada en puerta (marca como usada)', { auth: true, roles: 'organizer, administrator', body: json({ code: s }, ['code']) }) },

    '/comments/{id}': {
      put: op('Comentarios', 'Editar comentario propio', { auth: true, roles: 'attendee', params: [idParam], body: json({ rating: n, text: s }) }),
      delete: op('Comentarios', 'Eliminar comentario (propio o admin)', { auth: true, params: [idParam] }),
    },
    '/comments/{id}/moderate': { patch: op('Comentarios', 'Ocultar/mostrar comentario', { auth: true, roles: 'administrator', params: [idParam], body: json({ hidden: { type: 'boolean' } }, ['hidden']) }) },

    '/reports': { get: op('Reportes', 'Mis reportes generados', { auth: true, roles: 'organizer, administrator', params: pageQ }) },
    '/reports/{id}': { get: op('Reportes', 'Detalle y URL firmada de descarga', { auth: true, roles: 'organizer, administrator', params: [idParam] }) },
    '/stats/organizer': { get: op('Dashboards', 'Dashboard del organizador', { auth: true, roles: 'organizer' }) },
    '/stats/admin': { get: op('Dashboards', 'Dashboard administrativo', { auth: true, roles: 'administrator' }) },
    '/admin/users': { get: op('Administración', 'Listar usuarios', { auth: true, roles: 'administrator', params: [...pageQ, { name: 'role', in: 'query', schema: s }, { name: 'q', in: 'query', schema: s }] }) },
    '/admin/events': { get: op('Administración', 'Consultar todos los eventos (cualquier estado y organizador)', { auth: true, roles: 'administrator', params: [...pageQ, { name: 'status', in: 'query', schema: s }, { name: 'q', in: 'query', schema: s }, { name: 'organizer', in: 'query', schema: s }] }) },
    '/admin/reservations': { get: op('Administración', 'Consultar todas las reservaciones', { auth: true, roles: 'administrator', params: [...pageQ, { name: 'status', in: 'query', schema: s }, { name: 'event', in: 'query', schema: s }] }) },
    '/admin/comments': { get: op('Administración', 'Listar comentarios para moderación (incluye ocultos)', { auth: true, roles: 'administrator', params: [...pageQ, { name: 'hidden', in: 'query', schema: s }, { name: 'event', in: 'query', schema: s }] }) },
    '/admin/users/{id}': { patch: op('Administración', 'Cambiar rol / activar-desactivar usuario', { auth: true, roles: 'administrator', params: [idParam], body: json({ role: s, active: { type: 'boolean' } }) }) },

    '/internal/events/{id}/report-data': { get: op('Interno', 'Datos del evento para la Lambda', { auth: 'internal', params: [idParam] }) },
    '/internal/organizers/report-data': { get: op('Interno', 'Resumen por organizador para el cron diario', { auth: 'internal' }) },
    '/internal/reports': { post: op('Interno', 'La Lambda registra un reporte guardado en S3 y se notifica por correo', { auth: 'internal' }) },
    '/internal/cron/reminders': { post: op('Interno', 'Enviar recordatorios de eventos próximos (24h)', { auth: 'internal' }) },
  },
};
