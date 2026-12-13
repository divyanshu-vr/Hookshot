import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api } from '../api.js';
import { startDemo } from '../demo.js';

export default function Home() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [bins, setBins] = useState([]);

  useEffect(() => {
    // StrictMode runs effects twice in development, so the first run's answer must be ignored.
    let cancelled = false;
    api('/bins').then(
      (list) => {
        if (!cancelled) setBins(list);
      },
      (err) => {
        if (!cancelled) setError(err.message);
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  function createBin(event) {
    event.preventDefault();
    setError('');
    setCreating(true);
    api('/bins', { method: 'POST', body: { name } }).then(
      (bin) => navigate(`/b/${bin._id}`),
      (err) => {
        setError(err.message);
        setCreating(false);
      },
    );
  }

  function watchDemo() {
    setError('');
    setCreating(true);
    startDemo(true).catch((err) => {
      setError(err.message);
      setCreating(false);
    });
  }

  return (
    <main className="page narrow">
      <h1>Hookshot</h1>
      <p>
        A bin is a private URL that records every HTTP request sent to it, so you can see exactly
        what a service sends before your own endpoint exists.{' '}
        <button type="button" className="link-button" onClick={watchDemo} disabled={creating}>
          Watch a live demo
        </button>
      </p>

      <form className="card create-form" onSubmit={createBin}>
        <label htmlFor="bin-name" className="sr-only">
          Bin name
        </label>
        <input
          id="bin-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Name (optional), e.g. Payment webhook"
          maxLength={60}
        />
        <button type="submit" disabled={creating}>
          {creating ? 'Creating…' : 'Create bin'}
        </button>
      </form>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      {bins.length > 0 && (
        <section>
          <h2>Your bins</h2>
          <ul className="bin-list">
            {bins.map((bin) => (
              <li key={bin._id}>
                <Link to={`/b/${bin._id}`}>
                  {bin.name || 'Untitled bin'} <code>{bin._id}</code>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
