import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { api } from '../api.js';
import { mergeRequests } from '../mergeRequests.js';
import { toCurl } from '../toCurl.js';
import RequestDetail from '../components/RequestDetail.jsx';
import ReplySettings from '../components/ReplySettings.jsx';
import DemoPanel from '../components/DemoPanel.jsx';

const STATUS_TEXT = {
  live: 'Live',
  reconnecting: 'Reconnecting…',
  closed: 'Disconnected. Reload the page.',
};

export default function BinPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [bin, setBin] = useState(null);
  const [requests, setRequests] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [status, setStatus] = useState('reconnecting');
  const [error, setError] = useState('');
  // Which Copy button shows "Copied": '' (none), 'url' or 'curl'.
  const [copied, setCopied] = useState('');
  const [filter, setFilter] = useState('');
  const sendTestButton = useRef(null);
  // ?demo is set by "Watch a live demo". Read once, then removed from the URL, so a reload does not replay it.
  const [searchParams] = useSearchParams();
  const [demo] = useState(searchParams.has('demo'));
  useEffect(() => {
    if (demo) navigate('.', { replace: true });
  }, [demo, navigate]);

  useEffect(() => {
    // StrictMode runs effects twice in development, so the first run must be fully undone.
    let cancelled = false;
    let source;

    api(`/bins/${id}`).then(
      (loaded) => {
        if (cancelled) return;
        setBin(loaded);

        source = new EventSource(`/api/bins/${id}/stream`);
        source.onopen = () => {
          setStatus('live');
          // Merge, never replace: a request captured while this list loads arrives over the stream first.
          api(`/bins/${id}/requests`).then(
            (list) => {
              if (!cancelled) setRequests((prev) => mergeRequests(list, prev));
            },
            (err) => {
              if (!cancelled) setError(err.message);
            },
          );
        };
        source.onmessage = (event) => {
          setRequests((prev) => mergeRequests([JSON.parse(event.data)], prev));
        };
        source.onerror = () => {
          // CLOSED means the server answered with an error (e.g. the bin was deleted); otherwise it retries by itself.
          setStatus(source.readyState === EventSource.CLOSED ? 'closed' : 'reconnecting');
        };
      },
      (err) => {
        if (!cancelled) setError(err.message);
      },
    );

    return () => {
      cancelled = true;
      source?.close();
    };
  }, [id]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(''), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  if (!bin) {
    return (
      <main className="page narrow">
        {error && (
          <>
            <p role="alert" className="error">
              {error}
            </p>
            <Link to="/">Back to Hookshot</Link>
          </>
        )}
      </main>
    );
  }

  const captureUrl = `${window.location.origin}/h/${id}`;
  const count = requests.length;
  // The filter matches method, path and body, ignoring case.
  const query = filter.trim().toLowerCase();
  const shown = query
    ? requests.filter((request) => `${request.method} ${request.url} ${request.body}`.toLowerCase().includes(query))
    : requests;
  const selected = shown.find((request) => request._id === selectedId) ?? shown[0];

  function copy(text, which) {
    setError('');
    navigator.clipboard.writeText(text).then(
      () => setCopied(which),
      (err) => setError(err.message),
    );
  }

  function sendTestRequest() {
    setError('');
    fetch(`/h/${id}/test?from=browser`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hello: 'from Hookshot' }),
    })
      .then(async (res) => {
        // The bin's reply can have any status, so this header, not res.ok, says the request was captured.
        if (res.headers.has('Hookshot-Request-Id')) return;
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? `Request failed (${res.status})`);
      })
      .catch((err) => setError(err.message));
  }

  function clearRequests() {
    setError('');
    api(`/bins/${id}/requests`, { method: 'DELETE' }).then(
      () => {
        setRequests([]);
        setSelectedId(null);
        setFilter('');
        // Clear requests is about to be disabled, which would drop keyboard focus to the page.
        sendTestButton.current.focus();
      },
      (err) => setError(err.message),
    );
  }

  function deleteRequest(requestId) {
    setError('');
    api(`/bins/${id}/requests/${requestId}`, { method: 'DELETE' }).then(
      () => {
        setRequests((prev) => prev.filter((request) => request._id !== requestId));
        // The last request's Delete button is about to disappear, which would drop keyboard focus to the page.
        if (requests.length === 1) sendTestButton.current.focus();
      },
      (err) => setError(err.message),
    );
  }

  function deleteBin() {
    setError('');
    if (!window.confirm('Delete this bin and everything it captured?')) return;
    api(`/bins/${id}`, { method: 'DELETE' }).then(
      () => navigate('/'),
      (err) => setError(err.message),
    );
  }

  return (
    <main className="page">
      <Link to="/" className="back-link">
        ← All bins
      </Link>
      <header className="bin-header">
        <h1>{bin.name || 'Untitled bin'}</h1>
        <span role="status" className={`status status-${status}`}>
          {STATUS_TEXT[status]}
        </span>
      </header>

      {demo && <DemoPanel binId={id} onBinChange={setBin} onError={setError} />}

      <section className="card">
        <label htmlFor="capture-url">Send any HTTP request to this URL</label>
        <div className="url-row">
          <input id="capture-url" readOnly value={captureUrl} onFocus={(event) => event.target.select()} />
          <button type="button" onClick={() => copy(captureUrl, 'url')}>
            {copied === 'url' ? 'Copied' : 'Copy'}
          </button>
          <button type="button" ref={sendTestButton} onClick={sendTestRequest}>
            Send test request
          </button>
        </div>
        <pre>{`curl -X POST "${captureUrl}/orders?source=curl" -d "hello=world"`}</pre>
      </section>

      <ReplySettings bin={bin} onSaved={setBin} onError={setError} />

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      <div className="toolbar">
        <h2>
          {count} captured {count === 1 ? 'request' : 'requests'}
        </h2>
        <button type="button" onClick={clearRequests} disabled={count === 0}>
          Clear requests
        </button>
        <button type="button" className="danger" onClick={deleteBin}>
          Delete bin
        </button>
      </div>

      {count === 0 ? (
        <p className="card muted">Waiting for the first request. Use the button or the curl command above.</p>
      ) : (
        <div className="panes">
          <div className="list-pane">
            <label htmlFor="filter" className="sr-only">
              Filter requests
            </label>
            <input
              id="filter"
              type="search"
              placeholder="Filter by method, path or body"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            />
            {shown.length === 0 ? (
              <p className="muted">No requests match.</p>
            ) : (
              <ul className="request-list">
                {shown.map((request) => (
                  <li key={request._id}>
                    <button
                      type="button"
                      aria-current={request === selected ? 'true' : undefined}
                      onClick={() => setSelectedId(request._id)}
                    >
                      <span className={`method method-${request.method.toLowerCase()}`}>{request.method}</span>
                      <span className="request-url">{request.url}</span>
                      <time dateTime={request.createdAt}>{new Date(request.createdAt).toLocaleTimeString()}</time>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {selected && (
            <RequestDetail request={selected}>
              <div className="detail-actions">
                {/* Bash quoting: in PowerShell or cmd, the quotes in the copied command mean something else. */}
                <button type="button" onClick={() => copy(toCurl(selected, captureUrl), 'curl')}>
                  {copied === 'curl' ? 'Copied' : 'Copy as curl (bash)'}
                </button>
                <button type="button" className="danger" onClick={() => deleteRequest(selected._id)}>
                  Delete
                </button>
              </div>
            </RequestDetail>
          )}
        </div>
      )}
    </main>
  );
}
