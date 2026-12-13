// Everything here was sent by a stranger: render it only as text, never as HTML, href, src or style.
// children: the buttons that act on this request, drawn beside its heading.
export default function RequestDetail({ request, children }) {
  // 'http://x' + url, not new URL(url, base): a path starting with // would be read as a host name.
  const url = new URL('http://x' + request.url);
  const query = [...url.searchParams];
  // Mongoose leaves empty objects out of JSON, so a request sent with no headers has no headers field.
  const headers = Object.entries(request.headers ?? {});

  return (
    <article className="card detail">
      <div className="detail-head">
        <h2>
          <span className={`method method-${request.method.toLowerCase()}`}>{request.method}</span>{' '}
          <span className="request-url">{url.pathname}</span>
        </h2>
        {children}
      </div>
      <p className="muted">
        {new Date(request.createdAt).toLocaleString()} from {request.ip}
      </p>

      {query.length > 0 && <NameValueTable title="Query parameters" rows={query} />}
      {headers.length > 0 && <NameValueTable title="Headers" rows={headers} />}

      <h3>Body</h3>
      {request.body ? <pre>{formatBody(request.body)}</pre> : <p className="muted">No body</p>}
    </article>
  );
}

function NameValueTable({ title, rows }) {
  return (
    <>
      <h3>{title}</h3>
      <table>
        <tbody>
          {/* A captured request never changes and query names can repeat, so the index is a stable key here. */}
          {rows.map(([name, value], index) => (
            <tr key={index}>
              <th scope="row">{name}</th>
              {/* Node gives repeated headers such as set-cookie as an array; String() joins it with commas. */}
              <td>{String(value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function formatBody(body) {
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
}
