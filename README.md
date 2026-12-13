# Hookshot

A small webhook inspector: create a bin, send any HTTP request to its URL, and watch it appear live in the browser.

![A bin page with captured requests](docs/bin.png)

## The problem it solves

When you integrate a service that calls your app back (a payment gateway, GitHub, a form provider), you need to see exactly what it sends (method, headers, body) before your own endpoint exists.

Hookshot gives you a **bin** with a private URL. Any HTTP request sent to that URL, with any method and any sub-path, is stored and appears in the browser at once, with no refresh. You can inspect each request, clear the bin or delete it. Old data deletes itself.

## Features

- Create a bin with an optional name and get a private capture URL.
- Capture any method on any sub-path: the path, query string, headers, raw body and sender IP are stored.
- Requests appear live at the top of the list, newest first, with no refresh.
- The detail pane shows the method, path, time, sender IP, query parameters, headers and body, with JSON bodies indented.
- A **Copy** button for the URL, a **Send test request** button and a ready-to-run curl command.
- **Clear requests** empties a bin. **Delete bin** removes it and its requests after a confirmation, and other tabs showing that bin switch to "Disconnected".
- Old data deletes itself: requests after 1 day, bins after 7 days.
- The home page lists the bins opened in this browser. A bin that no longer exists shows a clear message and is removed from that list.
- Follows the system's light or dark setting, and works with the keyboard alone.

## Try it in one minute

