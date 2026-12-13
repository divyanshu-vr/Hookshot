# Hookshot

A small webhook inspector: create a bin, send any HTTP request to its URL, and watch it appear live in the browser.

**Live app: https://hookshot-pmu7.onrender.com**

**Try the demo:** on the login page, click **Watch a live demo**. There is no sign-up: it creates a throwaway account and a bin, then plays seven real-world requests live, with a narration of each step. It runs on Render's free plan, which sleeps after 15 minutes without visitors, so the first page load can take up to a minute.

![A bin page during the live demo: the narration card, the capture URL, and the requests that have arrived](docs/bin.png)

## The problem it solves

When you integrate a service that calls your app back (a payment gateway, GitHub, a form provider), you need to see exactly what it sends (method, headers, body) before your own endpoint exists.

Hookshot gives you a **bin** with a private URL. Any HTTP request sent to that URL, with any method and any sub-path, is stored and appears in the browser at once, with no refresh. You can inspect each request, clear the bin or delete it. Old data deletes itself.

## Features

- Accounts with an email and a password. Each user sees only their own bins.
- The capture URL stays public: services sending webhooks never log in.
- Create a bin with an optional name and get a private capture URL.
- Capture any method on any sub-path: the path, query string, headers, raw body and sender IP are stored.
- Requests appear live at the top of the list, newest first, with no refresh.
- The detail pane shows the method, path, time, sender IP, query parameters, headers and body, with JSON bodies indented.
- A **Copy** button for the URL, a **Send test request** button and a ready-to-run curl command.
- **Reply** settings per bin: the status code (200–599) and body every captured request is answered with. JSON is sent as JSON, anything else as plain text.
- A filter box over the request list, matching method, path and body.
- On each request, **Copy as curl (bash)** copies a command that sends it again, and **Delete** removes just that request.
- **Clear requests** empties a bin. **Delete bin** removes it and its requests after a confirmation, and other tabs showing that bin switch to "Disconnected".
- Old data deletes itself: requests after 1 day, bins after 7 days.
- The home page lists your bins, newest first. A bin that no longer exists, or belongs to someone else, shows "Bin not found or expired".
- **Watch a live demo:** one click, no sign-up, and the app shows itself working on seven real-world requests, narrated step by step.
- Follows the system's light or dark setting, and works with the keyboard alone.
- Ready to run on one server: per-IP rate limits, at most 20 bins per account, security headers, and Express serving the built client in production.

## Try it in one minute

