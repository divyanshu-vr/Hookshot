export async function api(path, { method = 'GET', body } = {}) {
  const options = { method };
  if (body !== undefined) {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(body);
  }

  const res = await fetch(`/api${path}`, options);
  if (res.status === 204) return null;

  // A failed proxy may answer with HTML instead of JSON.
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    // The session has ended (expired, or logged out in another tab). Auth routes report their own 401s.
    if (res.status === 401 && !path.startsWith('/auth/')) window.location.assign('/login');
    const error = new Error(data?.error ?? `Request failed (${res.status})`);
    error.status = res.status;
    throw error;
  }
  return data;
}
