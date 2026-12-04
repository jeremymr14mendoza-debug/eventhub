const router = require('express').Router();
const { authenticate, optionalAuth } = require('../middlewares/auth');
const authorize = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const internal = require('../middlewares/internal');
const { authLimiter, emailLimiter } = require('../middlewares/rateLimit');
const { ROLES } = require('../utils/constants');
const { idParams } = require('../validators/common');
const av = require('../validators/authValidators');
const ev = require('../validators/eventValidators');
const ov = require('../validators/otherValidators');
const auth = require('../controllers/authController');
const events = require('../controllers/eventController');
const resv = require('../controllers/reservationController');
const admin = require('../controllers/adminController');

const { ADMIN, ORGANIZER, ATTENDEE } = ROLES;
const withId = (extra = {}) => ({ params: idParams, ...extra });

// ---------- Auth ----------
router.post('/auth/register', authLimiter, validate(av.register), auth.register);
router.post('/auth/login', authLimiter, validate(av.login), auth.login);
router.post('/auth/google', authLimiter, validate(av.google), auth.google);
router.post('/auth/refresh', authLimiter, auth.refresh);
router.post('/auth/logout', auth.logout);
router.get('/auth/me', authenticate, auth.me);
router.post('/auth/verify-email', authLimiter, validate(av.verifyEmail), auth.verifyEmail);
router.post('/auth/resend-verification', emailLimiter, validate(av.email), auth.resendVerification);
router.post('/auth/forgot-password', emailLimiter, validate(av.email), auth.forgotPassword);
router.post('/auth/reset-password', authLimiter, validate(av.reset), auth.resetPassword);

// ---------- Categorías ----------
router.get('/categories', admin.listCategories);
router.post('/categories', authenticate, authorize(ADMIN), validate(ov.category), admin.createCategory);
router.put('/categories/:id', authenticate, authorize(ADMIN), validate(withId(ov.category)), admin.updateCategory);
router.delete('/categories/:id', authenticate, authorize(ADMIN), validate(withId()), admin.deleteCategory);

// ---------- Eventos ----------
router.get('/events', validate(ev.list), events.list);
router.get('/events/mine', authenticate, authorize(ORGANIZER, ADMIN), validate(ev.mine), events.mine);
router.post('/events/image-upload-url', authenticate, authorize(ORGANIZER, ADMIN), validate(ev.imageUpload), events.imageUpload);
router.post('/events', authenticate, authorize(ORGANIZER, ADMIN), validate(ev.create), events.create);
router.get('/events/:id', optionalAuth, validate(withId()), events.get);
router.put('/events/:id', authenticate, authorize(ORGANIZER, ADMIN), validate(withId(ev.update)), events.update);
router.post('/events/:id/publish', authenticate, authorize(ORGANIZER, ADMIN), validate(withId()), events.publish);
router.post('/events/:id/cancel', authenticate, authorize(ORGANIZER, ADMIN), validate(withId()), events.cancel);
router.get('/events/:id/reservations', authenticate, authorize(ORGANIZER, ADMIN), validate(withId()), events.reservations);
router.get('/events/:id/comments', optionalAuth, validate(withId()), events.comments);
router.post('/events/:id/comments', authenticate, authorize(ATTENDEE), validate(withId(ov.commentCreate)), events.addComment);
router.post('/events/:id/reports', authenticate, authorize(ORGANIZER, ADMIN), validate(withId(ov.reportCreate)), admin.createReport);

// ---------- Reservaciones y entradas ----------
router.post('/reservations', authenticate, authorize(ATTENDEE), validate(ov.reserve), resv.create);
router.get('/reservations/mine', authenticate, validate(ov.listPaged), resv.mine);
router.post('/reservations/:id/cancel', authenticate, authorize(ATTENDEE), validate(withId()), resv.cancel);
router.get('/reservations/:id/ticket', authenticate, validate(withId()), resv.ticket);
router.get('/tickets/verify/:code', validate(ov.ticketCode), resv.verifyTicket);
router.post('/tickets/validate', authenticate, authorize(ORGANIZER, ADMIN), validate(ov.ticketValidate), resv.validateTicket);

// ---------- Comentarios ----------
router.put('/comments/:id', authenticate, authorize(ATTENDEE), validate(withId(ov.commentUpdate)), admin.updateComment);
router.delete('/comments/:id', authenticate, validate(withId()), admin.deleteComment);
router.patch('/comments/:id/moderate', authenticate, authorize(ADMIN), validate(withId(ov.commentModerate)), admin.moderateComment);

// ---------- Reportes y dashboards ----------
router.get('/reports', authenticate, authorize(ORGANIZER, ADMIN), validate(ov.listPaged), admin.listReports);
router.get('/reports/:id', authenticate, authorize(ORGANIZER, ADMIN), validate(withId()), admin.getReport);
router.get('/stats/organizer', authenticate, authorize(ORGANIZER), admin.organizerStats);
router.get('/stats/admin', authenticate, authorize(ADMIN), admin.adminStats);

// ---------- Administración de usuarios ----------
router.get('/admin/users', authenticate, authorize(ADMIN), validate(ov.userList), admin.listUsers);
router.get('/admin/events', authenticate, authorize(ADMIN), validate(ov.adminEvents), admin.adminEvents);
router.get('/admin/reservations', authenticate, authorize(ADMIN), validate(ov.adminReservations), admin.adminReservations);
router.get('/admin/comments', authenticate, authorize(ADMIN), validate(ov.adminComments), admin.adminComments);
router.patch('/admin/users/:id', authenticate, authorize(ADMIN), validate(withId(ov.userUpdate)), admin.updateUser);

// ---------- Internos (solo las Lambdas de AWS, con secreto compartido) ----------
router.get('/internal/events/:id/report-data', internal, validate(withId()), admin.internalEventData);
router.get('/internal/organizers/report-data', internal, admin.internalOrganizersData);
router.post('/internal/reports', internal, validate(ov.internalRegister), admin.internalRegisterReport);
router.post('/internal/cron/reminders', internal, admin.internalReminders);

module.exports = router;