With Node.js and MongoDB installed (see [Setup](#setup)):

```sh
npm install
npm run server     # terminal 1: the API on http://localhost:4000
npm run client     # terminal 2: the app on http://localhost:5173
```

1. Open http://localhost:5173 and sign up with any email and a password of at least 8 characters. Type a bin name if you like, and click **Create bin**.
2. Click **Send test request**, or run the curl command shown on the page:

   ```sh
   curl -X POST "http://localhost:5173/h/<bin id>/orders?source=curl" -d "hello=world"
   ```

   In Windows PowerShell, `curl` is an alias for something else: type `curl.exe`.

3. The request appears at the top of the list. Click it to see everything that was sent.

## What you can use it for

- **See what a service sends before you write the code that receives it.** Point a payment provider, GitHub, a form builder or any other webhook sender at a bin, and you get the exact headers and body to build your handler against, instead of guessing from the documentation.
- **Check what your own app sends.** Point your app's outgoing webhook or API call at a bin to confirm the URL, the `Authorization` header, a signature header or the JSON shape.
- **Test how a sender handles failure.** Set the bin's reply to `500` or `503` and watch what the sender does next: whether it tries again, how soon, and whether anything in the request changes.
- **Fake a simple API that does not exist yet.** Set the reply to the JSON your backend expects, and it can call the bin while the real API is still being built. Every path gets the same reply, and a web page on another site cannot read it (the capture URL sends no CORS headers).
- **See what a browser really submits.** Set an HTML form's `action` to a bin URL to see the exact fields and encoding it sends.
- **Replay a real request while building your handler.** **Copy as curl** gives you the captured request as a command. Change its URL to your own local endpoint and send it as often as you like.

A service on the internet cannot reach `localhost`. To receive its webhooks, deploy Hookshot (see [In production](#in-production)), or expose port 4000 with a tunnel such as ngrok (`ngrok http 4000`) and give the service `https://<tunnel host>/h/<bin id>`. Some tools forward to your machine themselves: with a Stripe account, the Stripe CLI's `stripe listen --forward-to localhost:5173/h/<bin id>`, then `stripe trigger payment_intent.succeeded`, sends real Stripe test events to a bin.

## A five-minute demo

**The hands-off version:** click **Watch a live demo** on the login page. With no sign-up, it creates a throwaway account and a bin, then plays seven narrated steps in about 40 seconds: a GitHub-style push event, a payment confirmation, a contact form, a sensor streaming five readings, and an endpoint that fails with `503` until the sender's retry gets `200`. Every request is real: it goes through the server, into MongoDB and back to the page over the live stream. Logged in, the same button is on the home page.

**The presented version:** run the commands in a bash terminal (on Windows, Git Bash), with both servers running. Each step has a line to say.

1. **Sign up and create a bin** named "Stripe payments".
   *The capture URL is public, because webhook senders never log in, but only you can read what it captures.*
2. **Click Send test request.** It appears at the top of the list at once.
   *Nothing polls: the server pushes each request to the page over Server-Sent Events.*
3. **Send a realistic payment webhook.** Copy the bin URL from the page first.

   ```sh
   BIN=http://localhost:5173/h/<bin id>
   curl -X POST "$BIN/webhooks/stripe" \
     -H "Content-Type: application/json" \
     -H "Stripe-Signature: t=1700000000,v1=demo" \
     -d '{"id":"evt_demo","type":"payment_intent.succeeded","data":{"object":{"amount":2000,"currency":"usd"}}}'
   ```

   *Here are the headers, including the signature a real handler must check, and the JSON body, indented.*
4. **Send what a form would send.**

   ```sh
   curl -X POST "$BIN/signup-form?ref=demo" -d "email=ada@example.com&plan=pro"
   ```

   *The query string has its own table; the body is shown exactly as sent, form-encoded.*
5. **Change the reply.** Open **Reply**, set the status to `503` and the body to `{"error":"try again later"}`, and click **Save reply**. Then:

   ```sh
   curl -i -X POST "$BIN/webhooks/stripe" -d '{}'
   ```

   *The sender now gets `503` and that body, so you can see how a service reacts when your endpoint is down. The request was still captured.*
6. **Type `stripe` in the filter box.** Only the matching requests stay in the list.
7. **On the payment webhook, click Copy as curl (bash)** and paste the command into the terminal. An identical request arrives.
   *Change the URL in that command to your own endpoint, and you can replay a real webhook as often as you like while you build the handler.*
8. **Delete one request, then click Clear requests.**
9. **In a private window, sign up as someone else, then paste the bin's page URL** (`/b/<bin id>`): it shows "Bin not found or expired".
   *Another user's bin gets the same answer as a missing one, so its existence is not even confirmed.*
10. **Click Delete bin** and confirm. You are back on the home page, and the bin is gone.

Set the reply back to `200` with an empty body if you keep the bin.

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
- **`/api/...` is for the React app.** It is a JSON API for accounts and to create, read, clear and delete your bins, plus the live stream. Every `/api/bins` route needs a logged-in user.

How a captured request reaches an open page:

1. The capture route saves the request in MongoDB.
2. It emits the saved document on an in-process event emitter, using the bin id as the event name.
3. Every open stream for that bin is listening on that name. Each one writes the request as one Server-Sent Events message: `data: {...}`.
4. In the browser, the `EventSource` receives the message, and the page merges the request into its list, newest first.

In development, the browser talks only to Vite on port 5173. Vite's proxy forwards `/api/` and `/h/` to Express on port 4000.

### Accounts and sessions

1. **Sign up:** the server checks the email and password, hashes the password with `scrypt` and a random salt, saves the user, and starts a session.
2. **Start a session:** the server creates a random 32-byte token, stores only its SHA-256 hash in MongoDB, and sends the token to the browser in a cookie the page's JavaScript cannot read.
3. **Every API request:** the browser sends the cookie automatically. The server hashes the token, looks up the session, and loads the user.
4. **Bins have an owner.** Every `/api/bins` route requires a logged-in user and only touches that user's bins. Another user's bin answers `404`, as if it did not exist.
5. **The capture URL stays public.** Webhook senders never log in, so `/h/:binId` does not change.
6. **Log out:** the server deletes the session, clears the cookie and ends that user's open live streams.

## Project structure

```
.gitignore                     node_modules/, dist/, .env
package.json                   npm workspaces (server, client) and the root scripts
package-lock.json              exact installed versions
README.md
docs/                          screenshots
server/
  .env.example                 PORT and MONGODB_URI with their defaults; NODE_ENV and TRUST_PROXY for deploying
  src/
    index.js                   connects to MongoDB, then starts listening
    app.js                     builds the Express app; no listen, no DB connect
    events.js                  the event emitter linking capture to the live stream
    passwords.js               hashes and checks passwords with scrypt
    sessions.js                the session cookie: start, look up, end
    models/Bin.js              a bin: random id, optional name, its reply, 7-day expiry
    models/CapturedRequest.js  one captured request, 1-day expiry
    models/User.js             a user: email, password hash, failed logins
    models/Session.js          a session: hash of the cookie token, 7-day expiry
    routes/capture.js          /h/:binId, stores whatever arrives
    routes/bins.js             /api/bins, the JSON API and the live stream
    routes/auth.js             /api/auth: signup, login, logout, me
    middleware/errors.js       404 handler and the single error handler
    middleware/auth.js         loads the logged-in user; refuses requests without one
    middleware/rateLimit.js    per-IP request limit, kept in memory
  test/helpers.js              setup, teardown and signUp shared by the server tests
  test/api.test.js             API tests against the real app and a real database
  test/auth.test.js            account and session tests
  test/rateLimit.test.js       tests for the rate limiter
client/
  index.html                   the page shell
  vite.config.js               React plugin and the dev proxy to Express
  src/
    main.jsx                   router: home, bin page, not-found page
    api.js                     the one fetch wrapper for the JSON API
    auth.jsx                   the logged-in user, and the redirects to and from /login
    mergeRequests.js           merges request lists, newest first, no duplicates
    demo.js                    the live demo: a throwaway account and bin, and the steps it plays
    toCurl.js                  builds a safely quoted bash curl command from a captured request
    pages/Home.jsx             create a bin; list the bins opened here
    pages/BinPage.jsx          capture URL, live list and actions for one bin
    pages/AuthPage.jsx         the login and signup form
    components/RequestDetail.jsx  everything about one captured request
    components/Header.jsx      the top bar: app name, the logged-in email and the Log out button
    components/ReplySettings.jsx  the status and body a bin replies with
    components/DemoPanel.jsx   plays the demo's steps on the bin page and narrates them
    styles.css                 the one stylesheet
  test/mergeRequests.test.js   tests for the merge helper
  test/toCurl.test.js          tests for the curl builder, including its quoting
```

## Data model

**Bin**

| Field | Type | Notes |
| --- | --- | --- |
| `_id` | String | `crypto.randomBytes(9).toString('base64url')`: 12 URL-safe characters, 72 random bits. This is the capture URL's only access control. |
| `name` | String | Trimmed, at most 60 characters, default `''`. |
| `owner` | ObjectId | Required. The `User` who created the bin; only they can read, clear or delete it. Bins created before accounts have none, so nobody can open them, and they expire within 7 days. |
| `replyStatus` | Number | The status every capture is answered with: 200 to 599, default 200. |
| `replyBody` | String | The body every capture is answered with, at most 10,000 characters. Default `''`, which sends `{ "ok": true, "id": "…" }`. |
| `createdAt` | Date | Default now. **TTL index: MongoDB deletes the bin after 7 days.** |

Index: `{ owner: 1, createdAt: -1 }`. It serves the "Your bins" list.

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

**User**

| Field | Type | Notes |
| --- | --- | --- |
| `email` | String | Required, lowercased and trimmed. **Unique index**: a duplicate fails with MongoDB error `11000`. |
| `passwordHash` | String | Required. `"<salt hex>:<hash hex>"` from scrypt, never the password. `select: false`, so it is loaded only when a query asks for it. |
| `failedLogins` | Number | Default `0`. Wrong passwords in a row; back to `0` on success or when the account locks. |
| `lockedUntil` | Date | Set to 15 minutes ahead after 5 wrong passwords. |
| `createdAt` | Date | Default now. No expiry. |

**Session**

| Field | Type | Notes |
| --- | --- | --- |
| `tokenHash` | String | Required, unique. The SHA-256 hex of the cookie token; the token itself is never stored. |
| `userId` | ObjectId | Required, indexed. The `User` it belongs to. |
| `createdAt` | Date | Default now. **TTL index: MongoDB deletes the session after 7 days.** The age is also checked on every request, because the TTL task runs only about once a minute. |

Mongoose also adds its usual `__v` version field to every model.

## Design decisions

- **Server-Sent Events rather than WebSockets.** Updates only flow from the server to the browser. SSE is plain HTTP: it passes through the Vite proxy unchanged, needs no extra library on either side, and `EventSource` reconnects by itself.
- **Merging the list on every stream open.** When the stream opens, the page fetches the stored list and *merges* it with what it already has, never replacing it. A request captured after the server ran the list query, but before the response reached the browser, arrives over the stream first. Replacing the state would make it vanish. `EventSource` fires `open` again after every reconnect, so this also picks up anything captured while disconnected. The merge keeps one copy per `_id` and sorts newest first, using `_id` as a tiebreak so that two requests in the same millisecond keep a stable order.
- **Deleting a bin ends its open streams.** Other tabs showing that bin reconnect, get a 404 and show "Disconnected. Reload the page." Logging out ends all of that user's open streams the same way: a tab that used the ended session reconnects, gets a 401 and shows "Disconnected"; a tab in another browser where the user is still logged in reconnects by itself and carries on.
- **Why MongoDB fits.** Headers are free-form, chosen by whoever sends the request, and a schemaless `Mixed` field stores them as they are. TTL indexes delete old bins and requests with no clean-up job.
- **The random id guards the capture URL.** Only a bin's owner can read it through the API, but anyone with the capture URL can send to it. That is why the 12-character id still comes from `crypto.randomBytes` (72 bits), never from `Math.random`, a counter or an ObjectId: it cannot be guessed.
- **Only `name` is read from the client.** `POST /api/bins` reads `req.body?.name` and nothing else, so a client cannot choose a bin's `_id`, `owner` or `createdAt`. The owner is always the logged-in user.
- **A session cookie, not a JWT in `localStorage`.** Page JavaScript cannot read an HttpOnly cookie, so an XSS bug cannot steal the session. And because each session is a document in MongoDB, logging out really ends it on the server; a JWT would stay valid until it expired.
- **Passwords: `scrypt` from `node:crypto`.** Each password gets a 16-byte random salt and a 64-byte scrypt hash, stored as `salt:hash`, and is checked with `crypto.timingSafeEqual`, never `===`. The setting `N = 2^14, r = 8, p = 5` is one OWASP lists and takes about 0.2 s per hash. `N = 2^17` would need 128 MB, over Node's default 32 MB scrypt memory limit, so it throws `ERR_CRYPTO_INVALID_SCRYPT_PARAMS`. Only the email is normalised (trimmed and lowercased); the password is used exactly as typed.
- **The session token is stored as a hash.** The cookie holds 32 random bytes; MongoDB holds only their SHA-256. If the database leaks, nothing in it works as a cookie. A plain SHA-256 is enough because the token is random; slow hashing is only needed for guessable secrets such as passwords.
- **The cookie flags.** `HttpOnly`: page JavaScript cannot read it. `SameSite=Strict`: the browser never sends it on a request started by another site. `Path=/api`: the browser never sends it to `/h/...`, so **Send test request** or a visit to a capture URL cannot store the session cookie in a bin's headers. `Secure` when `NODE_ENV=production`, so it only travels over HTTPS once deployed. `res.clearCookie` uses the same options as `res.cookie`, or the browser would keep the cookie.
- **CSRF.** `SameSite=Strict` keeps the cookie off cross-site requests, and the API only reads JSON bodies. A page on another site cannot send a JSON request here without a CORS preflight, and this server never approves one: there is no `cors()`.
- **One message for an unknown email and a wrong password.** Both answer `401 Email or password is incorrect`, and both take about as long: an unknown email is checked against a fixed dummy hash, so the response time does not reveal which emails are registered. After 5 wrong passwords in a row the account is locked for 15 minutes (`429`). Every login starts a new session with a new token.
- **Another user's bin answers 404, not 403.** A 403 would confirm that the bin exists.
- **The unique index decides duplicate emails.** Signup does not first check whether the email exists, because two simultaneous signups could both pass that check. MongoDB's unique index rejects the second, and the error handler turns its error code `11000` into `409 An account with this email already exists`. `unique: true` creates an index; it is not a Mongoose validator.
- **One error handler, and Express 5 async errors.** Route handlers are `async` functions with no try/catch: Express 5 sends a rejected promise to the error handler. That single handler handles every error:
  - Mongoose validation errors become a 400 with the validation messages.
  - Body-parser errors keep their own status: 400 for malformed JSON, 413 for too large, 415 for an unsupported charset or encoding.
  - A duplicate email (MongoDB error `11000`) becomes a 409.
  - Anything else is logged on the server and answered with a generic 500. Stack traces and internal details never reach the client.
- **The 200-request and 100 KB limits.** A bin holds at most 200 requests, after which captures get a 429 until it is cleared. Each body is limited to 100 KB, on capture and on the JSON API. Together they keep one bin from filling the database. Bodies compressed with gzip, deflate or Brotli are decompressed before they are stored.
- **The Vite proxy and one origin.** In development the browser talks only to port 5173, and Vite forwards `/api/` and `/h/` to Express, so no CORS is needed.
  - The proxy uses the object form without `changeOrigin`, so the `Host` header stays the one the sender used. An inspector has to show that.
  - The keys end in `/`, so pages such as `/help` stay with the React app.
- **`trust proxy` is off unless `TRUST_PROXY` says how many proxies to trust.** Set to `true`, any client could fake its IP by sending an `X-Forwarded-For` header. Off, `req.ip` is the address of the connection that actually reached the server. Behind a hosting proxy that address is the proxy's, so `TRUST_PROXY=1` trusts exactly one hop: the address that proxy saw.
- **Rate limits per IP.** Signup and login together: 50 per 15 minutes, because each runs scrypt, which is slow on purpose. Captures: 120 a minute. Over the limit the answer is `429` with a `Retry-After` header. The counts live in memory (`middleware/rateLimit.js`, a fixed window per IP), so they reset when the server restarts. An account holds at most 20 bins.
- **Security headers on every response.** A Content-Security-Policy lets the page load only this site's own files and forbids other sites from framing it (`frame-ancestors 'none'`, plus `X-Frame-Options: DENY` for older browsers), so nobody can trick a user into clicking **Delete bin** inside a hidden frame. `Referrer-Policy: same-origin` keeps bin URLs out of other sites' logs.
- **A bin's reply can never run as a page.** The owner chooses the reply body, but it is served from this site, where a script could read the logged-in user's data. So it is sent only as `application/json` (when it parses as JSON) or `text/plain`, never HTML, with `nosniff` and a `sandbox` Content-Security-Policy on every `/h/` response. Because the reply status can be anything, every captured request is answered with a `Hookshot-Request-Id` header, and that header, not the status, is how **Send test request** knows the request was stored.
- **Copy as curl quotes everything.** The copied command contains values a stranger chose. Each one is wrapped in bash single quotes, with `'` written as `'\''`, so pasting the command never runs anything inside it. The quoting is bash's; PowerShell and cmd read those quotes differently, so the button says "(bash)".
- **Captured data is rendered as text only.** Everything captured is controlled by whoever sent it, so it is rendered only as text through JSX. Nothing uses `dangerouslySetInnerHTML`, and no captured value goes into `href`, `src` or `style`. The stored URL is split with `new URL('http://x' + url)`, so a path starting with `//` is not read as a host name.

## API

Every error response is JSON: `{ "error": "…" }`. Every `/api/bins` route needs a logged-in user and answers `401 { "error": "Please log in" }` without one. Another user's bin answers the same `404` as one that does not exist.

| Method | Path | Behaviour | Success | Errors |
| --- | --- | --- | --- | --- |
| any | `/h/:binId` and any sub-path | Stores the request: method, path and query after the bin id, headers, raw body, IP. No login. | The bin's reply status and body, by default `200 { "ok": true, "id": "…" }`, always with a `Hookshot-Request-Id` header | `404` bin not found, `413` body over 100 KB, `415` unsupported charset or encoding, `429` bin is full (200 requests) or over 120 captures a minute from one IP |
| `POST` | `/api/auth/signup` | Body `{ "email", "password" }`. Creates the user and starts a session. | `201 { "user": { "id", "email" } }` + session cookie | `400` email or password missing or not a string, invalid email, password under 8 or over 128 characters; `409` email already registered; `429` over 50 signups and logins in 15 minutes from one IP |
| `POST` | `/api/auth/login` | Body `{ "email", "password" }`. Starts a new session. | `200 { "user": { "id", "email" } }` + session cookie | `400` email or password missing or not a string; `401` email or password incorrect; `429` locked for 15 minutes after 5 wrong passwords, or over 50 signups and logins in 15 minutes from one IP |
| `POST` | `/api/auth/logout` | Deletes the session, clears the cookie and ends the user's open streams. Works when already logged out. | `204` | none |
| `GET` | `/api/auth/me` | The logged-in user. Being logged out is not an error. | `200 { "user": { "id", "email" } }` or `200 { "user": null }` | none |
| `GET` | `/api/bins` | The user's bins, newest first. | `200` + array | `401` |
| `POST` | `/api/bins` | Creates a bin owned by the logged-in user. Only `name` is read from the body. | `201` + the bin | `400` name over 60 characters, name not a string, or malformed JSON; `401`; `409` the user already has 20 bins; `413` body over 100 KB; `415` unsupported charset or encoding |
| `GET` | `/api/bins/:id` | Returns the bin. | `200` + the bin | `401`; `404` bin not found or expired |
| `PATCH` | `/api/bins/:id` | Body `{ "replyStatus", "replyBody" }`, both required. Sets the bin's reply; nothing else can change. | `200` + the bin | `400` status not a whole number from 200 to 599, body not a string or over 10,000 characters; `404` |
| `DELETE` | `/api/bins/:id` | Deletes the bin's requests, then the bin, and ends its open streams. | `204` | `404` |
| `GET` | `/api/bins/:id/requests` | The bin's requests, newest first (`createdAt` then `_id`, both descending). | `200` + array | `404` |
| `DELETE` | `/api/bins/:id/requests` | Deletes the bin's requests. | `204` | `404` |
| `DELETE` | `/api/bins/:id/requests/:requestId` | Deletes one request of this bin. | `204` | `404` bin, or request not found in this bin |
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

### In production

One process serves everything: the page, `/api` and `/h`, all from one origin.

```sh
npm run build      # builds the client into client/dist
npm start          # Express serves client/dist, the API and the capture URLs
```

On the server, set `NODE_ENV=production` (the built client is served, and the login cookie travels over HTTPS only), `MONGODB_URI`, and, behind a hosting proxy, `TRUST_PROXY=1`. Run one instance only: live updates and rate limits live in that process's memory.

## Testing

```sh
npm test           # server tests, then client tests
```

The server tests start the real Express app on a free port and call it with `fetch`. They use a real MongoDB database of their own: `MONGODB_TEST_URI` if it is set, otherwise `mongodb://127.0.0.1:27017/hookshot_test`. `npm test` does not read `server/.env`. Each test user has a random `test-<uuid>@example.com` email, and the tests delete only the users they created, with those users' sessions, bins and requests. So they can run against a database that holds other data, and they pass when run twice in a row. Nothing is mocked, and there are no fixed waits or fixed ports. `server/test/helpers.js` holds the shared `setup`, `teardown` and `signUp`. Node's `fetch` keeps no cookies, so `signUp` returns the session cookie and the tests send it back in a `Cookie` header.

The API tests (`api.test.js`) run as a signed-up user and cover:

1. **Capture:** method, path, query string, headers (including names containing `.` and `$`) and the body text exactly as sent, plus a trimmed name and a 12-character random id.
2. **No body and order:** requests without a body are stored with `''` and listed newest first.
3. **Not found:** an unknown bin returns 404 on capture and on the API, and so does an unknown route. Those responses carry `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, a Content-Security-Policy and no `X-Powered-By`.
4. **Validation:** a 61-character name, a name sent as an object and malformed JSON each return 400. A 101 KB capture body returns 413, and nothing is stored.
5. **Mass assignment:** an `_id` and `createdAt` sent by the client are ignored.
6. **Full bin:** at 200 requests captures return 429, until the bin is cleared.
7. **Delete:** deleting a bin deletes its requests.
8. **Live stream:** a captured request arrives over the stream.
9. **Delete and streams:** deleting a bin ends its open streams.
10. **Logout and streams:** logging out ends that user's open streams.
11. **Login required:** with no cookie, creating a bin, listing bins, reading a bin and opening its stream each answer `401`.
12. **Ownership:** another user gets `404` for a bin on read, delete, both request routes, the stream and the reply settings; afterwards the bin and its requests still exist, and the other user's list is empty.
13. **Owner cannot be chosen:** an `owner` sent by the client is ignored.
14. **Reply:** six bad reply settings each give `400`; a saved status and JSON body are what a capture gets back; HTML typed as the body comes back as `text/plain` with a `sandbox` policy; every capture carries `Hookshot-Request-Id` and is stored whatever the status.
15. **Delete one request:** it is deleted only through its own bin; a malformed id, a request from another bin and a second delete each give `404`, and the other request stays.
16. **Bin limit:** an account with 20 bins gets `409` for a 21st.

The rate limiter tests (`rateLimit.test.js`) check that each IP gets its own count, that the request after the limit gets `429` with `Retry-After`, and, on a mocked clock, that a new window starts when the old one ends.

The account tests (`auth.test.js`) cover:

1. **Passwords:** the right password verifies and a wrong one does not; two hashes of the same password differ (random salt).
2. **Signup:** `201` with only `id` and `email`; the cookie has `HttpOnly`, `SameSite=Strict`, `Path=/api`, `Max-Age=604800` and no `Secure`; the stored password hash is not the password, and the stored token hash is the SHA-256 of the token, not the token.
3. **Email normalised:** `'  Mixed@Example.COM '` is stored as `mixed@example.com`, and signing up again as `MIXED@example.com` gives `409`.
4. **Validation:** missing fields, an email sent as `{ "$ne": null }` (to signup and to login), a bad email, and 7- and 129-character passwords each give `400` with the right message.
5. **Login:** the right password gives `200` and a new cookie; a wrong password and an unknown email both give the same `401`.
6. **Timing:** a login with an unknown email takes at least a quarter of one password hash, so it is not answered noticeably faster than a wrong password.
7. **Lockout:** 5 wrong passwords, then the right one, gives `429`; once the lock has passed, the right password works and the counter is back to `0`.
8. **Me:** the user with the cookie, `{ "user": null }` with no cookie or a made-up one.
9. **Logout:** `204`, the session is deleted, the clearing cookie keeps `Path=/api`, the old cookie gives `{ "user": null }`, and logout works when already logged out.
10. **Expired session:** a session 8 days old is refused even before the TTL task deletes it.

The client tests cover `mergeRequests`: duplicates appear once, the order is newest first with the `_id` tiebreak, and a request that arrived live while the list was loading is kept. They also cover `toCurl`: the command's parts, the skipped headers, no `--data-raw` without a body, and quoting that leaves `'`, `$(…)` and backticks harmless.

Browser checklist, with both servers running and logged in:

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

Accounts checklist:

1. Logged out, `/` and `/b/<id>` go to `/login`.
2. Signing up lands on home with the email in the header.
3. The same email again, in different capitals, shows "An account with this email already exists".
4. After a reload you are still logged in.
5. DevTools → Application → Cookies: `hookshot_sid` is HttpOnly, SameSite Strict, Path `/api`. `document.cookie` in the console does not contain it.
6. Create a bin and click **Send test request**: the captured headers show no `hookshot_sid`.
7. A curl capture with no login still appears live.
8. Log out → `/login`. The Back button does not show your bins.
9. A wrong password shows "Email or password is incorrect".
10. Five wrong passwords, then the right one, shows the lockout message.
11. A second user (another browser profile) opening the first user's `/b/<id>` sees "Bin not found or expired", and their home list is empty.
12. Login and signup work with the keyboard alone, and the browser offers to save the password.
13. No console errors apart from the failed requests these steps cause on purpose: `409` (step 3), `401` (steps 9 and 10), `429` (step 10), `404` (step 11).
14. With one bin open in two tabs, logging out in one turns the other to "Disconnected. Reload the page."

## Known limitations

- The capture URL is public by design: anyone who has it can send requests to the bin, but only the owner can read what it captured. Do not send real secrets to a bin.
- No email verification or password reset: both need an email service.
- Each **Watch a live demo** from a logged-out browser creates a `demo-…@example.com` account. Its session, bin and requests expire, but the account itself stays in the database; the signup rate limit caps how fast they can pile up.
- The demo sends its requests from the visitor's browser, so they also carry the browser's own headers (`user-agent`, `origin`, `sec-*`), and the demo's `503` step shows as a failed request in the browser console.
- Signing up reveals whether an email is already registered (the `409`).
- Anyone who knows an email can trigger its 15-minute lockout.
- Parallel failed logins can be undercounted by a few: the counter is read, then saved, rather than incremented atomically.
- A bin's reply is the same for every request, and only JSON or plain text: no per-path replies, delays or custom headers.
- Bodies are stored as UTF-8 text, up to 100 KB, so binary uploads are not preserved exactly.
- Live updates need a single server process (in-memory event emitter); several instances would need MongoDB change streams or Redis.
- The rate limits are per IP and in memory: they reset on restart, and someone with many addresses can still fill a small database (each bin holds up to 20 MB for a day). Watch the database size if the app is public.
- Expiry is approximate: MongoDB's TTL task runs about once a minute.
- The 200-request limit is soft; simultaneous requests can exceed it by one or two.
- Another open tab is not told when a bin is cleared or a request is deleted; it updates on reload.
- **Copy as curl** produces bash syntax; in PowerShell or cmd, run it from Git Bash or WSL.
- In development, requests sent to port 5173 pass through Vite's proxy, which changes the `connection` header and the sender IP. Send to port 4000 to see them untouched.
- In development the app runs as two processes (Vite and Express); only production serves everything from Express.

## Screenshots

![The home page](docs/home.png)

![A bin page with captured requests](docs/bin.png)

## AI development experience

I built Hookshot with Code0 as the main assistant, working in its plan mode. For browser testing, which Code0 cannot do, I used Playwright driven by a separate agent (Claude Code).

### 1. Planning the build as gated phases

- **How Code0 helped:** It turned the spec into a five-phase plan: server, tests, client, self-review and README. Each phase listed its files, the exact checks to run and the risks, then stopped for my approval before committing. It asked me to make the decisions instead of guessing: the database (my own MongoDB Atlas URI in `server/.env`, which the agent never reads or prints) and the Vite proxy keys (`'/api/'` and `'/h/'`, so a page such as `/help` is not sent to Express).
- **What I verified:** I read each phase's plan before approving it, and reviewed the output of its checks before each commit.
- **Outcome:** Each phase landed as its own commit, merged in pull request #1. Checking one phase at a time was the most useful part: nothing moved on until the previous phase was confirmed.

### 2. Building the API, the database layer and their tests

- **How Code0 helped:** It wrote the Express 5 and Mongoose 9 server: the capture endpoint that stores raw bodies, the JSON API, the Server-Sent Events stream and one error handler. It then wrote API tests with `node:test` that run the real app against a real MongoDB database, with no mocks, and delete only the data they created.
- **What I verified:** I ran `npm test` twice in a row, so leftover data or open connections would show up, and reviewed the curl checks Code0 ran against the live server for capture, listing, errors and the live stream.
- **Outcome:** The suite grew with the project. It now has 34 tests (28 server, 6 client), all passing.

### 3. Testing in a real browser, and fixing what it found

- **How Code0 helped:** Code0 cannot drive a browser, so instead of claiming the browser checks passed, it handed me a 17-item checklist to run.
- **What I verified:** I ran the checklist with Playwright. 15 of the 17 items passed; the other 2 failed only because of one `500` on the first load, which came from Vite's proxy reaching the API server while it was restarting. The run also found two problems the checklist did not cover: a deleted bin kept saying "Live" in other open tabs, and keyboard focus dropped to the page after **Clear requests**.
- **Outcome:** I took the findings back to Code0. It wrote a revised plan recording my decision on each: deleting a bin now ends its open streams, focus moves to **Send test request**, and the one-off `500` stays a development-only issue. The fix came with a new test, "deleting a bin ends its open streams" (commit `3fcd887`).

### 4. Adding accounts without new dependencies

- **How Code0 helped:** It planned email and password accounts in four phases, and before building it listed every place where the code would differ from the spec. It implemented:
  - scrypt password hashing, with a random salt for each password;
  - session tokens stored only as SHA-256 hashes;
  - a cookie that is `HttpOnly`, `SameSite=Strict` and limited to `/api`, so it is never captured into a bin;
  - a lockout after five wrong passwords;
  - per-user bins, where someone else's bin answers `404` exactly like a missing one.
- **What I verified:** I changed the plan before approving it. The existing tests had to keep passing at the end of every phase, and the login timing test's threshold was relaxed, because the test files run in parallel. I also decided two questions the plan left open: equalising the login time for unknown emails, and ending a user's live streams on logout. The 10 account tests cover each of these.
- **Outcome:** Merged in pull request #2, together with the later work below.

### Other AI tools, and what is still open

After Code0's phases, I used Claude Code with Playwright for a security review and for the later work, in commits `b14590c` and `d08a87c`:

- per-IP rate limits, security headers and production serving;
- configurable bin replies, **Copy as curl**, single-request delete and the request filter;
- the visual restyle;
- the one-click live demo.

Each piece was checked with new automated tests and in the browser, including in production mode.

The app works end to end, but it has rough edges. The ones I know of are listed under [Known limitations](#known-limitations). I'm happy to go through them, and the trade-offs behind them, in an interview.
