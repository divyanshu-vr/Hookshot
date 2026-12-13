import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import Bin from '../src/models/Bin.js';
import CapturedRequest from '../src/models/CapturedRequest.js';
import { MAX_BINS_PER_USER } from '../src/routes/bins.js';
import { MAX_REQUESTS_PER_BIN } from '../src/routes/capture.js';
import { base, setup, signUp, teardown } from './helpers.js';

const ID_PATTERN = /^[\w-]{12}$/;
// The signed-up user every test acts as. Capture calls never send it: webhook senders do not log in.
let user;
let cookie;

// One hook, not two: top-level before hooks start at once, without waiting for each other.
before(async () => {
  await setup();
  ({ user, cookie } = await signUp());
});
after(teardown);

async function createBin(body, as = cookie) {
  const res = await fetch(`${base}/api/bins`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: as },
    body: JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}

// Reads until ': connected', so whatever the test does next happens after the stream's listeners are in place.
async function openStream(binId, as = cookie) {
  const res = await fetch(`${base}/api/bins/${binId}/stream`, { headers: { Cookie: as } });
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  while (!text.includes('\n\n')) text += decoder.decode((await reader.read()).value, { stream: true });
  return reader;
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

  const requests = await (await fetch(`${base}/api/bins/${bin._id}/requests`, { headers: { Cookie: cookie } })).json();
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

  const requests = await (await fetch(`${base}/api/bins/${bin._id}/requests`, { headers: { Cookie: cookie } })).json();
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
    fetch(`${base}/api/bins/nosuchbin123`, { headers: { Cookie: cookie } }),
    fetch(`${base}/api/nope`),
  ]);
  for (const res of responses) {
    assert.equal(res.status, 404);
    assert.equal(res.headers.get('x-powered-by'), null);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.match(res.headers.get('content-security-policy'), /frame-ancestors 'none'|sandbox/);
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
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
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
  const clear = await fetch(`${base}/api/bins/${bin._id}/requests`, { method: 'DELETE', headers: { Cookie: cookie } });
  assert.equal(clear.status, 204);
  assert.equal((await fetch(`${base}/h/${bin._id}`)).status, 200);
});

test('deleting a bin deletes its requests', async () => {
  const { data: bin } = await createBin({});
  assert.equal((await fetch(`${base}/h/${bin._id}`)).status, 200);

  assert.equal((await fetch(`${base}/api/bins/${bin._id}`, { method: 'DELETE', headers: { Cookie: cookie } })).status, 204);
  assert.equal((await fetch(`${base}/api/bins/${bin._id}`, { headers: { Cookie: cookie } })).status, 404);
  assert.equal(await CapturedRequest.countDocuments({ binId: bin._id }), 0);
});

// The timeout turns a missing event into a failure instead of a hang.
test('streams captured requests live', { timeout: 10_000 }, async () => {
  const { data: bin } = await createBin({});
  const res = await fetch(`${base}/api/bins/${bin._id}/stream`, { headers: { Cookie: cookie } });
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
  const reader = await openStream(bin._id);

  assert.equal((await fetch(`${base}/api/bins/${bin._id}`, { method: 'DELETE', headers: { Cookie: cookie } })).status, 204);
  // Finishes only when the server ends the stream; otherwise the timeout fails the test.
  while (!(await reader.read()).done);
});

test('logging out ends the open streams of that user', { timeout: 10_000 }, async () => {
  // Its own user, so logging out does not end the session the other tests use.
  const { cookie: own } = await signUp();
  const { data: bin } = await createBin({}, own);
  const reader = await openStream(bin._id, own);

  assert.equal((await fetch(`${base}/api/auth/logout`, { method: 'POST', headers: { Cookie: own } })).status, 204);
  while (!(await reader.read()).done);
});

test('every bins route needs a login', async () => {
  const { data: bin } = await createBin({});
  const responses = await Promise.all([
    fetch(`${base}/api/bins`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }),
    fetch(`${base}/api/bins`),
    fetch(`${base}/api/bins/${bin._id}`),
    fetch(`${base}/api/bins/${bin._id}/stream`),
  ]);
  for (const res of responses) {
    assert.equal(res.status, 401);
    assert.deepEqual(await res.json(), { error: 'Please log in' });
  }
});

