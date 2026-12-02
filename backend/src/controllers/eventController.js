const asyncHandler = require('../utils/asyncHandler');
const events = require('../services/eventService');
const comments = require('../services/commentService');
const reservations = require('../services/reservationService');

const ok = (res, data, status = 200) => res.status(status).json({ success: true, data });
const paged = (res, { items, meta }) => res.json({ success: true, data: items, meta });

exports.list = asyncHandler(async (req, res) => paged(res, await events.listPublic(req.validatedQuery)));
exports.mine = asyncHandler(async (req, res) => paged(res, await events.listMine(req.user, req.validatedQuery)));
exports.get = asyncHandler(async (req, res) => ok(res, await events.getById(req.params.id, req.user)));
exports.create = asyncHandler(async (req, res) => ok(res, await events.create(req.user, req.body), 201));
exports.update = asyncHandler(async (req, res) => ok(res, await events.update(req.user, req.params.id, req.body)));
exports.publish = asyncHandler(async (req, res) => ok(res, await events.publish(req.user, req.params.id)));
exports.cancel = asyncHandler(async (req, res) => ok(res, await events.cancel(req.user, req.params.id)));
exports.imageUpload = asyncHandler(async (req, res) => ok(res, await events.createImageUpload(req.user, req.body.contentType)));
exports.reservations = asyncHandler(async (req, res) =>
  paged(res, await reservations.listByEvent(req.user, req.params.id, req.query)));
exports.comments = asyncHandler(async (req, res) => paged(res, await comments.list(req.params.id, req.query, req.user)));
exports.addComment = asyncHandler(async (req, res) => ok(res, await comments.create(req.user, req.params.id, req.body), 201));
