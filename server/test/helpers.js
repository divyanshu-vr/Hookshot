import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import mongoose from 'mongoose';
import app from '../src/app.js';
import Bin from '../src/models/Bin.js';
import CapturedRequest from '../src/models/CapturedRequest.js';
import Session from '../src/models/Session.js';
import User from '../src/models/User.js';

// Every user these tests create, so teardown deletes only those: the database may hold other data.
const userIds = [];
let server;
// Set by setup(); importers see the new value because ES module exports are live bindings.
export let base;

export async function setup() {
  await mongoose.connect(process.env.MONGODB_TEST_URI || 'mongodb://127.0.0.1:27017/hookshot_test');
  // Waits until the unique email index exists; without it a duplicate signup can succeed.
  await User.init();
  server = app.listen(0);
  await once(server, 'listening');
  base = `http://localhost:${server.address().port}`;
}

export async function teardown() {
  const binIds = await Bin.distinct('_id', { owner: { $in: userIds } });
  await CapturedRequest.deleteMany({ binId: { $in: binIds } });
  await Bin.deleteMany({ _id: { $in: binIds } });
  await Session.deleteMany({ userId: { $in: userIds } });
  await User.deleteMany({ _id: { $in: userIds } });
  // Open streams keep sockets alive, so the process would hang without this.
  server.closeAllConnections();
  server.close();
  await mongoose.disconnect();
}

export const PASSWORD = 'correct-horse-1';

// Node's fetch keeps no cookies, so the session cookie is returned for the tests to send back.
export async function signUp(email = `test-${randomUUID()}@example.com`) {
  const res = await fetch(`${base}/api/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  if (res.status !== 201) throw new Error(`Signup failed with ${res.status}`);
  const { user } = await res.json();
  userIds.push(user.id);
  const setCookie = res.headers.getSetCookie()[0];
  return { user, cookie: setCookie.split(';')[0], setCookie };
}
