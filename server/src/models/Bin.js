import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';

const binSchema = new mongoose.Schema({
  // The id is the capture URL's only access control, so it must be unguessable.
  _id: { type: String, default: () => randomBytes(9).toString('base64url') },
  name: {
    type: String,
    trim: true,
    maxlength: [60, 'Name must be 60 characters or fewer'],
    default: '',
  },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  // What every capture is answered with. An empty body keeps the default { ok, id } JSON reply.
  replyStatus: { type: Number, default: 200, min: 200, max: 599 },
  replyBody: {
    type: String,
    default: '',
    maxlength: [10_000, 'Reply body must be 10,000 characters or fewer'],
  },
  createdAt: { type: Date, default: Date.now, expires: 7 * 24 * 60 * 60 },
});

// Serves the "my bins" list, newest first.
binSchema.index({ owner: 1, createdAt: -1 });

export default mongoose.model('Bin', binSchema);
