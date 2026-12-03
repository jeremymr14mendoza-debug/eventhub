const { app, request, connect, disconnect, clear, makeUser, authHeader, User } = require('./helpers');

// Se captura el token que se enviaría por correo para poder probar los flujos completos.
const mockSent = {};
jest.mock('../src/services/emailService', () => ({
  verifyEmail: jest.fn(async (u, url) => { mockSent.verifyUrl = url; }),
  resetPassword: jest.fn(async (u, url) => { mockSent.resetUrl = url; }),
  reservationConfirmed: jest.fn(async () => {}),
  reservationCancelled: jest.fn(async () => {}),
  eventReminder: jest.fn(async () => {}),
  reportReady: jest.fn(async () => {}),
}));
const tokenOf = (url) => new URL(url).searchParams.get('token');

jest.mock('google-auth-library', () => ({
  OAuth2Client: jest.fn().mockImplementation(() => ({
    verifyIdToken: jest.fn(async ({ idToken }) => {
      if (idToken === 'bad-token-bad-token') throw new Error('invalid');
      return { getPayload: () => ({ sub: 'google-123', email: 'gente@gmail.com', name: 'Gente Google', email_verified: true }) };
    }),
  })),
}));

beforeAll(() => connect('auth'));
afterAll(disconnect);
beforeEach(clear);

const creds = { name: 'Ana Pérez', email: 'ana@test.com', password: 'Password1' };