With Node.js and MongoDB installed (see [Setup](#setup)):

```sh
npm install
npm run server     # terminal 1: the API on http://localhost:4000
npm run client     # terminal 2: the app on http://localhost:5173
```

1. Open http://localhost:5173, type a name if you like, and click **Create bin**.
2. Click **Send test request**, or run the curl command shown on the page:

   ```sh
   curl -X POST "http://localhost:5173/h/<bin id>/orders?source=curl" -d "hello=world"
   ```

   In Windows PowerShell, `curl` is an alias for something else: type `curl.exe`.

3. The request appears at the top of the list. Click it to see everything that was sent.

## Technologies

| Layer | Technology |
| --- | --- |
| Database | MongoDB 5.0+ with Mongoose 9 |
| Server | Node.js 22.9+ with Express 5 |
| Client | React 19 with React Router 7, built with Vite 6 |
| Live updates | Server-Sent Events (the browser's `EventSource`) |
| Tests | `node --test` with `node:assert` and `fetch` |

Node, Express and the browser already provide env files, file watching, random ids, body parsing, async error handling, live updates, HTTP requests and a test runner, so the whole app depends on only seven packages.

## Architecture

```mermaid
sequenceDiagram
    participant S as Any HTTP client
    participant E as Express
    participant M as MongoDB
    participant B as React app
    B->>E: GET /api/bins/:id/stream (stays open)
    S->>E: POST /h/:id/orders?source=curl
    E->>M: insert CapturedRequest
    E-->>B: data: { ...captured request }
    E-->>S: 200 { ok: true }
    Note over B: adds it to the top of the list
```

The server has two kinds of route:

- **`/h/:binId/...` is for the outside world.** It accepts every method and every sub-path, and reads every body as raw text, whatever its content type. It sits before any JSON parser, so what is stored is exactly the text that was sent.
- **`/api/...` is for the React app.** It is a JSON API to create, read, clear and delete bins, plus the live stream.

How a captured request reaches an open page:

1. The capture route saves the request in MongoDB.
2. It emits the saved document on an in-process event emitter, using the bin id as the event name.
3. Every open stream for that bin is listening on that name. Each one writes the request as one Server-Sent Events message: `data: {...}`.
4. In the browser, the `EventSource` receives the message, and the page merges the request into its list, newest first.

In development, the browser talks only to Vite on port 5173. Vite's proxy forwards `/api/` and `/h/` to Express on port 4000.

## Project structure

```
.gitignore                     node_modules/, dist/, .env
package.json                   npm workspaces (server, client) and the root scripts
package-lock.json              exact installed versions
README.md
docs/                          screenshots
server/
  .env.example                 PORT and MONGODB_URI with their defaults
  src/
    index.js                   connects to MongoDB, then starts listening
    app.js                     builds the Express app; no listen, no DB connect
    events.js                  the event emitter linking capture to the live stream
    models/Bin.js              a bin: random id, optional name, 7-day expiry
    models/CapturedRequest.js  one captured request, 1-day expiry
    routes/capture.js          /h/:binId, stores whatever arrives
    routes/bins.js             /api/bins, the JSON API and the live stream
    middleware/errors.js       404 handler and the single error handler
  test/api.test.js             API tests against the real app and a real database
client/
  index.html                   the page shell
  vite.config.js               React plugin and the dev proxy to Express
  src/
    main.jsx                   router: home, bin page, not-found page
    api.js                     the one fetch wrapper for the JSON API
    myBins.js                  "bins opened in this browser" (localStorage)
    mergeRequests.js           merges request lists, newest first, no duplicates
    pages/Home.jsx             create a bin; list the bins opened here
    pages/BinPage.jsx          capture URL, live list and actions for one bin
    components/RequestDetail.jsx  everything about one captured request
    styles.css                 the one stylesheet
  test/mergeRequests.test.js   tests for the merge helper
```

## Data model

**Bin**

| Field | Type | Notes |
| --- | --- | --- |
| `_id` | String | `crypto.randomBytes(9).toString('base64url')`: 12 URL-safe characters, 72 random bits. This is the bin's only access control. |
| `name` | String | Trimmed, at most 60 characters, default `''`. |
| `createdAt` | Date | Default now. **TTL index: MongoDB deletes the bin after 7 days.** |

**CapturedRequest**

| Field | Type | Notes |
| --- | --- | --- |
| `binId` | String | Required. The bin it belongs to. |
| `method` | String | Required. |
| `url` | String | Required. The path and query string after `/h/:binId`, for example `/orders?source=curl`, or `/` when there is none. |
| `headers` | Mixed | A plain copy of the request headers, default `{}`. Header names are chosen by the sender, so there is no fixed shape. |
| `body` | String | The raw body text, default `''`. |
| `ip` | String | The sender's IP address (`req.ip`). |
| `createdAt` | Date | Default now. **TTL index: MongoDB deletes the request after 1 day.** |

Index: `{ binId: 1, createdAt: -1, _id: -1 }`. It serves the list query, the per-bin count and the per-bin delete. A request lives at most one day, so none outlives its bin by more than a day.

Mongoose also adds its usual `__v` version field to both models.

## Design decisions

- **Server-Sent Events rather than WebSockets.** Updates only flow from the server to the browser. SSE is plain HTTP: it passes through the Vite proxy unchanged, needs no extra library on either side, and `EventSource` reconnects by itself.
- **Merging the list on every stream open.** When the stream opens, the page fetches the stored list and *merges* it with what it already has, never replacing it. A request captured after the server ran the list query, but before the response reached the browser, arrives over the stream first. Replacing the state would make it vanish. `EventSource` fires `open` again after every reconnect, so this also picks up anything captured while disconnected. The merge keeps one copy per `_id` and sorts newest first, using `_id` as a tiebreak so that two requests in the same millisecond keep a stable order.
- **Deleting a bin ends its open streams.** Other tabs showing that bin reconnect, get a 404 and show "Disconnected. Reload the page."
- **Why MongoDB fits.** Headers are free-form, chosen by whoever sends the request, and a schemaless `Mixed` field stores them as they are. TTL indexes delete old bins and requests with no clean-up job.
- **The random id is the access control.** There are no accounts. A bin's 12-character id comes from `crypto.randomBytes` (72 bits), never from `Math.random`, a counter or an ObjectId, so it cannot be guessed.
- **Only `name` is read from the client.** `POST /api/bins` reads `req.body?.name` and nothing else, so a client cannot choose a bin's `_id` or `createdAt`.
- **One error handler, and Express 5 async errors.** Route handlers are `async` functions with no try/catch: Express 5 sends a rejected promise to the error handler. That single handler handles every error:
  - Mongoose validation errors become a 400 with the validation messages.
  - Body-parser errors keep their own status: 400 for malformed JSON, 413 for too large, 415 for an unsupported charset or encoding.
  - Anything else is logged on the server and answered with a generic 500. Stack traces and internal details never reach the client.
- **The 200-request and 100 KB limits.** A bin holds at most 200 requests, after which captures get a 429 until it is cleared. Each body is limited to 100 KB, on capture and on the JSON API. Together they keep one bin from filling the database. Bodies compressed with gzip, deflate or Brotli are decompressed before they are stored.
- **The Vite proxy and one origin.** In development the browser talks only to port 5173, and Vite forwards `/api/` and `/h/` to Express, so no CORS is needed.
  - The proxy uses the object form without `changeOrigin`, so the `Host` header stays the one the sender used. An inspector has to show that.
  - The keys end in `/`, so pages such as `/help` stay with the React app.
- **Why `trust proxy` is off.** With it on, any client could fake its IP by sending an `X-Forwarded-For` header. With it off, `req.ip` is the address of the connection that actually reached the server.
- **Captured data is rendered as text only.** Everything captured is controlled by whoever sent it, so it is rendered only as text through JSX. Nothing uses `dangerouslySetInnerHTML`, and no captured value goes into `href`, `src` or `style`. The stored URL is split with `new URL('http://x' + url)`, so a path starting with `//` is not read as a host name.

## API

Every error response is JSON: `{ "error": "…" }`.

| Method | Path | Behaviour | Success | Errors |
| --- | --- | --- | --- | --- |
| any | `/h/:binId` and any sub-path | Stores the request: method, path and query after the bin id, headers, raw body, IP. | `200 { "ok": true, "id": "…" }` | `404` bin not found, `413` body over 100 KB, `415` unsupported charset or encoding, `429` bin is full (200 requests) |
| `POST` | `/api/bins` | Creates a bin. Only `name` is read from the body. | `201` + the bin | `400` name over 60 characters, name not a string, or malformed JSON; `413` body over 100 KB; `415` unsupported charset or encoding |
| `GET` | `/api/bins/:id` | Returns the bin. | `200` + the bin | `404` bin not found or expired |
| `DELETE` | `/api/bins/:id` | Deletes the bin's requests, then the bin, and ends its open streams. | `204` | `404` |
| `GET` | `/api/bins/:id/requests` | The bin's requests, newest first (`createdAt` then `_id`, both descending). | `200` + array | `404` |
| `DELETE` | `/api/bins/:id/requests` | Deletes the bin's requests. | `204` | `404` |
| `GET` | `/api/bins/:id/stream` | Server-Sent Events: a `: connected` comment, then one `data:` message per captured request. | `200` `text/event-stream` | `404` |

Any other path returns `404 { "error": "No route for <METHOD> <path>" }`. An unexpected failure returns `500 { "error": "Something went wrong on the server" }`.

## Setup

You need Node.js 22.9 or later and MongoDB 5.0 or later, either local or MongoDB Atlas.

```sh
git clone https://github.com/divyanshu-vr/Hookshot.git
cd Hookshot
npm install        # installs both workspaces, server and client
```

With a local MongoDB on the default port, nothing else is needed. To use another database or port, copy `server/.env.example` to `server/.env` and edit it:

```
PORT=4000
MONGODB_URI=mongodb://127.0.0.1:27017/hookshot
```

For Atlas, use a URI of the form `mongodb+srv://<user>:<password>@<cluster host>/hookshot`. `server/.env` is listed in `.gitignore`, so it is never committed. The default uses `127.0.0.1` rather than `localhost` because Node may try IPv6 `::1` first, and MongoDB on Windows listens only on IPv4 by default.

## Run

In two terminals, from the project root:

```sh
npm run server     # Express on http://localhost:4000, restarts when server files change
npm run client     # Vite on http://localhost:5173
```

Then open http://localhost:5173.

## Testing

```sh
npm test           # server tests, then client tests
```

The server tests start the real Express app on a free port and call it with `fetch`. They use a real MongoDB database of their own: `MONGODB_TEST_URI` if it is set, otherwise `mongodb://127.0.0.1:27017/hookshot_test`. `npm test` does not read `server/.env`. The tests delete only the bins and requests they created, so they can run against a database that holds other data, and they pass when run twice in a row. Nothing is mocked, and there are no fixed waits or fixed ports.

The server tests cover:

1. **Capture:** method, path, query string, headers (including names containing `.` and `$`) and the body text exactly as sent, plus a trimmed name and a 12-character random id.
2. **No body and order:** requests without a body are stored with `''` and listed newest first.
3. **Not found:** an unknown bin returns 404 on capture and on the API, and so does an unknown route. Those responses carry `X-Content-Type-Options: nosniff` and no `X-Powered-By`.
4. **Validation:** a 61-character name, a name sent as an object and malformed JSON each return 400. A 101 KB capture body returns 413, and nothing is stored.
5. **Mass assignment:** an `_id` and `createdAt` sent by the client are ignored.
6. **Full bin:** at 200 requests captures return 429, until the bin is cleared.
7. **Delete:** deleting a bin deletes its requests.
8. **Live stream:** a captured request arrives over the stream.
9. **Delete and streams:** deleting a bin ends its open streams.

The client tests cover `mergeRequests`: duplicates appear once, the order is newest first with the `_id` tiebreak, and a request that arrived live while the list was loading is kept.

Browser checklist, with both servers running:

1. Creating a bin from the form opens `/b/<12-char id>` with its name and status "Live".
2. The empty state shows.
3. **Send test request** makes a request appear without reloading.
4. Three requests sent from a terminal appear without reloading.
5. The newest is first and shown in the detail pane.
6. Query parameters, headers and an indented JSON body show in the detail.
7. The heading counts the requests correctly.
8. Clicking an older request shows that request.
9. The `host` header shows `localhost:5173` (the proxy keeps the Host).
10. After a reload, all requests are still there.
11. Home lists the bin.
12. `/b/does-not-exist` shows "Bin not found or expired".
13. `/nowhere` shows "Page not found".
14. **Clear requests** empties the list.
15. **Delete bin** returns home, the bin is gone from the list, and its API URL gives `404`.
16. The browser console has no errors, apart from the expected `404` for step 12.
17. Everything works with the keyboard alone (Tab, Enter).

## Known limitations

- No accounts: anyone with a bin's URL can read and delete it. Do not send real secrets to a bin.
- A bin always replies `200 { "ok": true }`; the reply cannot be configured.
- Bodies are stored as UTF-8 text, up to 100 KB, so binary uploads are not preserved exactly.
- Live updates need a single server process (in-memory event emitter); several instances would need MongoDB change streams or Redis.
- No rate limiting: the app is meant to run locally. Add it before exposing it to the internet.
- Expiry is approximate: MongoDB's TTL task runs about once a minute.
- The 200-request limit is soft; simultaneous requests can exceed it by one or two.
- Another open tab is not told when a bin is cleared; it updates on reload.
- "Bins opened in this browser" lives in `localStorage`, so it does not follow you to another browser.
- In development, requests sent to port 5173 pass through Vite's proxy, which changes the `connection` header and the sender IP. Send to port 4000 to see them untouched.
- Express does not serve the built client; the app runs as two processes.

## Screenshots

![The home page](docs/home.png)

![A bin page with captured requests](docs/bin.png)

## AI development experience

_To be completed by the author._
