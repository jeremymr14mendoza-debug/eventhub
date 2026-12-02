const { z, objectId, paging } = require('./common');

const base = {
  name: z.string().trim().min(3).max(120),
  description: z.string().trim().min(10).max(4000),
  category: objectId,
  location: z.string().trim().min(3).max(200),
  date: z.coerce.date(),
  capacity: z.coerce.number().int().min(1).max(100000),
  price: z.coerce.number().min(0).default(0),
  imageKey: z.string().max(300).optional(),
};

module.exports = {
  create: { body: z.object(base) },
  update: { body: z.object(base).partial().refine((v) => Object.keys(v).length > 0, 'Sin cambios') },
  list: {
    query: z.object({
      ...paging,
      q: z.string().trim().max(100).optional(),
      category: objectId.optional(),
      location: z.string().trim().max(100).optional(),
      dateFrom: z.coerce.date().optional(),
      dateTo: z.coerce.date().optional(),
      minPrice: z.coerce.number().min(0).optional(),
      maxPrice: z.coerce.number().min(0).optional(),
      free: z.enum(['true', 'false']).optional(),
      sort: z.enum(['date', '-date', 'price', '-price', 'newest', 'rating']).optional(),
    }),
  },
  mine: { query: z.object({ ...paging, status: z.enum(['draft', 'published', 'cancelled']).optional() }) },
  imageUpload: { body: z.object({ contentType: z.string() }) },
};
