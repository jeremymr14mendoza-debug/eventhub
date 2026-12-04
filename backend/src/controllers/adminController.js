const asyncHandler = require('../utils/asyncHandler');
const users = require('../services/userService');
const categories = require('../services/categoryService');
const comments = require('../services/commentService');
const stats = require('../services/statsService');
const reports = require('../services/reportService');
const adminService = require('../services/adminService');

const ok = (res, data, status = 200) => res.status(status).json({ success: true, data });

exports.listUsers = asyncHandler(async (req, res) => {
  const { items, meta } = await users.list(req.validatedQuery);
  res.json({ success: true, data: items, meta });
});
exports.updateUser = asyncHandler(async (req, res) => ok(res, await users.update(req.user, req.params.id, req.body)));
const paged = (res, { items, meta }) => res.json({ success: true, data: items, meta });
exports.adminEvents = asyncHandler(async (req, res) => paged(res, await adminService.listEvents(req.validatedQuery)));
exports.adminReservations = asyncHandler(async (req, res) => paged(res, await adminService.listReservations(req.validatedQuery)));
exports.adminComments = asyncHandler(async (req, res) => paged(res, await adminService.listComments(req.validatedQuery)));
exports.adminStats = asyncHandler(async (_req, res) => ok(res, await stats.adminDashboard()));
exports.organizerStats = asyncHandler(async (req, res) => ok(res, await stats.organizerDashboard(req.user.id)));

exports.listCategories = asyncHandler(async (_req, res) => ok(res, await categories.list()));
exports.createCategory = asyncHandler(async (req, res) => ok(res, await categories.create(req.body), 201));
exports.updateCategory = asyncHandler(async (req, res) => ok(res, await categories.update(req.params.id, req.body)));
exports.deleteCategory = asyncHandler(async (req, res) => { await categories.remove(req.params.id); ok(res, { message: 'Categoría eliminada' }); });

exports.updateComment = asyncHandler(async (req, res) => ok(res, await comments.update(req.user, req.params.id, req.body)));
exports.deleteComment = asyncHandler(async (req, res) => { await comments.remove(req.user, req.params.id); ok(res, { message: 'Comentario eliminado' }); });
exports.moderateComment = asyncHandler(async (req, res) => ok(res, await comments.moderate(req.params.id, req.body.hidden)));

exports.createReport = asyncHandler(async (req, res) => ok(res, await reports.requestEventReport(req.user, req.params.id, req.body.format), 201));
exports.listReports = asyncHandler(async (req, res) => {
  const { items, meta } = await reports.listMine(req.user, req.validatedQuery || {});
  res.json({ success: true, data: items, meta });
});
exports.getReport = asyncHandler(async (req, res) => ok(res, await reports.getMine(req.user, req.params.id)));

// Internos (Lambdas)
exports.internalEventData = asyncHandler(async (req, res) => ok(res, await reports.eventReportData(req.params.id)));
exports.internalOrganizersData = asyncHandler(async (_req, res) => ok(res, await reports.organizersReportData()));
exports.internalRegisterReport = asyncHandler(async (req, res) => ok(res, await reports.registerReport(req.body), 201));
exports.internalReminders = asyncHandler(async (_req, res) => ok(res, await reports.sendReminders()));
