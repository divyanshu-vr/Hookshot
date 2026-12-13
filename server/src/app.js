import { fileURLToPath } from 'node:url';
import express from 'express';
import capture from './routes/capture.js';
import binsRouter from './routes/bins.js';
import authRouter from './routes/auth.js';
import { notFound, errorHandler } from './middleware/errors.js';
import { loadUser, requireAuth } from './middleware/auth.js';
import { rateLimit } from './middleware/rateLimit.js';

const app = express();

app.disable('x-powered-by');

// Behind a hosting proxy, set TRUST_PROXY to the number of proxies in front of the app (usually 1), so req.ip is
// the visitor's address. Never `true`: that would trust any X-Forwarded-For header a client makes up.
const proxyHops = Number(process.env.TRUST_PROXY);
if (Number.isInteger(proxyHops) && proxyHops > 0) app.set('trust proxy', proxyHops);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // The page may load only this site's own files, and no other site may show it in a frame (clickjacking).
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  );
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

// Before any JSON parser: every body is read as raw text, so what is stored is exactly what was sent.
app.use(
  '/h/:binId',
  rateLimit({ windowMs: 60 * 1000, max: 120 }),
  express.text({ type: () => true, limit: '100kb' }),
  capture,
);

// Signup and login run scrypt, which is slow on purpose, so they are limited per IP before anything else runs.
app.use(['/api/auth/signup', '/api/auth/login'], rateLimit({ windowMs: 15 * 60 * 1000, max: 50 }));

// No cors(): JSON bodies from another site need a preflight this server never approves, which with SameSite=Strict is the CSRF protection.
app.use('/api', express.json(), loadUser);
app.use('/api/auth', authRouter);
app.use('/api/bins', requireAuth, binsRouter);

// In production one process serves the built client too, so the page, /api and /h share one origin, which the
// cookie settings rely on. Run `npm run build` first.
if (process.env.NODE_ENV === 'production') {
  const dist = fileURLToPath(new URL('../../client/dist/', import.meta.url));
  app.use(express.static(dist));
  // Any other GET outside /api and /h is a page of the app (/login, /b/<id>), which the client's router draws.
  app.get(/^\/(?!api\/|h\/)/, (req, res) => res.sendFile('index.html', { root: dist }));
}

app.use(notFound);
app.use(errorHandler);

export default app;
