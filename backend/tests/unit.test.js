// Pruebas UNITARIAS de servicios: dependencias aisladas con mocks (no usan MongoDB).
jest.mock('../src/repositories/eventRepository');
jest.mock('../src/repositories/reservationRepository');
jest.mock('../src/services/emailService', () => ({
  reservationConfirmed: jest.fn(async () => {}), reservationCancelled: jest.fn(async () => {}),
}));

const eventRepo = require('../src/repositories/eventRepository');
const resRepo = require('../src/repositories/reservationRepository');
const email = require('../src/services/emailService');
const reservationService = require('../src/services/reservationService');
const { parsePagination, pageResult } = require('../src/utils/pagination');
const { safeEqual, sha256 } = require('../src/utils/crypto');

const user = { id: 'u1' };
const futureEvent = (o = {}) => ({ _id: 'e1', status: 'published', date: new Date(Date.now() + 3 * 86400000), organizer: 'org', price: 1000, ...o });

beforeEach(() => jest.clearAllMocks());

describe('reservationService.reserve', () => {
  test('descuenta cupos y crea la reservación con el total correcto', async () => {
    eventRepo.findRawById.mockResolvedValue(futureEvent());
    resRepo.findConfirmed.mockResolvedValue(null);
    eventRepo.reserveSpots.mockResolvedValue({ availableSpots: 7 });
    resRepo.create.mockImplementation(async (d) => ({ ...d, _id: 'r1', status: 'confirmed' }));

    const out = await reservationService.reserve(user, { eventId: 'e1', quantity: 3 });
    expect(eventRepo.reserveSpots).toHaveBeenCalledWith('e1', 3);
    expect(out.totalPrice).toBe(3000);
    expect(email.reservationConfirmed).toHaveBeenCalled();
  });

  test('si no hay cupos NO crea la reservación', async () => {
    eventRepo.findRawById.mockResolvedValue(futureEvent());
    resRepo.findConfirmed.mockResolvedValue(null);
    eventRepo.reserveSpots.mockResolvedValue(null);
    await expect(reservationService.reserve(user, { eventId: 'e1', quantity: 1 })).rejects.toMatchObject({ code: 'NOT_ENOUGH_SPOTS', status: 409 });
    expect(resRepo.create).not.toHaveBeenCalled();
  });

  test('compensa (devuelve cupos) si falla el registro de la reservación', async () => {
    eventRepo.findRawById.mockResolvedValue(futureEvent());
    resRepo.findConfirmed.mockResolvedValue(null);
    eventRepo.reserveSpots.mockResolvedValue({});
    resRepo.create.mockRejectedValue(Object.assign(new Error('dup'), { code: 11000 }));
    await expect(reservationService.reserve(user, { eventId: 'e1', quantity: 2 })).rejects.toMatchObject({ code: 'ALREADY_RESERVED' });
    expect(eventRepo.releaseSpots).toHaveBeenCalledWith('e1', 2);
  });

  test.each([
    ['evento inexistente', null, 'EVENT_NOT_FOUND'],
    ['evento en borrador', futureEvent({ status: 'draft' }), 'EVENT_NOT_PUBLISHED'],
    ['evento finalizado', futureEvent({ date: new Date(Date.now() - 1000) }), 'EVENT_FINISHED'],
    ['evento propio', futureEvent({ organizer: 'u1' }), 'OWN_EVENT'],
  ])('rechaza: %s', async (_n, event, code) => {
    eventRepo.findRawById.mockResolvedValue(event);
    await expect(reservationService.reserve(user, { eventId: 'e1', quantity: 1 })).rejects.toMatchObject({ code });
    expect(eventRepo.reserveSpots).not.toHaveBeenCalled();
  });
});

describe('reservationService.cancel', () => {
  const existing = (hours) => ({
    user: { _id: 'u1' }, status: 'confirmed', usedAt: null, event: { name: 'X', date: new Date(Date.now() + hours * 3600000) },
  });
  test('respeta la ventana de cancelación de 24h', async () => {
    resRepo.findById.mockResolvedValue(existing(10));
    await expect(reservationService.cancel(user, 'r1')).rejects.toMatchObject({ code: 'CANCEL_WINDOW_CLOSED' });
    expect(resRepo.cancelAtomic).not.toHaveBeenCalled();
  });
  test('libera exactamente la cantidad reservada', async () => {
    resRepo.findById.mockResolvedValue(existing(48));
    resRepo.cancelAtomic.mockResolvedValue({ event: 'e1', quantity: 4, status: 'cancelled' });
    await reservationService.cancel(user, 'r1');
    expect(eventRepo.releaseSpots).toHaveBeenCalledWith('e1', 4);
  });
});

describe('utilidades', () => {
  test('paginación acota límites y calcula metadatos', () => {
    expect(parsePagination({ page: '-3', limit: '9999' })).toEqual({ page: 1, limit: 50, skip: 0 });
    expect(parsePagination({ page: '3', limit: '10' }).skip).toBe(20);
    expect(pageResult([], 25, { page: 1, limit: 10 }).meta.totalPages).toBe(3);
  });
  test('comparación en tiempo constante y hash', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
    expect(sha256('x')).toHaveLength(64);
  });
});
