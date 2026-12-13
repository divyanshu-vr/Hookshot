import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeRequests } from '../src/mergeRequests.js';

const request = (_id, createdAt) => ({ _id, createdAt });
const ids = (requests) => requests.map((r) => r._id);

test('a request in both lists appears once', () => {
  const t = '2026-01-01T00:00:00.000Z';
  assert.deepEqual(ids(mergeRequests([request('a', t)], [request('a', t)])), ['a']);
});

test('newest first, with _id breaking a createdAt tie', () => {
  const older = request('a1', '2026-01-01T00:00:00.000Z');
  const tieLow = request('b1', '2026-01-01T00:00:01.000Z');
  const tieHigh = request('b2', '2026-01-01T00:00:01.000Z');
  assert.deepEqual(ids(mergeRequests([older, tieLow], [tieHigh])), ['b2', 'b1', 'a1']);
});

test('keeps a request that arrived live while the list was loading', () => {
  const loaded = [request('a', '2026-01-01T00:00:00.000Z')];
  const live = [request('b', '2026-01-01T00:00:05.000Z')];
  assert.deepEqual(ids(mergeRequests(loaded, live)), ['b', 'a']);
});
