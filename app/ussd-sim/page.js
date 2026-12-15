'use client';
import { useState } from 'react';
import { BUSINESS } from '../../lib/plans';

// A test phone for the USSD menu. It calls the same /api/ussd that Africa's Talking will call.
export default function Sim() {
  const [phone, setPhone] = useState('255700000000');
  const [chain, setChain] = useState([]);
  const [screen, setScreen] = useState('');
  const [input, setInput] = useState('');
  const [done, setDone] = useState(true);
  const [sid, setSid] = useState('');

  async function send(text, id = sid) {
    const f = new FormData();
    f.set('sessionId', id); f.set('serviceCode', BUSINESS.ussd); f.set('phoneNumber', '+' + phone); f.set('text', text);
    const t = await (await fetch('/api/ussd', { method: 'POST', body: f })).text();
    setScreen(t.replace(/^(CON|END) /, '')); setDone(t.startsWith('END'));
  }
  const dial = () => { const id = 'sim-' + Date.now(); setSid(id); setChain([]); setInput(''); send('', id); };
  const go = () => { const c = [...chain, input]; setChain(c); setInput(''); send(c.join('*')); };

  return (
    <main className="wrap" style={{ maxWidth: 380 }}>
      <h1 className="brand">USSD test phone<small>Same menu people will see on {BUSINESS.ussd}</small></h1>
      <p><input type="text" aria-label="Phone number" value={phone} onChange={(e) => setPhone(e.target.value)} /></p>
      <div className="phone">
        <pre aria-live="polite">{screen || 'Press Dial to start.'}</pre>
        {!done && <div className="row"><input type="text" inputMode="numeric" aria-label="Your reply" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go()} style={{ flex: 1 }} /><button className="primary" onClick={go}>Send</button></div>}
        {done && <button className="primary" onClick={dial}>Dial {BUSINESS.ussd}</button>}
      </div>
      <p className="foot">Demo mode (before the database key is added): number 255700000000, PIN 1234.</p>
    </main>
  );
}
