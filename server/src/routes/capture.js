import Bin from '../models/Bin.js';
import CapturedRequest from '../models/CapturedRequest.js';
import events from '../events.js';

export const MAX_REQUESTS_PER_BIN = 200;

function isJson(text) {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

export default async function capture(req, res) {
  const { binId } = req.params;
  // A bin's reply is chosen by its owner but served from this site, so it must never run as a page here.
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");

  const bin = await Bin.findById(binId);
  if (!bin) {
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

  // The reply can have any status, so this header is how the page's test button knows the request was stored.
  res.setHeader('Hookshot-Request-Id', captured._id.toString());
  if (!bin.replyBody) return res.status(bin.replyStatus).json({ ok: true, id: captured._id });
  // Only JSON or plain text, never HTML: with nosniff, the browser shows either one as text.
  res.status(bin.replyStatus).type(isJson(bin.replyBody) ? 'application/json' : 'text/plain').send(bin.replyBody);
}
