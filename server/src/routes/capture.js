import Bin from '../models/Bin.js';
import CapturedRequest from '../models/CapturedRequest.js';
import events from '../events.js';

export const MAX_REQUESTS_PER_BIN = 200;

export default async function capture(req, res) {
  const { binId } = req.params;

  if (!(await Bin.exists({ _id: binId }))) {
    return res.status(404).json({ error: 'Bin not found' });
  }

  // Soft cap: two requests racing past this check can overshoot by one or two.
  if ((await CapturedRequest.countDocuments({ binId })) >= MAX_REQUESTS_PER_BIN) {
    return res
      .status(429)
      .json({ error: `Bin is full (${MAX_REQUESTS_PER_BIN} requests). Clear it to capture more.` });
  }

  const captured = await CapturedRequest.create({
    binId,
    method: req.method,
    url: req.url,
    headers: { ...req.headers },
    // Express 5 leaves req.body undefined when no body was sent.
    body: typeof req.body === 'string' ? req.body : '',
    ip: req.ip,
  });

  events.emit(binId, captured);
  res.json({ ok: true, id: captured._id });
}
