import mongoose from 'mongoose';

const capturedRequestSchema = new mongoose.Schema({
  binId: { type: String, required: true },
  method: { type: String, required: true },
  url: { type: String, required: true },
  // Header names are chosen by the sender, so there is no fixed shape.
  headers: { type: mongoose.Schema.Types.Mixed, default: {} },
  body: { type: String, default: '' },
  ip: String,
  createdAt: { type: Date, default: Date.now, expires: 24 * 60 * 60 },
});

// Serves the list query, the per-bin count and the per-bin delete.
capturedRequestSchema.index({ binId: 1, createdAt: -1, _id: -1 });

export default mongoose.model('CapturedRequest', capturedRequestSchema);
