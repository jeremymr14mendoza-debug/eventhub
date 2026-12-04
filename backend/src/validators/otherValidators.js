const { z, objectId, paging } = require('./common');

module.exports = {
  reserve: { body: z.object({ eventId: objectId, quantity: z.coerce.number().int().min(1).max(20).default(1) }) },
  listPaged: { query: z.object({ ...paging, status: z.string().optional() }) },
  ticketCode: { params: z.object({ code: z.string().uuid('Código inválido') }) },
  ticketValidate: { body: z.object({ code: z.string().uuid('Código inválido') }) },
  commentCreate: { body: z.object({ rating: z.coerce.number().int().min(1).max(5), text: z.string().trim().max(1000).optional() }) },
  commentUpdate: { body: z.object({ rating: z.coerce.number().int().min(1).max(5).optional(), text: z.string().trim().max(1000).optional() }).refine((v) => Object.keys(v).length > 0, 'Sin cambios') },
  commentModerate: { body: z.object({ hidden: z.boolean() }) },
  category: { body: z.object({ name: z.string().trim().min(2).max(60), description: z.string().trim().max(300).optional() }) },
  userList: { query: z.object({ ...paging, role: z.enum(['administrator', 'organizer', 'attendee']).optional(), q: z.string().max(100).optional() }) },
  userUpdate: { body: z.object({ role: z.enum(['administrator', 'organizer', 'attendee']).optional(), active: z.boolean().optional() }).refine((v) => Object.keys(v).length > 0, 'Sin cambios') },
  adminEvents: { query: z.object({ ...paging, status: z.enum(['draft', 'published', 'cancelled']).optional(), q: z.string().max(100).optional(), organizer: objectId.optional() }) },
  adminReservations: { query: z.object({ ...paging, status: z.enum(['confirmed', 'cancelled']).optional(), event: objectId.optional() }) },
  adminComments: { query: z.object({ ...paging, hidden: z.enum(['true', 'false']).optional(), event: objectId.optional() }) },
  reportCreate: { body: z.object({ format: z.enum(['csv', 'pdf']).default('csv') }) },
  internalRegister: {
    body: z.object({
      organizerId: objectId, eventId: objectId.optional(), key: z.string().min(3), format: z.enum(['csv', 'pdf']),
      filename: z.string().optional(), size: z.number().optional(), source: z.enum(['manual', 'cron']).default('cron'),
    }),
  },
};
