import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { startDemo } from '../demo.js';

export default function AuthPage({ mode }) {
  const signup = mode === 'signup';
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  function submit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    api(`/auth/${mode}`, { method: 'POST', body: { email, password } }).then(
      ({ user }) => {
        setUser(user);
        navigate('/', { replace: true });
      },
      (err) => {
        setError(err.message);
        setSubmitting(false);
      },
    );
  }

  function watchDemo() {
    setError('');
    setSubmitting(true);
    startDemo(false).catch((err) => {
      setError(err.message);
      setSubmitting(false);
    });
  }

  return (
    <main className="page narrow">
      <section className="card demo-invite">
        <p>
          <strong>Just looking?</strong> Watch Hookshot capture real requests live, with no sign-up.
        </p>
        <button type="button" onClick={watchDemo} disabled={submitting}>
          Watch a live demo
        </button>
      </section>

      <h1>{signup ? 'Create an account' : 'Log in'}</h1>

      {/* These attributes help the user and password managers; the server does the real checks. */}
      <form className="card auth-form" onSubmit={submit}>
        <label htmlFor="email">Email</label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />

        <label htmlFor="password">Password</label>
        <input
          id="password"
          type="password"
          autoComplete={signup ? 'new-password' : 'current-password'}
          required
          minLength={signup ? 8 : undefined}
          maxLength={128}
          aria-describedby={signup ? 'password-hint' : undefined}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        {signup && (
          <p id="password-hint" className="muted">
            At least 8 characters
          </p>
        )}

        <button type="submit" disabled={submitting}>
          {signup ? 'Create account' : 'Log in'}
        </button>
      </form>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      {signup ? (
        <p>
          Have an account? <Link to="/login">Log in</Link>
        </p>
      ) : (
        <p>
          No account? <Link to="/signup">Sign up</Link>
        </p>
      )}
    </main>
  );
}
