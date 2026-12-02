const asyncHandler = require('../utils/asyncHandler');
const reservations = require('../services/reservationService');
const tickets = require('../services/ticketService');

const ok = (res, data, status = 200) => res.status(status).json({ success: true, data });

exports.create = asyncHandler(async (req, res) => ok(res, await reservations.reserve(req.user, req.body), 201));
exports.cancel = asyncHandler(async (req, res) => ok(res, await reservations.cancel(req.user, req.params.id)));
exports.mine = asyncHandler(async (req, res) => {
  const { items, meta } = await reservations.listMine(req.user, req.validatedQuery);
  res.json({ success: true, data: items, meta });
});
exports.ticket = asyncHandler(async (req, res) => ok(res, await tickets.getTicket(req.user, req.params.id)));
exports.verifyTicket = asyncHandler(async (req, res) => ok(res, await tickets.verify(req.params.code)));
exports.validateTicket = asyncHandler(async (req, res) => ok(res, await tickets.validate(req.user, req.body.code)));
