import { Router } from 'express';
import Bin from '../models/Bin.js';
import CapturedRequest from '../models/CapturedRequest.js';
import events from '../events.js';

const router = Router();

router.param('id', async (req, res, next, id) => {
  // Someone else's bin gets the same 404 as a missing one: a 403 would confirm it exists.
  req.bin = await Bin.findOne({ _id: id, owner: req.user._id });
  if (!req.bin) return res.status(404).json({ error: 'Bin not found or expired' });
  next();
});

router.get('/', async (req, res) => {
  const bins = await Bin.find({ owner: req.user._id }).sort({ createdAt: -1 });
  res.json(bins);
});

router.post('/', async (req, res) => {
  // Only the name comes from the client: it must not choose _id, owner or createdAt.
  const bin = await Bin.create({ name: req.body?.name, owner: req.user._id });
  res.status(201).json(bin);
});

router.get('/:id', (req, res) => {
  res.json(req.bin);
});

router.delete('/:id', async (req, res) => {
  await CapturedRequest.deleteMany({ binId: req.bin._id });
  await req.bin.deleteOne();
  // Ends this bin's open streams, so other tabs reconnect, get a 404 and show "Disconnected".
  events.emit(`${req.bin._id}:deleted`);
  res.status(204).end();
});

router.get('/:id/requests', async (req, res) => {
  // The _id tiebreak keeps the order stable when two requests share a millisecond.
  const requests = await CapturedRequest.find({ binId: req.bin._id }).sort({ createdAt: -1, _id: -1 });
  res.json(requests);
});

router.delete('/:id/requests', async (req, res) => {
  await CapturedRequest.deleteMany({ binId: req.bin._id });
  res.status(204).end();
});

router.get('/:id/stream', (req, res) => {
  const binId = req.bin._id;
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });

  const send = (captured) => res.write(`data: ${JSON.stringify(captured)}\n\n`);
  const end = () => res.end();
  const logout = `${req.user._id}:logout`;
  events.on(binId, send);
  events.on(`${binId}:deleted`, end);
  events.on(logout, end);
  res.on('close', () => {
    events.off(binId, send);
    events.off(`${binId}:deleted`, end);
    events.off(logout, end);
  });

  // An SSE comment: flushes the headers so the browser fires `open`, and tells tests the listener is in place.
  res.write(': connected\n\n');
});

export default router;
