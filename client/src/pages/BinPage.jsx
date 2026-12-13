import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api } from '../api.js';
import { forgetBin, rememberBin } from '../myBins.js';
import { mergeRequests } from '../mergeRequests.js';
import RequestDetail from '../components/RequestDetail.jsx';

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
  const [copied, setCopied] = useState(false);
  const sendTestButton = useRef(null);

  useEffect(() => {
    // StrictMode runs effects twice in development, so the first run must be fully undone.
    let cancelled = false;
    let source;

    api(`/bins/${id}`).then(
      (loaded) => {
        if (cancelled) return;
        setBin(loaded);
        rememberBin(loaded);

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
        if (cancelled) return;
        if (err.status === 404) forgetBin(id);
        setError(err.message);
      },
    );

    return () => {
      cancelled = true;
      source?.close();
    };
  }, [id]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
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
  const selected = requests.find((request) => request._id === selectedId) ?? requests[0];
  const count = requests.length;

  function copyUrl() {
    setError('');
    navigator.clipboard.writeText(captureUrl).then(
      () => setCopied(true),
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
        if (res.ok) return;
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
        // Clear requests is about to be disabled, which would drop keyboard focus to the page.
        sendTestButton.current.focus();
      },
      (err) => setError(err.message),
    );
  }

  function deleteBin() {
    setError('');
    if (!window.confirm('Delete this bin and everything it captured?')) return;
    api(`/bins/${id}`, { method: 'DELETE' }).then(
      () => {
        forgetBin(id);
        navigate('/');
      },
      (err) => setError(err.message),
    );
  }

  return (
    <main className="page">
      <header className="bin-header">
        <Link to="/">← All bins</Link>
        <h1>{bin.name || 'Untitled bin'}</h1>
        <span role="status" className={`status status-${status}`}>
          {STATUS_TEXT[status]}
        </span>
      </header>

      <section className="card">
        <label htmlFor="capture-url">Send any HTTP request to this URL</label>
        <div className="url-row">
          <input id="capture-url" readOnly value={captureUrl} onFocus={(event) => event.target.select()} />
          <button type="button" onClick={copyUrl}>
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button type="button" ref={sendTestButton} onClick={sendTestRequest}>
            Send test request
          </button>
        </div>
        <pre>{`curl -X POST "${captureUrl}/orders?source=curl" -d "hello=world"`}</pre>
      </section>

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
          <ul className="request-list">
            {requests.map((request) => (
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
          <RequestDetail request={selected} />
        </div>
      )}
    </main>
  );
}
