import mongoose from 'mongoose';

const sessionSchema = new mongoose.Schema({
  // SHA-256 of the cookie token, so a leaked database holds nothing usable as a cookie.
  tokenHash: { type: String, required: true, unique: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  createdAt: { type: Date, default: Date.now, expires: 7 * 24 * 60 * 60 },
});

export default mongoose.model('Session', sessionSchema);
