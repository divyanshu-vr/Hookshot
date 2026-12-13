import { useState } from 'react';
import { api } from '../api.js';

// What the bin answers to every request it captures. Failures go to the bin page's one error paragraph.
export default function ReplySettings({ bin, onSaved, onError }) {
  const [status, setStatus] = useState(String(bin.replyStatus));
  const [body, setBody] = useState(bin.replyBody);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  function save(event) {
    event.preventDefault();
    onError('');
    setSaving(true);
    api(`/bins/${bin._id}`, { method: 'PATCH', body: { replyStatus: Number(status), replyBody: body } }).then(
      (updated) => {
        onSaved(updated);
        setSaved(true);
        setSaving(false);
      },
      (err) => {
        onError(err.message);
        setSaving(false);
      },
    );
  }

  return (
    <details className="card reply">
      <summary>
        Reply: {bin.replyStatus}, {bin.replyBody ? 'custom body' : 'default body'}
      </summary>
      <form className="reply-form" onSubmit={save}>
        <label htmlFor="reply-status">Status code</label>
        <input
          id="reply-status"
          type="number"
          min={200}
          max={599}
          required
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setSaved(false);
          }}
        />
        <label htmlFor="reply-body">Body</label>
        <textarea
          id="reply-body"
          rows={4}
          maxLength={10_000}
          aria-describedby="reply-hint"
          value={body}
          onChange={(event) => {
            setBody(event.target.value);
            setSaved(false);
          }}
        />
        <p id="reply-hint" className="muted">
          Empty sends the default {'{ "ok": true, "id": … }'}. JSON is sent as JSON, anything else as plain text.
        </p>
        <div>
          <button type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Save reply'}
          </button>{' '}
          {saved && <span role="status">Saved</span>}
        </div>
      </form>
    </details>
  );
}
