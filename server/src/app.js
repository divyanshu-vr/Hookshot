import express from 'express';
import capture from './routes/capture.js';
import binsRouter from './routes/bins.js';
import authRouter from './routes/auth.js';
import { notFound, errorHandler } from './middleware/errors.js';
import { loadUser, requireAuth } from './middleware/auth.js';

const app = express();

app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});

// Before any JSON parser: every body is read as raw text, so what is stored is exactly what was sent.
app.use('/h/:binId', express.text({ type: () => true, limit: '100kb' }), capture);

// No cors(): JSON bodies from another site need a preflight this server never approves, which with SameSite=Strict is the CSRF protection.
app.use('/api', express.json(), loadUser);
app.use('/api/auth', authRouter);
app.use('/api/bins', requireAuth, binsRouter);

app.use(notFound);
app.use(errorHandler);

export default app;
