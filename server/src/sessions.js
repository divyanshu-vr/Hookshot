import { createHash, randomBytes } from 'node:crypto';
import Session from './models/Session.js';
import User from './models/User.js';

const COOKIE = 'hookshot_sid';
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const cookieOptions = {
  httpOnly: true, // page JavaScript cannot read it
  sameSite: 'strict', // never sent on requests started by another site
  secure: process.env.NODE_ENV === 'production', // HTTPS only once deployed
  path: '/api', // never sent to /h/, so it is never captured into a bin
};

const sha256 = (token) => createHash('sha256').update(token).digest('hex');

export async function startSession(res, userId) {
  const token = randomBytes(32).toString('base64url');
  await Session.create({ tokenHash: sha256(token), userId });
  res.cookie(COOKIE, token, { ...cookieOptions, maxAge: SESSION_MS });
}

// Express 5 does not parse cookies, and this is the only one the app reads.
function readToken(req) {
  const pair = req.headers.cookie?.split(/;\s*/).find((part) => part.startsWith(`${COOKIE}=`));
  return pair?.slice(COOKIE.length + 1);
}

export async function findSessionUser(req) {
  const token = readToken(req);
  if (!token) return null;
  // MongoDB's TTL task runs only about once a minute, so the age is checked here too.
  const session = await Session.findOne({
    tokenHash: sha256(token),
    createdAt: { $gt: new Date(Date.now() - SESSION_MS) },
  });
  if (!session) return null;
  return User.findById(session.userId);
}

export async function endSession(req, res) {
  const token = readToken(req);
  if (token) await Session.deleteOne({ tokenHash: sha256(token) });
  // The options must match the ones the cookie was set with, or the browser keeps it.
  res.clearCookie(COOKIE, cookieOptions);
}
