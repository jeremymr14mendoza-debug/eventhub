const { z, password } = require('./common');

const email = z.string().trim().toLowerCase().email('Correo inválido');

module.exports = {
  register: { body: z.object({ name: z.string().trim().min(2).max(80), email, password, role: z.enum(['attendee', 'organizer']).optional() }) },
  login: { body: z.object({ email, password: z.string().min(1) }) },
  google: { body: z.object({ idToken: z.string().min(10), role: z.enum(['attendee', 'organizer']).optional() }) },
  verifyEmail: { body: z.object({ token: z.string().min(10) }) },
  email: { body: z.object({ email }) },
  reset: { body: z.object({ token: z.string().min(10), password }) },
};
