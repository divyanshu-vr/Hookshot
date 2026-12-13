import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  // unique builds an index, not a validator: a duplicate fails with MongoDB error 11000.
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  failedLogins: { type: Number, default: 0 },
  lockedUntil: Date,
  createdAt: { type: Date, default: Date.now },
});

export default mongoose.model('User', userSchema);
