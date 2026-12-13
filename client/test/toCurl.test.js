import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toCurl } from '../src/toCurl.js';

const URL = 'http://localhost:5173/h/abc123def456';

test('builds the method, full URL, headers and body, skipping the headers curl sets itself', () => {
  const request = {
    method: 'POST',
    url: '/orders?source=curl',
    headers: { host: 'x', 'content-length': '11', 'content-type': 'application/json' },
    body: '{"a":1}',
  };
  assert.equal(
    toCurl(request, URL),
    `curl -X 'POST' '${URL}/orders?source=curl' -H 'content-type: application/json' --data-raw '{"a":1}'`,
  );
});

test('leaves out --data-raw when there is no body, and copes with no headers field', () => {
  assert.equal(toCurl({ method: 'GET', url: '/' }, URL), `curl -X 'GET' '${URL}/'`);
});

test("quotes a stranger's values so the shell runs none of them", () => {
  const request = {
    method: 'POST',
    url: "/x'; rm -rf ~; echo '",
    headers: { 'x-evil': '$(whoami) `id` "q"' },
    body: "it's\nfine",
  };
  assert.equal(
    toCurl(request, URL),
    `curl -X 'POST' '${URL}/x'\\''; rm -rf ~; echo '\\''' -H 'x-evil: $(whoami) \`id\` "q"' --data-raw 'it'\\''s\nfine'`,
  );
});
