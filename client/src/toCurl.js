// Headers curl sets by itself, or that would be wrong when the request is sent again.
const SKIP = new Set(['host', 'content-length', 'connection', 'accept-encoding']);

// Bash single quotes: nothing inside them is special, and a ' is written as '\''. Every captured value was chosen
// by a stranger, so each one is quoted, or pasting the command could run whatever they wrote.
const quote = (text) => `'${String(text).replaceAll("'", "'\\''")}'`;

// A bash command that sends a captured request again, to the same bin.
export function toCurl(request, captureUrl) {
  const parts = ['curl', '-X', quote(request.method), quote(captureUrl + request.url)];
  for (const [name, value] of Object.entries(request.headers ?? {})) {
    if (!SKIP.has(name)) parts.push('-H', quote(`${name}: ${value}`));
  }
  if (request.body) parts.push('--data-raw', quote(request.body));
  return parts.join(' ');
}
