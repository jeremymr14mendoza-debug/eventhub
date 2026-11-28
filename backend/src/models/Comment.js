const mongoose = require('mongoose');

const commentSchema = new mongoose.Schema(
  {
    event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    text: { type: String, trim: true, maxlength: 1000, default: '' },
    hidden: { type: Boolean, default: false }, // moderación
  },
  { timestamps: true }
);
commentSchema.index({ event: 1, user: 1 }, { unique: true }); // una reseña por usuario y evento

module.exports = mongoose.model('Comment', commentSchema);
