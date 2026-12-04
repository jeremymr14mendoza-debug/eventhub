// Pruebas UNITARIAS de servicios con dependencias simuladas (sin MongoDB).
jest.mock('../src/models/User', () => ({ findOne: jest.fn(), create: jest.fn(), updateOne: jest.fn(), findById: jest.fn() }));
jest.mock('../src/services/tokenService', () => ({
  createOneTimeToken: jest.fn(async () => 'raw-token'), signAccess: jest.fn(() => 'access'),
  issueRefresh: jest.fn(async () => ({ token: 'refresh', expiresAt: new Date() })), consumeOneTimeToken: jest.fn(), revokeAllForUser: jest.fn(),
}));
jest.mock('../src/services/emailService', () => ({ verifyEmail: jest.fn(async () => {}), resetPassword: jest.fn(async () => {}) }));
jest.mock('../src/models/Event', () => ({ findById: jest.fn() }));
jest.mock('../src/models/Reservation', () => ({ findOne: jest.fn() }));
jest.mock('../src/models/Comment', () => ({ create: jest.fn() }));
jest.mock('../src/repositories/commentRepository', () => ({ recomputeRating: jest.fn(async () => {}) }));

const bcrypt = require('bcryptjs');
const User = require('../src/models/User');
const Event = require('../src/models/Event');
const Reservation = require('../src/models/Reservation');
const Comment = require('../src/models/Comment');
const commentRepo = require('../src/repositories/commentRepository');
const tokens = require('../src/services/tokenService');
const email = require('../src/services/emailService');
const authService = require('../src/services/authService');
const commentService = require('../src/services/commentService');

beforeEach(() => jest.clearAllMocks());

describe('authService (unitaria)', () => {
  test('register guarda un hash bcrypt (nunca la contraseña) y envía el correo de verificación', async () => {
    User.findOne.mockResolvedValue(null);
    User.create.mockImplementation(async (d) => ({ ...d, id: 'u1', toSafeJSON: () => ({ id: 'u1', email: d.email }) }));
    await authService.register({ name: 'Ana', email: 'ana@x.com', password: 'Password1' });
    const saved = User.create.mock.calls[0][0];
    expect(saved.passwordHash).not.toBe('Password1');
    expect(await bcrypt.compare('Password1', saved.passwordHash)).toBe(true);
    expect(saved.role).toBe('attendee');
    expect(email.verifyEmail).toHaveBeenCalledTimes(1);
  });

  test('register rechaza un correo ya registrado', async () => {
    User.findOne.mockResolvedValue({ id: 'x' });
    await expect(authService.register({ name: 'A', email: 'a@x.com', password: 'Password1' })).rejects.toMatchObject({ code: 'EMAIL_TAKEN', status: 409 });
    expect(User.create).not.toHaveBeenCalled();
  });

  test('login bloquea la cuenta al alcanzar el máximo de intentos fallidos', async () => {
    const passwordHash = await bcrypt.hash('Correcta1', 4);
    User.findOne.mockReturnValue({ select: async () => ({ id: 'u1', passwordHash, failedLoginAttempts: 2, emailVerified: true, active: true }) });
    await expect(authService.login({ email: 'a@x.com', password: 'Mala12345' })).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    const update = User.updateOne.mock.calls[0][1];
    expect(update.lockUntil).toBeInstanceOf(Date);          // MAX_LOGIN_ATTEMPTS=3 en el entorno de pruebas
    expect(update.failedLoginAttempts).toBe(0);
  });

  test('login exige correo verificado aunque la contraseña sea correcta', async () => {
    const passwordHash = await bcrypt.hash('Correcta1', 4);
    User.findOne.mockReturnValue({ select: async () => ({ id: 'u1', passwordHash, failedLoginAttempts: 0, emailVerified: false, active: true }) });
    await expect(authService.login({ email: 'a@x.com', password: 'Correcta1' })).rejects.toMatchObject({ code: 'EMAIL_NOT_VERIFIED' });
    expect(tokens.signAccess).not.toHaveBeenCalled();
  });

  test('forgotPassword no revela si el correo existe', async () => {
    User.findOne.mockResolvedValue(null);
    await expect(authService.forgotPassword('nadie@x.com')).resolves.toBeUndefined();
    expect(email.resetPassword).not.toHaveBeenCalled();
  });

  test('resetPassword guarda un hash nuevo y revoca todas las sesiones', async () => {
    tokens.consumeOneTimeToken.mockResolvedValue({ user: 'u1' });
    await authService.resetPassword('tok', 'NuevaClave9');
    const update = User.updateOne.mock.calls[0][1];
    expect(await bcrypt.compare('NuevaClave9', update.passwordHash)).toBe(true);
    expect(tokens.revokeAllForUser).toHaveBeenCalledWith('u1');
  });
});

describe('commentService.create (unitaria)', () => {
  const user = { id: 'u1' };
  const pastEvent = { _id: 'e1', date: new Date(Date.now() - 3600000) };

  test('rechaza a quien no tiene reservación confirmada', async () => {
    Event.findById.mockResolvedValue(pastEvent);
    Reservation.findOne.mockResolvedValue(null);
    await expect(commentService.create(user, 'e1', { rating: 5 })).rejects.toMatchObject({ code: 'NO_RESERVATION', status: 403 });
    expect(Comment.create).not.toHaveBeenCalled();
  });

  test('rechaza calificar antes de que el evento inicie', async () => {
    Event.findById.mockResolvedValue({ _id: 'e1', date: new Date(Date.now() + 86400000) });
    Reservation.findOne.mockResolvedValue({ id: 'r1' });
    await expect(commentService.create(user, 'e1', { rating: 5 })).rejects.toMatchObject({ code: 'EVENT_NOT_STARTED' });
  });

  test('traduce el índice único a ALREADY_REVIEWED', async () => {
    Event.findById.mockResolvedValue(pastEvent);
    Reservation.findOne.mockResolvedValue({ id: 'r1' });
    Comment.create.mockRejectedValue(Object.assign(new Error('dup'), { code: 11000 }));
    await expect(commentService.create(user, 'e1', { rating: 4 })).rejects.toMatchObject({ code: 'ALREADY_REVIEWED' });
    expect(commentRepo.recomputeRating).not.toHaveBeenCalled();
  });

  test('con reservación y evento iniciado crea el comentario y recalcula el promedio', async () => {
    Event.findById.mockResolvedValue(pastEvent);
    Reservation.findOne.mockResolvedValue({ id: 'r1' });
    Comment.create.mockResolvedValue({ _id: 'c1', event: 'e1', user: 'u1', rating: 5, text: 'Genial', hidden: false });
    const out = await commentService.create(user, 'e1', { rating: 5, text: 'Genial' });
    expect(out.rating).toBe(5);
    expect(commentRepo.recomputeRating).toHaveBeenCalledWith('e1');
  });
});
