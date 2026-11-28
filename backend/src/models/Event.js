const mongoose = require('mongoose');
const { EVENT_STATUS } = require('../utils/constants');

const eventSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, required: true, trim: true, maxlength: 4000 },
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true, index: true },
    imageKey: { type: String }, // llave del objeto en S3
    location: { type: String, required: true, trim: true, maxlength: 200 },
    date: { type: Date, required: true, index: true },
    capacity: { type: Number, required: true, min: 1 },
    availableSpots: { type: Number, required: true, min: 0 },
    price: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: Object.values(EVENT_STATUS), default: EVENT_STATUS.DRAFT, index: true },
    organizer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    ratingAvg: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

eventSchema.index({ name: 'text', description: 'text', location: 'text' });
eventSchema.index({ status: 1, date: 1 });

module.exports = mongoose.model('Event', eventSchema);
