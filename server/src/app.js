import express from 'express';
import capture from './routes/capture.js';
import binsRouter from './routes/bins.js';
import { notFound, errorHandler } from './middleware/errors.js';

const app = express();

app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});

// Before any JSON parser: every body is read as raw text, so what is stored is exactly what was sent.
app.use('/h/:binId', express.text({ type: () => true, limit: '100kb' }), capture);

app.use('/api', express.json());
app.use('/api/bins', binsRouter);

app.use(notFound);
app.use(errorHandler);

export default app;
