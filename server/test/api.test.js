import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import mongoose from 'mongoose';
import app from '../src/app.js';
import Bin from '../src/models/Bin.js';
import CapturedRequest from '../src/models/CapturedRequest.js';
import { MAX_REQUESTS_PER_BIN } from '../src/routes/capture.js';

const ID_PATTERN = /^[\w-]{12}$/;
const binIds = [];
let server;
let base;

before(async () => {
  await mongoose.connect(process.env.MONGODB_TEST_URI || 'mongodb://127.0.0.1:27017/hookshot_test');
  server = app.listen(0);
  await once(server, 'listening');
  base = `http://localhost:${server.address().port}`;
});

after(async () => {
  // Delete only what these tests created: the database may hold other data.
  await CapturedRequest.deleteMany({ binId: { $in: binIds } });
  await Bin.deleteMany({ _id: { $in: binIds } });
  // Open streams keep sockets alive, so the process would hang without this.
  server.closeAllConnections();
  server.close();
  await mongoose.disconnect();
});

async function createBin(body) {
  const res = await fetch(`${base}/api/bins`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (res.status === 201) binIds.push(data._id);
  return { status: res.status, data };
}

test('captures method, path, query, headers and the raw body', async () => {
  const { status, data: bin } = await createBin({ name: '  Stripe test  ' });
  assert.equal(status, 201);
  assert.equal(bin.name, 'Stripe test');
  assert.match(bin._id, ID_PATTERN);

  const res = await fetch(`${base}/h/${bin._id}/orders/42?source=test&user.name=a`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Dotted.Header': 'yes', $Dollar: 'b' },
    body: '{"hello":"world"}',
  });
  assert.equal(res.status, 200);

  const requests = await (await fetch(`${base}/api/bins/${bin._id}/requests`)).json();
  assert.equal(requests.length, 1);
  const [captured] = requests;
  assert.equal(captured.method, 'POST');
  assert.equal(captured.url, '/orders/42?source=test&user.name=a');
  assert.equal(captured.headers['content-type'], 'application/json');
  assert.equal(captured.headers['x-dotted.header'], 'yes');
  assert.equal(captured.headers['$dollar'], 'b');
  assert.equal(captured.body, '{"hello":"world"}');
});

test('stores requests without a body, newest first', async () => {
  const { data: bin } = await createBin({});
  assert.equal((await fetch(`${base}/h/${bin._id}`)).status, 200);
  assert.equal((await fetch(`${base}/h/${bin._id}/second`, { method: 'DELETE' })).status, 200);

  const requests = await (await fetch(`${base}/api/bins/${bin._id}/requests`)).json();
  assert.deepEqual(
    requests.map((r) => [r.method, r.url, r.body]),
    [
      ['DELETE', '/second', ''],
      ['GET', '/', ''],
    ],
  );
});

test('unknown bins and routes return 404 with the security headers', async () => {
  const responses = await Promise.all([
    fetch(`${base}/h/nosuchbin123`, { method: 'POST', body: 'x' }),
    fetch(`${base}/api/bins/nosuchbin123`),
    fetch(`${base}/api/nope`),
  ]);
  for (const res of responses) {
    assert.equal(res.status, 404);
    assert.equal(res.headers.get('x-powered-by'), null);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(typeof (await res.json()).error, 'string');
  }
});

test('rejects bad names, malformed JSON and oversized bodies', async () => {
  const tooLong = await createBin({ name: 'a'.repeat(61) });
  assert.equal(tooLong.status, 400);
  assert.match(tooLong.data.error, /60 characters/);

  assert.equal((await createBin({ name: { nested: true } })).status, 400);

  const malformed = await fetch(`${base}/api/bins`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{not json',
  });
  assert.equal(malformed.status, 400);

  const { data: bin } = await createBin({});
  const tooBig = await fetch(`${base}/h/${bin._id}`, { method: 'POST', body: 'a'.repeat(101 * 1024) });
  assert.equal(tooBig.status, 413);
  assert.equal(await CapturedRequest.countDocuments({ binId: bin._id }), 0);
});

test('ignores an _id and createdAt chosen by the client', async () => {
  const { status, data: bin } = await createBin({ _id: 'chosen-by-me', createdAt: '2000-01-01T00:00:00Z' });
  assert.equal(status, 201);
  assert.match(bin._id, ID_PATTERN);
  assert.notEqual(bin._id, 'chosen-by-me');
  assert.ok(Date.now() - Date.parse(bin.createdAt) < 60_000);
});

test('refuses captures when a bin is full, until it is cleared', async () => {
  const { data: bin } = await createBin({});
  await CapturedRequest.insertMany(
    Array.from({ length: MAX_REQUESTS_PER_BIN }, () => ({ binId: bin._id, method: 'GET', url: '/' })),
  );

  assert.equal((await fetch(`${base}/h/${bin._id}`)).status, 429);
  assert.equal((await fetch(`${base}/api/bins/${bin._id}/requests`, { method: 'DELETE' })).status, 204);
  assert.equal((await fetch(`${base}/h/${bin._id}`)).status, 200);
});

test('deleting a bin deletes its requests', async () => {
  const { data: bin } = await createBin({});
  assert.equal((await fetch(`${base}/h/${bin._id}`)).status, 200);

  assert.equal((await fetch(`${base}/api/bins/${bin._id}`, { method: 'DELETE' })).status, 204);
  assert.equal((await fetch(`${base}/api/bins/${bin._id}`)).status, 404);
  assert.equal(await CapturedRequest.countDocuments({ binId: bin._id }), 0);
});

// The timeout turns a missing event into a failure instead of a hang.
test('streams captured requests live', { timeout: 10_000 }, async () => {
  const { data: bin } = await createBin({});
  const res = await fetch(`${base}/api/bins/${bin._id}/stream`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'text/event-stream');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  // A network chunk is not guaranteed to be one message, so read until a blank line ends one.
  async function nextMessage() {
    while (!buffer.includes('\n\n')) {
      const { value, done } = await reader.read();
      assert.equal(done, false, 'stream ended before a full message');
      buffer += decoder.decode(value, { stream: true });
    }
    const end = buffer.indexOf('\n\n');
    const message = buffer.slice(0, end);
    buffer = buffer.slice(end + 2);
    return message;
  }

  assert.equal(await nextMessage(), ': connected');

  const captureRes = await fetch(`${base}/h/${bin._id}/live`, { method: 'PUT', body: 'ping' });
  assert.equal(captureRes.status, 200);

  const message = await nextMessage();
  assert.ok(message.startsWith('data: '));
  const captured = JSON.parse(message.slice('data: '.length));
  assert.equal(captured.method, 'PUT');
  assert.equal(captured.url, '/live');
  assert.equal(captured.body, 'ping');

  await reader.cancel();
});

test('deleting a bin ends its open streams', { timeout: 10_000 }, async () => {
  const { data: bin } = await createBin({});
  const res = await fetch(`${base}/api/bins/${bin._id}/stream`);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();

  // Wait for ': connected', so the delete happens after the stream's listeners are in place.
  let text = '';
  while (!text.includes('\n\n')) text += decoder.decode((await reader.read()).value, { stream: true });

  assert.equal((await fetch(`${base}/api/bins/${bin._id}`, { method: 'DELETE' })).status, 204);
  // Finishes only when the server ends the stream; otherwise the timeout fails the test.
  while (!(await reader.read()).done);
});
