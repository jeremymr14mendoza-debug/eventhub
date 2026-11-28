const mongoose = require('mongoose');
const { RESERVATION_STATUS } = require('../utils/constants');

const reservationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    quantity: { type: Number, required: true, min: 1 },
    totalPrice: { type: Number, required: true, min: 0 },
    status: { type: String, enum: Object.values(RESERVATION_STATUS), default: RESERVATION_STATUS.CONFIRMED },
    ticketCode: { type: String, required: true, unique: true },
    usedAt: { type: Date, default: null },
    cancelledAt: Date,
    reminderSent: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Un usuario solo puede tener UNA reservación confirmada por evento.
// Segunda barrera contra duplicados, incluso si dos requests llegan al mismo tiempo.
reservationSchema.index(
  { user: 1, event: 1 },
  { unique: true, partialFilterExpression: { status: RESERVATION_STATUS.CONFIRMED } }
);

module.exports = mongoose.model('Reservation', reservationSchema);