test("another user's bin answers 404 everywhere and is left untouched", async () => {
  const { data: bin } = await createBin({ name: 'A' });
  assert.equal((await fetch(`${base}/h/${bin._id}`)).status, 200);

  const { cookie: other } = await signUp();
  const asOther = { headers: { Cookie: other } };
  const responses = await Promise.all([
    fetch(`${base}/api/bins/${bin._id}`, asOther),
    fetch(`${base}/api/bins/${bin._id}`, { method: 'DELETE', ...asOther }),
    fetch(`${base}/api/bins/${bin._id}/requests`, asOther),
    fetch(`${base}/api/bins/${bin._id}/requests`, { method: 'DELETE', ...asOther }),
    fetch(`${base}/api/bins/${bin._id}/stream`, asOther),
    fetch(`${base}/api/bins/${bin._id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: other },
      body: JSON.stringify({ replyStatus: 500, replyBody: 'taken over' }),
    }),
  ]);
  for (const res of responses) {
    assert.equal(res.status, 404);
    assert.deepEqual(await res.json(), { error: 'Bin not found or expired' });
  }
  assert.deepEqual(await (await fetch(`${base}/api/bins`, asOther)).json(), []);

  const mine = await (await fetch(`${base}/api/bins`, { headers: { Cookie: cookie } })).json();
  assert.ok(mine.some((b) => b._id === bin._id));
  assert.equal(await CapturedRequest.countDocuments({ binId: bin._id }), 1);
});

test('ignores an owner chosen by the client', async () => {
  const { user: other } = await signUp();
  const { status, data: bin } = await createBin({ name: 'x', owner: other.id });
  assert.equal(status, 201);
  assert.equal(bin.owner, user.id);
});

test('a bin replies with the status and body its owner chose, only ever as JSON or text', async () => {
  const { data: bin } = await createBin({});
  const setReply = (reply) =>
    fetch(`${base}/api/bins/${bin._id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify(reply),
    });

  // The default reply, with the header the page's test button looks for.
  const plain = await fetch(`${base}/h/${bin._id}`);
  assert.equal(plain.status, 200);
  assert.equal(plain.headers.get('hookshot-request-id'), (await plain.json()).id);

  for (const bad of [
    { replyStatus: 199, replyBody: '' },
    { replyStatus: 600, replyBody: '' },
    { replyStatus: '201', replyBody: '' },
    { replyStatus: 201.5, replyBody: '' },
    { replyStatus: 201 },
    { replyStatus: 201, replyBody: 'a'.repeat(10_001) },
  ]) {
    assert.equal((await setReply(bad)).status, 400, JSON.stringify(bad).slice(0, 60));
  }

  const saved = await setReply({ replyStatus: 201, replyBody: '{"received":true}' });
  assert.equal(saved.status, 200);
  assert.equal((await saved.json()).replyStatus, 201);
  const json = await fetch(`${base}/h/${bin._id}`, { method: 'POST', body: 'x' });
  assert.equal(json.status, 201);
  assert.match(json.headers.get('content-type'), /^application\/json/);
  assert.deepEqual(await json.json(), { received: true });

  // HTML the owner typed is sent as plain text, in a sandbox, so it can never run as a page of this site.
  assert.equal((await setReply({ replyStatus: 500, replyBody: '<script>alert(1)</script>' })).status, 200);
  const html = await fetch(`${base}/h/${bin._id}`);
  assert.equal(html.status, 500);
  assert.match(html.headers.get('content-type'), /^text\/plain/);
  assert.match(html.headers.get('content-security-policy'), /sandbox/);
  assert.equal(await html.text(), '<script>alert(1)</script>');

  // All three captures were stored, whatever status the reply had.
  assert.equal(await CapturedRequest.countDocuments({ binId: bin._id }), 3);
});

test('deletes one captured request, and only through its own bin', async () => {
  const { data: bin } = await createBin({});
  const { data: otherBin } = await createBin({});
  const { id: keep } = await (await fetch(`${base}/h/${bin._id}/keep`)).json();
  const { id: remove } = await (await fetch(`${base}/h/${bin._id}/remove`)).json();
  const del = (binId, requestId) =>
    fetch(`${base}/api/bins/${binId}/requests/${requestId}`, { method: 'DELETE', headers: { Cookie: cookie } });

  assert.equal((await del(otherBin._id, remove)).status, 404);
  assert.equal((await del(bin._id, 'not-an-object-id')).status, 404);
  assert.equal((await del(bin._id, remove)).status, 204);
  assert.equal((await del(bin._id, remove)).status, 404);

  const left = await (await fetch(`${base}/api/bins/${bin._id}/requests`, { headers: { Cookie: cookie } })).json();
  assert.deepEqual(
    left.map((r) => r._id),
    [keep],
  );
});

test(`an account holds at most ${MAX_BINS_PER_USER} bins`, async () => {
  // Its own user, so the bins the other tests create do not count.
  const { user: own, cookie: ownCookie } = await signUp();
  await Bin.insertMany(Array.from({ length: MAX_BINS_PER_USER }, () => ({ owner: own.id })));

  const { status, data } = await createBin({}, ownCookie);
  assert.equal(status, 409);
  assert.match(data.error, /Delete one to create another/);
});
