import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { STEPS, pause } from '../demo.js';

// Plays the demo once, narrating each step. Every request is real: it goes through the server, into MongoDB and
// back to this page over the live stream, like one sent from anywhere else.
export default function DemoPanel({ binId, onBinChange, onError }) {
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState('');

  useEffect(() => {
    // StrictMode mounts twice in development: the first run is cancelled during its first pause, before it sends anything.
    let cancelled = false;

    async function send(method, path, init) {
      // no-referrer: the captured headers then do not include this page's URL.
      const res = await fetch(`/h/${binId}${path}`, { method, ...init, referrerPolicy: 'no-referrer' });
      return res.status;
    }

    async function setReply(replyStatus, replyBody) {
      onBinChange(await api(`/bins/${binId}`, { method: 'PATCH', body: { replyStatus, replyBody } }));
    }

    async function play() {
      for (let i = 1; i < STEPS.length; i++) {
        // Time to read the step before; the first one is shorter so something happens quickly.
        await pause(i === 1 ? 3000 : 6000);
        if (cancelled) return;
        setIndex(i);
        setResult('');
        const text = await STEPS[i].run?.(send, setReply);
        if (!cancelled && text) setResult(text);
      }
    }

    play().catch((err) => {
      if (!cancelled) onError(err.message);
    });
    return () => {
      cancelled = true;
    };
    // Runs once per bin: the callbacks are state setters, which React keeps the same.
  }, [binId, onBinChange, onError]);

  const step = STEPS[index];
  const done = index === STEPS.length - 1;
  return (
    <section className="card demo" aria-live="polite">
      <p className="demo-progress">{done ? 'Demo finished' : `Live demo · step ${index + 1} of ${STEPS.length}`}</p>
      <div className="demo-bar">
        <div style={{ width: `${((index + 1) / STEPS.length) * 100}%` }} />
      </div>
      <h2>{step.title}</h2>
      <p>{step.say}</p>
      {result && <p className="demo-result">{result}</p>}
    </section>
  );
}
