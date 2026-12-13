import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import Session from '../src/models/Session.js';
import User from '../src/models/User.js';
import { hashPassword, verifyPassword } from '../src/passwords.js';
import { PASSWORD, base, setup, signUp, teardown } from './helpers.js';

before(setup);
after(teardown);

function post(path, body, cookie) {
  return fetch(`${base}/api/auth${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }) },
    body: JSON.stringify(body),
  });
}

async function me(cookie) {
  const res = await fetch(`${base}/api/auth/me`, cookie ? { headers: { Cookie: cookie } } : {});
  assert.equal(res.status, 200);
  return res.json();
}

const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const unknownEmail = () => `nobody-${randomUUID()}@example.com`;

test('passwords: the right one verifies, a wrong one does not, and every hash has its own salt', async () => {
  const stored = await hashPassword(PASSWORD);
  assert.equal(await verifyPassword(PASSWORD, stored), true);
  assert.equal(await verifyPassword('wrong-password', stored), false);
  assert.notEqual(await hashPassword(PASSWORD), stored);
});

test('signup returns only id and email, sets a safe cookie, and stores only hashes', async () => {
  const { user, cookie, setCookie } = await signUp();
  assert.deepEqual(Object.keys(user).sort(), ['email', 'id']);

  for (const attribute of ['HttpOnly', 'SameSite=Strict', 'Path=/api', 'Max-Age=604800']) {
    assert.ok(setCookie.includes(attribute), `${attribute} missing from ${setCookie}`);
  }
  assert.doesNotMatch(setCookie, /;\s*Secure/i);

  const stored = await User.findById(user.id).select('+passwordHash');
  assert.notEqual(stored.passwordHash, PASSWORD);
  assert.match(stored.passwordHash, /^[0-9a-f]{32}:[0-9a-f]{128}$/);

  const token = cookie.slice('hookshot_sid='.length);
  const session = await Session.findOne({ userId: user.id });
  assert.notEqual(session.tokenHash, token);
  assert.equal(session.tokenHash, sha256(token));
});

test('the email is stored trimmed and lowercased, so another case is a duplicate', async () => {
  const id = randomUUID();
  const { user } = await signUp(`  Mixed-${id}@Example.COM `);
  assert.equal((await User.findById(user.id)).email, `mixed-${id}@example.com`);

  const again = await post('/signup', { email: `MIXED-${id}@example.com`, password: PASSWORD });
  assert.equal(again.status, 409);
  assert.deepEqual(await again.json(), { error: 'An account with this email already exists' });
});

test('missing, non-string and invalid credentials get 400 with the right message', async () => {
  const cases = [
    ['/signup', {}, 'Email and password are required'],
    ['/signup', { email: unknownEmail() }, 'Email and password are required'],
    ['/signup', { email: { $ne: null }, password: PASSWORD }, 'Email and password are required'],
    ['/login', { email: { $ne: null }, password: PASSWORD }, 'Email and password are required'],
    ['/signup', { email: 'not-an-email', password: PASSWORD }, 'Enter a valid email address'],
    ['/signup', { email: unknownEmail(), password: 'a'.repeat(7) }, 'Password must be at least 8 characters'],
    ['/signup', { email: unknownEmail(), password: 'a'.repeat(129) }, 'Password must be 128 characters or fewer'],
  ];
  for (const [path, body, error] of cases) {
    const res = await post(path, body);
    assert.equal(res.status, 400, `${path} ${JSON.stringify(body)}`);
    assert.deepEqual(await res.json(), { error });
  }
});

test('login starts a new session; a wrong password and an unknown email get the same 401', async () => {
  const { user, cookie } = await signUp();
  const res = await post('/login', { email: user.email, password: PASSWORD });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { user });
  assert.notEqual(res.headers.getSetCookie()[0].split(';')[0], cookie);

  const wrong = await post('/login', { email: user.email, password: 'wrong-password' });
  const unknown = await post('/login', { email: unknownEmail(), password: PASSWORD });
  assert.equal(wrong.status, 401);
  assert.equal(unknown.status, 401);
  const message = { error: 'Email or password is incorrect' };
  assert.deepEqual(await wrong.json(), message);
  assert.deepEqual(await unknown.json(), message);
});

test('an unknown email still pays for a password check, so timing does not reveal it', async () => {
  const hashStart = performance.now();
  await hashPassword(PASSWORD);
  const hashMs = performance.now() - hashStart;

  const loginStart = performance.now();
  const res = await post('/login', { email: unknownEmail(), password: PASSWORD });
  const loginMs = performance.now() - loginStart;

  assert.equal(res.status, 401);
  // A quarter, not more: the test files run in parallel and share the CPU.
  assert.ok(loginMs >= hashMs / 4, `login took ${loginMs.toFixed(1)} ms, one hash ${hashMs.toFixed(1)} ms`);
});

test('5 wrong passwords lock the account; once the lock has passed the right password works', async () => {
  const { user } = await signUp();
  for (let i = 0; i < 5; i++) {
    assert.equal((await post('/login', { email: user.email, password: 'wrong-password' })).status, 401);
  }

  const locked = await post('/login', { email: user.email, password: PASSWORD });
  assert.equal(locked.status, 429);
  assert.deepEqual(await locked.json(), { error: 'Too many failed attempts. Try again in 15 minutes.' });

  await User.updateOne({ _id: user.id }, { lockedUntil: new Date(Date.now() - 1000) });
  assert.equal((await post('/login', { email: user.email, password: PASSWORD })).status, 200);
  const stored = await User.findById(user.id);
  assert.equal(stored.failedLogins, 0);
  assert.equal(stored.lockedUntil, undefined);
});

test('me returns the user with the cookie, and null with no cookie or a made-up one', async () => {
  const { user, cookie } = await signUp();
  assert.deepEqual(await me(cookie), { user });
  assert.deepEqual(await me(), { user: null });
  assert.deepEqual(await me('hookshot_sid=made-up-token'), { user: null });
});

test('logout deletes the session and clears the cookie, and works when logged out', async () => {
  const { user, cookie } = await signUp();
  const res = await post('/logout', undefined, cookie);
  assert.equal(res.status, 204);
  // Same Path as when it was set, or the browser would keep the cookie.
  assert.match(res.headers.getSetCookie()[0], /^hookshot_sid=;.*Path=\/api/);
  assert.equal(await Session.countDocuments({ userId: user.id }), 0);
  assert.deepEqual(await me(cookie), { user: null });

  assert.equal((await post('/logout')).status, 204);
});

test('a session older than 7 days is refused before the TTL task deletes it', async () => {
  const { user, cookie } = await signUp();
  await Session.updateOne({ userId: user.id }, { createdAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000) });
  assert.deepEqual(await me(cookie), { user: null });
});
