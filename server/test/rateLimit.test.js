import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rateLimit } from '../src/middleware/rateLimit.js';

// Runs the middleware once for an IP, with a stand-in for Express's res that records what it is given.
function call(limit, ip) {
  const res = {
    headers: {},
    setHeader(name, value) {
      this.headers[name] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  let passed = false;
  limit({ ip }, res, () => {
    passed = true;
  });
  return { passed, res };
}

test('lets max requests through per IP, then answers 429 with Retry-After', () => {
  const limit = rateLimit({ windowMs: 60_000, max: 2 });
  assert.equal(call(limit, '203.0.113.1').passed, true);
  assert.equal(call(limit, '203.0.113.1').passed, true);

  const third = call(limit, '203.0.113.1');
  assert.equal(third.passed, false);
  assert.equal(third.res.statusCode, 429);
  assert.equal(third.res.headers['Retry-After'], 60);
  assert.equal(typeof third.res.body.error, 'string');

  // Another address has its own count.
  assert.equal(call(limit, '203.0.113.2').passed, true);
});

test('a new window starts once the old one has passed', (t) => {
  // Mocked clock: the test moves time forward instead of waiting.
  t.mock.timers.enable({ apis: ['Date', 'setInterval'] });
  const limit = rateLimit({ windowMs: 1000, max: 1 });
  assert.equal(call(limit, '203.0.113.1').passed, true);
  assert.equal(call(limit, '203.0.113.1').passed, false);

  t.mock.timers.tick(1000);
  assert.equal(call(limit, '203.0.113.1').passed, true);
});
