export function notFound(req, res) {
  res.status(404).json({ error: `No route for ${req.method} ${req.originalUrl}` });
}

// Express recognises an error handler by its four arguments, so `next` must stay.
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({ error: messages.join('; ') });
  }

  // body-parser's own errors: malformed JSON 400, body too large 413, bad charset or encoding 415.
  if (err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ error: err.message });
  }

  // A unique-index violation. The only unique field a client can collide on is the email.
  if (err.code === 11000) {
    return res.status(409).json({ error: 'An account with this email already exists' });
  }

  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server' });
}
