// shortcut: counts live in this process's memory, so they reset on restart and are not shared between several
// server processes. Move them to Redis or MongoDB when running more than one.
// A fixed window: each IP address gets `max` requests, then a 429 until `windowMs` after its first one.
export function rateLimit({ windowMs, max }) {
  const hits = new Map(); // ip -> { count, resetAt }

  // Forget windows that have ended, so the map does not keep every address ever seen.
  setInterval(() => {
    const now = Date.now();
    for (const [ip, entry] of hits) if (entry.resetAt <= now) hits.delete(ip);
  }, windowMs).unref(); // unref: this timer alone must not keep the process (or a test run) alive

  return (req, res, next) => {
    const now = Date.now();
    let entry = hits.get(req.ip);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(req.ip, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      res.setHeader('Retry-After', Math.ceil((entry.resetAt - now) / 1000));
      return res.status(429).json({ error: 'Too many requests. Try again in a few minutes.' });
    }
    next();
  };
}
