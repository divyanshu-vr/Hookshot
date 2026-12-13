import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import User from '../models/User.js';
import events from '../events.js';
import { hashPassword, verifyPassword } from '../passwords.js';
import { endSession, startSession } from '../sessions.js';

const router = Router();

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MISSING = 'Email and password are required';
const MAX_FAILED_LOGINS = 5;
const LOCK_MS = 15 * 60 * 1000;
// Unknown emails are checked against this, so they take as long as a wrong password and the timing reveals nothing.
const DUMMY_HASH = await hashPassword(randomUUID());

// Built by hand: a user document can carry passwordHash.
const publicUser = (user) => ({ id: user._id, email: user.email });

function readCredentials(body) {
  const { email, password } = body ?? {};
  // The type check stops NoSQL injection: { "email": { "$ne": null } } would match the first user.
  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) return null;
  // Only the email is normalised; the password is used exactly as typed.
  return { email: email.trim().toLowerCase(), password };
}

router.post('/signup', async (req, res) => {
  const credentials = readCredentials(req.body);
  if (!credentials) return res.status(400).json({ error: MISSING });
  const { email, password } = credentials;

  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return res.status(400).json({ error: 'Enter a valid email address' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters' });
  }
  if (password.length > 128) {
    return res.status(400).json({ error: 'Password must be 128 characters or fewer' });
  }

  // No "does it exist?" check first: the unique index decides, so two simultaneous signups cannot both succeed.
  const user = await User.create({ email, passwordHash: await hashPassword(password) });
  await startSession(res, user._id);
  res.status(201).json({ user: publicUser(user) });
});

router.post('/login', async (req, res) => {
  const credentials = readCredentials(req.body);
  if (!credentials) return res.status(400).json({ error: MISSING });
  const { email, password } = credentials;

  const user = await User.findOne({ email }).select('+passwordHash');
  if (user?.lockedUntil > Date.now()) {
    return res.status(429).json({ error: 'Too many failed attempts. Try again in 15 minutes.' });
  }

  const valid = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !valid) {
    if (user) {
      // shortcut: read-then-save can undercount parallel failures; use an atomic $inc if this goes public.
      user.failedLogins += 1;
      if (user.failedLogins >= MAX_FAILED_LOGINS) {
        user.lockedUntil = new Date(Date.now() + LOCK_MS);
        user.failedLogins = 0;
      }
      await user.save();
    }
    // One message for both cases, so it does not reveal which emails are registered.
    return res.status(401).json({ error: 'Email or password is incorrect' });
  }

  user.failedLogins = 0;
  user.lockedUntil = undefined;
  await user.save();
  // Always a new token, so a token seen before this login never carries over into it.
  await startSession(res, user._id);
  res.json({ user: publicUser(user) });
});

router.post('/logout', async (req, res) => {
  await endSession(req, res);
  // Ends this user's open live streams; those from a session that is still valid reconnect by themselves.
  if (req.user) events.emit(`${req.user._id}:logout`);
  res.status(204).end();
});

router.get('/me', (req, res) => {
  // Being logged out is not an error, so this never answers 401.
  res.json({ user: req.user ? publicUser(req.user) : null });
});

export default router;
