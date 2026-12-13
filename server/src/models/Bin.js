import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';

const binSchema = new mongoose.Schema({
  // The id is the bin's only access control, so it must be unguessable.
  _id: { type: String, default: () => randomBytes(9).toString('base64url') },
  name: {
    type: String,
    trim: true,
    maxlength: [60, 'Name must be 60 characters or fewer'],
    default: '',
  },
  createdAt: { type: Date, default: Date.now, expires: 7 * 24 * 60 * 60 },
});

export default mongoose.model('Bin', binSchema);
