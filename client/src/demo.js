import { api } from './api.js';

export const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const json = (data) => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });

// Logged out, it signs up a throwaway account first, so a visitor can watch without filling in any form.
export async function startDemo(loggedIn) {
  if (!loggedIn) {
    const random = crypto.randomUUID().replaceAll('-', '');
    // example.com is reserved for examples, so the address can never belong to a real person.
    await api('/auth/signup', {
      method: 'POST',
      body: { email: `demo-${random.slice(0, 12)}@example.com`, password: random },
    });
  }
  // The session cookie from signup is already set, so this works before the page knows the user.
  const bin = await api('/bins', { method: 'POST', body: { name: 'Live demo' } });
  // A full page load, not navigate(): the login page's own redirect to / would otherwise race this one.
  window.location.assign(`/b/${bin._id}?demo`);
}

// What the demo says and does, step by step. `run` gets send(method, path, init) -> status code, and
// setReply(status, body); whatever it returns is shown under the step.
export const STEPS = [
  {
    title: 'A bin was just created for you',
    say: 'Its URL, below, is public: anything sent to it is stored and pushed to this page the moment it arrives. For the next half minute this demo sends it real HTTP requests, like the ones real services send. Watch the list.',
  },
  {
    title: 'A GitHub-style push event',
    say: 'A code host tells your CI server that someone pushed to main. The event type, a delivery id and a signature arrive as headers; the commit details are the JSON body.',
    run: (send) =>
      send('POST', '/webhooks/github', {
        ...json({
          ref: 'refs/heads/main',
          repository: { full_name: 'acme/storefront' },
          pusher: { name: 'ada' },
          head_commit: { id: '9f2c1e7', message: 'Fix rounding in checkout total', timestamp: new Date().toISOString() },
        }),
        headers: {
          'Content-Type': 'application/json',
          'X-GitHub-Event': 'push',
          'X-GitHub-Delivery': crypto.randomUUID(),
          'X-Hub-Signature-256': 'sha256=6f1ed002ab5595859014ebf0951522d9b8a0c8f3d4c2e6a1d2b57e3e1c0f9a4b',
        },
      }),
  },
  {
    title: 'A payment confirmation',
    say: 'A payment provider reports a successful charge. Before shipping anything, your handler has to check that signature header, and this is exactly what it will receive.',
    run: (send) =>
      send('POST', '/webhooks/payments', {
        ...json({
          id: 'evt_1042',
          type: 'payment.succeeded',
          data: { amount: 4999, currency: 'eur', customer: 'cus_ada', order: 'ord_1042' },
        }),
        headers: { 'Content-Type': 'application/json', 'X-Signature': 't=1765600000,v1=5257a869e7ecebeda32affa62cdca3fa' },
      }),
  },
  {
    title: "A website's contact form",
    say: 'A plain HTML form posts here. The query string and the form fields show up exactly as the browser encoded them.',
    run: (send) =>
      send('POST', '/forms/contact?utm_source=newsletter', {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ name: 'Ada Lovelace', email: 'ada@example.com', message: 'Do you ship to Lisbon?' }).toString(),
      }),
  },
  {
    title: 'A sensor streaming readings',
    say: 'A greenhouse sensor reports every half second. Each reading lands on top as it arrives: nothing polls, the server pushes them to this page over Server-Sent Events.',
    run: async (send) => {
      for (let i = 0; i < 5; i++) {
        if (i > 0) await pause(500);
        await send('PUT', '/devices/greenhouse-7/readings', {
          ...json({ temperature: Number((21.4 + i * 0.3).toFixed(1)), humidity: 58 - i, at: new Date().toISOString() }),
        });
      }
      return '5 readings in 2 seconds.';
    },
  },
  {
    title: 'Your endpoint is down, and the sender retries',
    say: "Hookshot can also play your endpoint. The bin's reply is switched to 503, an order webhook fails, then the reply goes back to 200 and the sender's retry succeeds.",
    run: async (send, setReply) => {
      await setReply(503, '{"error":"Database is down for maintenance"}');
      const order = { event: 'order.created', order: 'ord_1043', total: 89.5 };
      const first = await send('POST', '/webhooks/orders', json(order));
      await pause(2500);
      await setReply(200, '');
      const { headers, body } = json(order);
      const retry = await send('POST', '/webhooks/orders', { body, headers: { ...headers, 'X-Retry-Attempt': '2' } });
      return `First attempt: the sender got ${first}. Retry: the sender got ${retry}.`;
    },
  },
  {
    title: 'Now try it yourself',
    say: "Click any request to inspect it, filter the list, copy one as a curl command, or send your own with the command above. Every demo request came from your browser, so you will also see the browser's own headers (user-agent, origin, sec-*).",
  },
];
