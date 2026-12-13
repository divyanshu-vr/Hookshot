import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';

export default function Header() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');

  function logOut() {
    setError('');
    api('/auth/logout', { method: 'POST' }).then(
      () => {
        setUser(null);
        navigate('/login');
      },
      // The session still exists on the server, so do not pretend to be logged out.
      (err) => setError(err.message),
    );
  }

  return (
    <header className="site-header">
      <Link to="/" className="brand">
        Hookshot
      </Link>
      {user && (
        <>
          <span className="muted">{user.email}</span>
          <button type="button" onClick={logOut}>
            Log out
          </button>
        </>
      )}
      {error && (
        <span role="alert" className="error">
          {error}
        </span>
      )}
    </header>
  );
}
