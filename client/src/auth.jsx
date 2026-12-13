import { createContext, useContext, useEffect, useState } from 'react';
import { Navigate } from 'react-router';
import { api } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // undefined while /auth/me is loading, null when logged out, { id, email } when logged in.
  const [user, setUser] = useState();

  useEffect(() => {
    api('/auth/me').then(
      (data) => setUser(data.user),
      // If the server cannot be reached, show the login page rather than "Loading…" forever.
      () => setUser(null),
    );
  }, []);

  return <AuthContext value={{ user, setUser }}>{children}</AuthContext>;
}

export function useAuth() {
  return useContext(AuthContext);
}

const loading = (
  <main className="page narrow">
    <p className="muted">Loading…</p>
  </main>
);

// Only a convenience for the user: the API refuses every bins request without a session anyway.
export function RequireAuth({ children }) {
  const { user } = useAuth();
  if (user === undefined) return loading;
  return user ? children : <Navigate to="/login" replace />;
}

export function GuestOnly({ children }) {
  const { user } = useAuth();
  if (user === undefined) return loading;
  return user ? <Navigate to="/" replace /> : children;
}
