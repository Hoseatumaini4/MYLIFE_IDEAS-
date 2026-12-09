'use client';
import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { sb } from '../lib/supabase';
import { db, saveEntry, sync, ai, processPending } from '../lib/db';

async function kick() {
  const uid = localStorage.getItem('uid');
  if (!uid || !navigator.onLine) return;
  await processPending();
  await sync(uid);
}

export default function Home() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState('');
  const [text, setText] = useState('');
  const [lang, setLang] = useState('en');
  const [rec, setRec] = useState(false);
  const [busy, setBusy] = useState('');
  const [online, setOnline] = useState(true);
  const mr = useRef(null);
  const entries = useLiveQuery(() => db.entries.orderBy('created_at').reverse().filter((e) => !e.deleted).toArray(), []) || [];

  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');
    const cached = localStorage.getItem('uid');
    sb.auth.getSession().then(({ data }) => {
      setUser(data.session?.user || (cached ? { id: cached } : null));
      setReady(true);
    });
    const { data: s } = sb.auth.onAuthStateChange((ev, ses) => {
      if (ses?.user) { localStorage.setItem('uid', ses.user.id); setUser(ses.user); }
      if (ev === 'SIGNED_OUT') { localStorage.removeItem('uid'); setUser(null); }
    });
    const on = () => { setOnline(true); kick(); }, off = () => setOnline(false);
    setOnline(navigator.onLine);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    const t = setInterval(kick, 60000);
    return () => { s.subscription.unsubscribe(); clearInterval(t); window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);

  useEffect(() => { if (user?.id) kick(); }, [user?.id]);

  async function auth(up) {
    setMsg('');
    const f = up ? sb.auth.signUp : sb.auth.signInWithPassword;
    const { data, error } = await f.call(sb.auth, { email, password: pw });
    if (error) return setMsg(error.message);
    if (up && !data.session) setMsg('Check your email to confirm, then sign in.');
  }

  async function add() {
    if (!text.trim()) return;
    await saveEntry({ body: text.trim(), lang });
    setText(''); kick();
  }

  async function toggleRec() {
    if (rec) { mr.current.stop(); return; }
    const s = await navigator.mediaDevices.getUserMedia({ audio: true });
    const chunks = [];
    const m = new MediaRecorder(s); mr.current = m;
    m.ondataavailable = (e) => chunks.push(e.data);
    m.onstop = async () => {
      s.getTracks().forEach((t) => t.stop()); setRec(false);
      const id = crypto.randomUUID();
      await db.audio.put({ id, blob: new Blob(chunks, { type: m.mimeType }) });
      await saveEntry({ id, body: '', lang, pending: 1 });
      kick();
    };
    m.start(); setRec(true);
  }

  async function develop(e) {
    setBusy(e.id);
    try {
      const t = await ai({ action: 'develop', lang: e.lang, text: e.body });
      await saveEntry({ ...e, ai: [...(e.ai || []), { kind: 'develop', text: t, at: new Date().toISOString() }] });
      kick();
    } catch (x) { alert(x.message); }
    setBusy('');
  }

  async function analyze() {
    setBusy('report');
    try {
      const since = Date.now() - 30 * 864e5;
      const notes = entries.filter((e) => e.kind !== 'report' && !e.pending && new Date(e.created_at) > since)
        .map((e) => `[${e.created_at.slice(0, 16)}] ${e.body}`).join('\n\n');
      if (!notes) throw new Error('No entries in the last 30 days.');
      const t = await ai({ action: 'analyze', lang, text: notes });
      await saveEntry({ body: t, lang, kind: 'report' });
      kick();
    } catch (x) { alert(x.message); }
    setBusy('');
  }

  async function edit(e) {
    const t = prompt('Edit entry', e.body);
    if (t !== null && t !== e.body) { await saveEntry({ ...e, body: t }); kick(); }
  }

  async function exportAll() {
    const all = await db.entries.toArray();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(all, null, 2)], { type: 'application/json' }));
    a.download = 'journal-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
  }

  if (!ready) return <main />;
  if (!user) return (
    <main>
      <h1>Idea Journal</h1>
      <p>Sign in to write, speak and keep your ideas safe.</p>
      <p><input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} /></p>
      <p><input type="password" placeholder="Password (8+ characters)" value={pw} onChange={(e) => setPw(e.target.value)} /></p>
      <div className="bar"><button className="go" onClick={() => auth(false)}>Sign in</button><button onClick={() => auth(true)}>Create account</button></div>
      <p className="off">{msg}</p>
    </main>
  );

  return (
    <main>
      <div className="top">
        <h1>Idea Journal</h1>
        <div className="bar">
          <span className={online ? 'meta' : 'meta off'}>{online ? 'Online' : 'Offline: saving on this device'}</span>
          <button onClick={exportAll}>Export</button>
          <button onClick={() => sb.auth.signOut()}>Sign out</button>
        </div>
      </div>
      <textarea placeholder="Write an idea, story, experience or lesson…" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="bar" style={{ marginTop: 8 }}>
        <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label="Language">
          <option value="en">English</option><option value="sw">Kiswahili</option>
        </select>
        <button className="go" onClick={add}>Save entry</button>
        <button className={rec ? 'rec' : ''} onClick={toggleRec}>{rec ? 'Stop recording' : 'Speak'}</button>
        <button onClick={analyze} disabled={!online || busy === 'report'}>{busy === 'report' ? 'Analyzing…' : 'Analyze last 30 days'}</button>
      </div>
      {entries.length === 0 && <p className="meta">No entries yet. Write or speak your first idea.</p>}
      {entries.map((e) => (
        <div className="entry" key={e.id}>
          <div className="meta">
            <span>{new Date(e.created_at).toLocaleString()}</span>
            <span>{e.lang === 'sw' ? 'Kiswahili' : 'English'}</span>
            {e.kind === 'report' && <span>AI report</span>}
            {e.pending ? <span className="off">Waiting to transcribe</span> : null}
            {e.dirty ? <span className="off">Not synced yet</span> : null}
          </div>
          <div className={'body' + (e.kind === 'report' ? ' report' : '')}>{e.body || '…'}</div>
          {(e.ai || []).map((a, i) => <div className="ai" key={i}><div className="meta">AI notes, {new Date(a.at).toLocaleString()}</div>{a.text}</div>)}
          <div className="bar">
            {e.kind !== 'report' && !e.pending && <button onClick={() => develop(e)} disabled={!online || busy === e.id}>{busy === e.id ? 'Working…' : 'Develop this'}</button>}
            {!e.pending && <button onClick={() => edit(e)}>Edit</button>}
            <button onClick={() => confirm('Delete this entry?') && saveEntry({ ...e, deleted: true }).then(kick)}>Delete</button>
          </div>
        </div>
      ))}
    </main>
  );
}
