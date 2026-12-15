'use client';
import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { sb } from '../lib/supabase';
import { db, saveEntry, sync, ai, processPending, processInfo } from '../lib/db';

let setStatus = () => {};
let running = false;
async function kick() {
  const uid = localStorage.getItem('uid');
  if (!uid || running) return;
  if (!navigator.onLine) { setStatus({ state: 'offline' }); return; }
  running = true; setStatus((s) => ({ ...s, state: 'syncing' }));
  try {
    await processPending();
    await processInfo();
    const r = await sync();
    setStatus(r.ok ? { state: 'ok', at: new Date() } : { state: 'error', msg: r.error });
  } finally { running = false; }
}

const AREAS = { body: 'Body', soul: 'Soul', spirit: 'Spirit' };
const FIELDS = [['where', 'Where'], ['what', 'What'], ['whom', 'With whom'], ['credentials', 'Credentials'], ['ideology', 'Ideology']];
const dk = (d) => new Date(d).toLocaleDateString('en-CA');
function dayLabel(k) {
  if (k === dk(Date.now())) return 'Today';
  if (k === dk(Date.now() - 864e5)) return 'Yesterday';
  return new Date(k + 'T00:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
const hhmm = (d) => new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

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
  const [status, setSt] = useState({ state: 'idle' });
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [area, setArea] = useState('all');
  const [day, setDay] = useState('');
  const mr = useRef(null);
  const all = useLiveQuery(() => db.entries.orderBy('created_at').reverse().filter((e) => !e.deleted).toArray(), []) || [];
  const online = status.state !== 'offline';

  useEffect(() => {
    setStatus = setSt;
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');
    const cached = localStorage.getItem('uid');
    sb.auth.getSession().then(({ data }) => {
      if (!data.session && navigator.onLine) localStorage.removeItem('uid');
      setUser(data.session?.user || (!navigator.onLine && cached ? { id: cached } : null));
      setReady(true);
    });
    const { data: s } = sb.auth.onAuthStateChange((ev, ses) => {
      if (ses?.user) { localStorage.setItem('uid', ses.user.id); setUser(ses.user); }
      if (ev === 'SIGNED_OUT') { localStorage.removeItem('uid'); setUser(null); }
    });
    const on = () => kick(), off = () => setSt({ state: 'offline' });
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
    let s;
    try { s = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return alert('Microphone access is blocked. Allow it in your browser settings.'); }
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
      const notes = all.filter((e) => e.kind !== 'report' && !e.pending && new Date(e.created_at) > since)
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
    if (t !== null && t !== e.body) { await saveEntry({ ...e, body: t, info: null }); kick(); }
  }
  async function exportAll() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(await db.entries.toArray(), null, 2)], { type: 'application/json' }));
    a.download = 'mylifeseen-' + dk(Date.now()) + '.json'; a.click();
  }

  if (!ready) return null;
  if (!user) return (
    <div className="auth">
      <div className="welcome">
        <h1>MyLifeSeen</h1>
        <div className="rule" />
        <p className="lead">Your life, remembered in time.</p>
        <p className="sub">Speak or write freely. Your words are kept safe, organized by time, and ready to recall at any moment.</p>
      </div>
      <div className="card">
        <p className="hint">Welcome. Sign in, or create your private account.</p>
        <p><input type="email" placeholder="Email" aria-label="Email" value={email} onChange={(e) => setEmail(e.target.value)} /></p>
        <p><input type="password" placeholder="Password (8 or more characters)" aria-label="Password" value={pw} onChange={(e) => setPw(e.target.value)} /></p>
        <div className="row"><button className="primary" onClick={() => auth(false)}>Sign in</button><button onClick={() => auth(true)}>Create account</button></div>
        {msg && <p className="warn">{msg}</p>}
      </div>
    </div>
  );

  const notes = all.filter((e) => e.kind !== 'report');
  const days = new Set(notes.map((e) => dk(e.created_at)));
  let streak = 0, d = new Date();
  if (!days.has(dk(d))) d = new Date(Date.now() - 864e5);
  while (days.has(dk(d))) { streak++; d = new Date(d.getTime() - 864e5); }
  const week = notes.filter((e) => Date.now() - new Date(e.created_at) < 7 * 864e5).length;
  const shown = all.filter((e) => (filter === 'all' || (filter === 'report') === (e.kind === 'report')) && (!q || e.body.toLowerCase().includes(q.toLowerCase())) && (area === 'all' || e.info?.area === area) && (!day || dk(e.created_at) === day));
  const h = new Date().getHours();
  const greet = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const groups = [];
  shown.forEach((e) => { const k = dk(e.created_at); (groups.find((g) => g.k === k) || (groups.push({ k, items: [] }), groups[groups.length - 1])).items.push(e); });
  const label = { ok: status.at ? 'Synced ' + hhmm(status.at) : 'Synced', syncing: 'Syncing…', offline: 'Offline, saved on this device', error: 'Sync problem', idle: 'Ready' }[status.state];

  return (
    <>
      <header className="bar"><div className="in">
        <h1 className="brand">MyLifeSeen<small>Ideas, stories and lessons</small></h1>
        <div className="row">
          <span className={'chip ' + status.state} role="status"><i className="dot" />{label}</span>
          <button className="link" onClick={exportAll}>Export</button>
          <button className="link" onClick={() => sb.auth.signOut()}>Sign out</button>
        </div>
      </div></header>
      <main className="wrap">
        {status.state === 'error' && (
          <div className="banner"><span><b>Your entries are safe on this device, but not synced yet.</b><br />{status.msg}</span><button onClick={kick}>Try again</button></div>
        )}
        <div className="hello"><h2>{greet}, welcome back.</h2><p>What is on your mind today?</p></div>
        <div className="stats">
          <div className="stat"><b>{notes.length}</b><span>Entries</span></div>
          <div className="stat"><b>{week}</b><span>Last 7 days</span></div>
          <div className="stat"><b>{streak}</b><span>Day streak</span></div>
        </div>
        <div className="card">
          <textarea placeholder="Write an idea, story, experience or lesson…" aria-label="New entry" value={text} onChange={(e) => setText(e.target.value)} />
          <div className="row" style={{ marginTop: 10, justifyContent: 'space-between' }}>
            <div className="row">
              <div className="seg" role="group" aria-label="Language">
                <button aria-pressed={lang === 'en'} onClick={() => setLang('en')}>English</button>
                <button aria-pressed={lang === 'sw'} onClick={() => setLang('sw')}>Kiswahili</button>
              </div>
              <button className={rec ? 'rec' : ''} onClick={toggleRec}>{rec ? <><i />Stop recording</> : 'Speak'}</button>
            </div>
            <button className="primary" onClick={add}>Save entry</button>
          </div>
        </div>
        <div className="tools">
          <div className="tabs">
            {[['all', 'All'], ['note', 'Entries'], ['report', 'Reports']].map(([k, n]) => <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>{n}</button>)}
          </div>
          <div className="row">
            <input className="search" type="search" placeholder="Search" aria-label="Search entries" value={q} onChange={(e) => setQ(e.target.value)} />
            <button onClick={analyze} disabled={!online || busy === 'report'}>{busy === 'report' ? 'Analyzing…' : 'Analyze 30 days'}</button>
          </div>
        </div>
        <div className="tools2">
          <div className="tabs">
            {[['all', 'Every area'], ['body', 'Body'], ['soul', 'Soul'], ['spirit', 'Spirit']].map(([k, n]) => <button key={k} aria-pressed={area === k} onClick={() => setArea(k)}>{n}</button>)}
          </div>
          <label className="row go">Go to date <input type="date" value={day} onChange={(e) => setDay(e.target.value)} />{day && <button className="link" onClick={() => setDay('')}>Clear</button>}</label>
        </div>
        {groups.length === 0 && <div className="empty">{all.length ? 'Nothing matches your search.' : 'Your journal is empty. Write or speak your first idea above.'}</div>}
        {groups.map((g) => (
          <section key={g.k}>
            <h2 className="day">{dayLabel(g.k)}</h2>
            {g.items.map((e) => (
              <article className={'entry' + (e.kind === 'report' ? ' report' : '')} key={e.id}>
                <div className="meta">
                  <span>{hhmm(e.created_at)}</span>
                  <span className="tag">{e.kind === 'report' ? '30-day analysis' : e.lang === 'sw' ? 'Kiswahili' : 'English'}</span>
                  {AREAS[e.info?.area] && <span className="tag gold">{AREAS[e.info.area]}</span>}
                  {e.pending ? <span className="warn">Waiting to transcribe</span> : null}
                  {e.dirty && !e.pending ? <span className="warn">Not synced yet</span> : null}
                </div>
                <div className="body">{e.body || '…'}</div>
                {e.info && FIELDS.some(([k]) => e.info[k]) && (
                  <dl className="info">{FIELDS.map(([k, n]) => e.info[k] ? <div key={k}><dt>{n}</dt><dd>{e.info[k]}</dd></div> : null)}</dl>
                )}
                {(e.ai || []).map((a, i) => (
                  <details className="ainote" key={i}><summary>AI notes, {new Date(a.at).toLocaleDateString()}</summary><div className="txt">{a.text}</div></details>
                ))}
                <div className="actions">
                  {e.kind !== 'report' && !e.pending && <button className="link" onClick={() => develop(e)} disabled={!online || busy === e.id}>{busy === e.id ? 'Working…' : 'Develop with AI'}</button>}
                  {!e.pending && <button className="link" onClick={() => edit(e)}>Edit</button>}
                  <button className="link" onClick={() => confirm('Delete this entry?') && saveEntry({ ...e, deleted: true }).then(kick)}>Delete</button>
                </div>
              </article>
            ))}
          </section>
        ))}
      </main>
    </>
  );
}
