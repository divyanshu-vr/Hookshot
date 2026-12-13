import { findSessionUser } from '../sessions.js';

export async function loadUser(req, res, next) {
  req.user = await findSessionUser(req);
  next();
}

export function requireAuth(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please log in' });
  next();
}