describe('Registro y verificación', () => {
  test('registra, hashea la contraseña y exige verificar el correo', async () => {
    const res = await request(app).post('/api/v1/auth/register').send(creds);
    expect(res.status).toBe(201);
    expect(res.body.data.user.email).toBe('ana@test.com');
    expect(res.body.data.user.role).toBe('attendee');
    expect(res.body.data.user.passwordHash).toBeUndefined();

    const stored = await User.findOne({ email: 'ana@test.com' }).select('+passwordHash');
    expect(stored.passwordHash).not.toBe('Password1');
    expect(stored.passwordHash).toMatch(/^\$2[aby]\$/); // bcrypt

    const early = await request(app).post('/api/v1/auth/login').send({ email: creds.email, password: creds.password });
    expect(early.status).toBe(403);
    expect(early.body.error.code).toBe('EMAIL_NOT_VERIFIED');

    const verify = await request(app).post('/api/v1/auth/verify-email').send({ token: tokenOf(mockSent.verifyUrl) });
    expect(verify.status).toBe(200);
    const login = await request(app).post('/api/v1/auth/login').send({ email: creds.email, password: creds.password });
    expect(login.status).toBe(200);
    expect(login.body.data.accessToken).toBeDefined();
  });

  test('el token de verificación es de un solo uso', async () => {
    await request(app).post('/api/v1/auth/register').send(creds);
    const token = tokenOf(mockSent.verifyUrl);
    expect((await request(app).post('/api/v1/auth/verify-email').send({ token })).status).toBe(200);
    const again = await request(app).post('/api/v1/auth/verify-email').send({ token });
    expect(again.status).toBe(400);
    expect(again.body.error.code).toBe('TOKEN_INVALID_OR_EXPIRED');
  });

  test('rechaza correo duplicado y contraseñas débiles', async () => {
    await request(app).post('/api/v1/auth/register').send(creds);
    expect((await request(app).post('/api/v1/auth/register').send(creds)).status).toBe(409);
    const weak = await request(app).post('/api/v1/auth/register').send({ ...creds, email: 'otra@test.com', password: 'abc' });
    expect(weak.status).toBe(400);
    expect(weak.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('no permite auto-registrarse como administrador', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({ ...creds, role: 'administrator' });
    expect(res.status).toBe(400);
  });
});

describe('Login, sesiones y refresh tokens', () => {
  const loginAs = async () => {
    await makeUser('attendee', { email: 'ana@test.com' });
    return request(app).post('/api/v1/auth/login').send({ email: 'ana@test.com', password: 'Password1' });
  };

  test('login devuelve access token y cookie httpOnly de refresh', async () => {
    const res = await loginAs();
    expect(res.status).toBe(200);
    const cookie = res.headers['set-cookie'][0];
    expect(cookie).toMatch(/refresh_token=/);
    expect(cookie).toMatch(/HttpOnly/);
  });

  test('credenciales incorrectas -> 401 genérico', async () => {
    await makeUser('attendee', { email: 'ana@test.com' });
    const res = await request(app).post('/api/v1/auth/login').send({ email: 'ana@test.com', password: 'Equivocada1' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    const ghost = await request(app).post('/api/v1/auth/login').send({ email: 'nadie@test.com', password: 'Equivocada1' });
    expect(ghost.body.error.message).toBe(res.body.error.message); // no revela si el correo existe
  });

  test('bloquea la cuenta tras varios intentos fallidos (fuerza bruta)', async () => {
    await makeUser('attendee', { email: 'ana@test.com' });
    for (let i = 0; i < 3; i += 1) {
      await request(app).post('/api/v1/auth/login').send({ email: 'ana@test.com', password: 'Mala12345' });
    }
    const locked = await request(app).post('/api/v1/auth/login').send({ email: 'ana@test.com', password: 'Password1' });
    expect(locked.status).toBe(423);
    expect(locked.body.error.code).toBe('ACCOUNT_LOCKED');
  });

  test('refresh rota el token y detecta reutilización', async () => {
    const login = await loginAs();
    const first = login.headers['set-cookie'][0].split(';')[0];
    const r1 = await request(app).post('/api/v1/auth/refresh').set('Cookie', first);
    expect(r1.status).toBe(200);
    const second = r1.headers['set-cookie'][0].split(';')[0];
    expect(second).not.toBe(first);

    const replay = await request(app).post('/api/v1/auth/refresh').set('Cookie', first); // token viejo
    expect(replay.status).toBe(401);
    // La reutilización revoca toda la familia: el token nuevo tampoco sirve.
    expect((await request(app).post('/api/v1/auth/refresh').set('Cookie', second)).status).toBe(401);
  });

  test('logout revoca el refresh token', async () => {
    const login = await loginAs();
    const cookie = login.headers['set-cookie'][0].split(';')[0];
    expect((await request(app).post('/api/v1/auth/logout').set('Cookie', cookie)).status).toBe(200);
    expect((await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie)).status).toBe(401);
  });

  test('/auth/me requiere un access token válido', async () => {
    expect((await request(app).get('/api/v1/auth/me')).status).toBe(401);
    expect((await request(app).get('/api/v1/auth/me').set('Authorization', 'Bearer basura')).status).toBe(401);
    const t = await makeUser();
    const me = await request(app).get('/api/v1/auth/me').set(authHeader(t));
    expect(me.status).toBe(200);
    expect(me.body.data.user.id).toBe(t.user.id);
  });
});

describe('Recuperación de contraseña', () => {
  test('flujo completo: solicitar, restablecer, token de un solo uso y sesiones cerradas', async () => {
    await makeUser('attendee', { email: 'ana@test.com' });
    const loginOld = await request(app).post('/api/v1/auth/login').send({ email: 'ana@test.com', password: 'Password1' });
    const oldCookie = loginOld.headers['set-cookie'][0].split(';')[0];

    const forgot = await request(app).post('/api/v1/auth/forgot-password').send({ email: 'ana@test.com' });
    expect(forgot.status).toBe(200);
    const token = tokenOf(mockSent.resetUrl);

    const reset = await request(app).post('/api/v1/auth/reset-password').send({ token, password: 'NuevaClave9' });
    expect(reset.status).toBe(200);
    expect((await request(app).post('/api/v1/auth/reset-password').send({ token, password: 'OtraClave99' })).status).toBe(400); // un solo uso

    expect((await request(app).post('/api/v1/auth/login').send({ email: 'ana@test.com', password: 'Password1' })).status).toBe(401);
    expect((await request(app).post('/api/v1/auth/login').send({ email: 'ana@test.com', password: 'NuevaClave9' })).status).toBe(200);
    expect((await request(app).post('/api/v1/auth/refresh').set('Cookie', oldCookie)).status).toBe(401); // sesión vieja cerrada
  });

  test('responde igual aunque el correo no exista', async () => {
    const res = await request(app).post('/api/v1/auth/forgot-password').send({ email: 'fantasma@test.com' });
    expect(res.status).toBe(200);
  });

  test('rechaza tokens inválidos y contraseñas débiles', async () => {
    expect((await request(app).post('/api/v1/auth/reset-password').send({ token: 'x'.repeat(40), password: 'NuevaClave9' })).status).toBe(400);
    expect((await request(app).post('/api/v1/auth/reset-password').send({ token: 'x'.repeat(40), password: 'debil' })).status).toBe(400);
  });
});

describe('Google OAuth', () => {
  test('crea la cuenta verificada con un ID token válido', async () => {
    const res = await request(app).post('/api/v1/auth/google').send({ idToken: 'valid-token-valid-token' });
    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe('gente@gmail.com');
    expect(res.body.data.user.emailVerified).toBe(true);
    expect(res.headers['set-cookie'][0]).toMatch(/refresh_token/);
  });
  test('vincula con una cuenta existente del mismo correo', async () => {
    await makeUser('organizer', { email: 'gente@gmail.com' });
    const res = await request(app).post('/api/v1/auth/google').send({ idToken: 'valid-token-valid-token' });
    expect(res.body.data.user.role).toBe('organizer');
    expect(await User.countDocuments({ email: 'gente@gmail.com' })).toBe(1);
  });
  test('rechaza un token inválido', async () => {
    const res = await request(app).post('/api/v1/auth/google').send({ idToken: 'bad-token-bad-token' });
    expect(res.status).toBe(401);
  });
});
