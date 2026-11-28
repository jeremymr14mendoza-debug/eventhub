const mongoose = require('mongoose');

const reportSchema = new mongoose.Schema(
  {
    organizer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event' },
    format: { type: String, enum: ['csv', 'pdf'], required: true },
    key: { type: String, required: true },
    filename: String,
    size: Number,
    source: { type: String, enum: ['manual', 'cron'], default: 'manual' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Report', reportSchema);
