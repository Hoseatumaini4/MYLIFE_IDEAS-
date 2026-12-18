'use client';
import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { sb } from '../lib/supabase';
import { db, saveEntry, sync, ai, processPending, processInfo, processPlaces, patch, getLoc } from '../lib/db';
import { CATS, AREAS, areasOf, curatedOf, txt } from '../lib/schema';
import TimeView from './TimeView';
import Questions from './Questions';
import Report from './Report';
import Curated from './Curated';
import Settings from './Settings';
import { usePrefs } from '../lib/prefs';
import { t, loc } from '../lib/i18n';
import { bucket } from '../lib/time';

const filedAt = (t) => bucket('day', t).label + ' · ' + bucket('4hours', t).label.split(' ').pop();

let setStatus = () => {};
let running = false;
let aiBusy = false;
async function kick() {
  const uid = localStorage.getItem('uid');
  if (!uid || running) return;
  if (!navigator.onLine) { setStatus({ state: 'offline' }); return; }
  running = true; setStatus((s) => ({ ...s, state: 'syncing' }));
  try {
    const r = await sync();
    setStatus(r.ok ? { state: 'ok', at: new Date() } : { state: 'error', msg: r.error });
  } finally { running = false; }
  if (aiBusy || !navigator.onLine) return;
  aiBusy = true;
  try {
    await Promise.all([processPending(), processPlaces()]);
    await processInfo();
    const r2 = await sync();
    if (!r2.ok) setStatus({ state: 'error', msg: r2.error });
  } finally { aiBusy = false; }
}

const mapUrl = (l) => `https://www.openstreetmap.org/?mlat=${l.lat}&mlon=${l.lon}#map=17/${l.lat}/${l.lon}`;
const dk = (d) => new Date(d).toLocaleDateString('en-CA');
function dayLabel(k) {
  if (k === dk(Date.now())) return t('Today');
  if (k === dk(Date.now() - 864e5)) return t('Yesterday');
  return new Date(k + 'T00:00').toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
const hhmm = (d) => new Date(d).toLocaleTimeString(loc() || [], { hour: '2-digit', minute: '2-digit' });

export default function Home() {
  const [prefs, setPref] = usePrefs();
  const changePref = (k, v) => { setPref(k, v); if (k === 'ui') setLang(v); };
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
  const everything = useLiveQuery(() => db.entries.orderBy('created_at').reverse().filter((e) => !e.deleted).toArray(), []) || [];
  const all = everything.filter((e) => e.kind !== 'period');
  const [view, setView] = useState('journal');
  const [jump, setJump] = useState(null);
  const [toast, setToast] = useState('');
  const filed = (ts) => { setToast(t('Saved and filed under ') + filedAt(ts)); setTimeout(() => setToast(''), 9000); };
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
    const tick = setInterval(kick, 60000);
    return () => { s.subscription.unsubscribe(); clearInterval(tick); window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  useEffect(() => { if (user?.id) kick(); }, [user?.id]);

  async function auth(up) {
    setMsg('');
    const f = up ? sb.auth.signUp : sb.auth.signInWithPassword;
    const { data, error } = await f.call(sb.auth, { email, password: pw });
    if (error) return setMsg(error.message);
    if (up && !data.session) setMsg(t('Check your email to confirm, then sign in.'));
  }
  async function add() {
    if (!text.trim()) return;
    const e = await saveEntry({ body: text.trim(), lang });
    setText(''); kick(); filed(e.created_at);
    getLoc().then((l) => l && patch(e.id, { loc: l })).then(kick);
  }
  async function toggleRec() {
    if (rec) { mr.current.stop(); return; }
    let s;
    try { s = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return alert(t('Microphone access is blocked. Allow it in your browser settings.')); }
    const chunks = [];
    const locP = getLoc();
    const m = new MediaRecorder(s); mr.current = m;
    m.ondataavailable = (e) => chunks.push(e.data);
    m.onstop = async () => {
      s.getTracks().forEach((t) => t.stop()); setRec(false);
      const id = crypto.randomUUID();
      await db.audio.put({ id, blob: new Blob(chunks, { type: m.mimeType }) });
      await saveEntry({ id, body: '', lang, pending: 1 });
      locP.then((l) => l && patch(id, { loc: l }));
      filed(Date.now());
      kick();
    };
    m.start(); setRec(true);
  }
  async function develop(e) {
    setBusy(e.id);
    try {
      const out = await ai({ action: 'develop', lang: e.lang, text: curatedOf(e) || e.body });
      await saveEntry({ ...e, ai: [...(e.ai || []), { kind: 'develop', text: out, at: new Date().toISOString() }] });
      kick();
    } catch (x) { alert(x.message); }
    setBusy('');
  }
  async function analyze() {
    setBusy('report');
    try {
      const since = Date.now() - 30 * 864e5;
      const notes = all.filter((e) => e.kind !== 'report' && !e.pending && new Date(e.created_at) > since)
        .map((e) => `[${e.created_at.slice(0, 16)}] ${curatedOf(e) || e.body}`).join('\n\n');
      if (!notes) throw new Error(t('No entries in the last 30 days.'));
      const out = await ai({ action: 'analyze', lang, text: notes });
      await saveEntry({ body: out, lang, kind: 'report' });
      kick();
    } catch (x) { alert(x.message); }
    setBusy('');
  }
  async function edit(e) {
    const nt = prompt(t('Edit entry'), e.body);
    if (nt !== null && nt !== e.body) { await saveEntry({ ...e, body: nt, info: null }); kick(); }
  }
  // Clears this device on sign out, so the next person cannot see these entries.
  async function signOut() {
    await kick();
    const unsent = await db.entries.filter((e) => !!(e.dirty || e.pending)).count();
    if (unsent && !confirm(unsent + ' ' + t('entries are not synced yet and will be lost if you sign out. Press Cancel to keep them (use Export to save a copy). Sign out anyway?'))) return;
    const { error } = await sb.auth.signOut({ scope: 'local' });
    if (error) return alert(error.message);
    await Promise.all([db.entries.clear(), db.audio.clear(), db.meta.clear()]);
  }
  async function exportAll() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(await db.entries.toArray(), null, 2)], { type: 'application/json' }));
    a.download = 'mylifeseen-' + dk(Date.now()) + '.json'; a.click();
  }

  if (!ready) return null;
  if (!user) return (
    <div className="auth">
      <Settings prefs={prefs} set={changePref} />
      <div className="welcome">
        <h1>MyLifeSeen</h1>
        <div className="rule" />
        <p className="lead">{t('Your life, remembered in time.')}</p>
        <p className="sub">{t('Speak or write freely. Your words are kept safe, organized by time, and ready to recall at any moment.')}</p>
      </div>
      <div className="card">
        <p className="hint">{t('Welcome. Sign in, or create your private account.')}</p>
        <p><input type="email" placeholder={t('Email')} aria-label={t('Email')} value={email} onChange={(e) => setEmail(e.target.value)} /></p>
        <p><input type="password" placeholder={t('Password (8 or more characters)')} aria-label={t('Password')} value={pw} onChange={(e) => setPw(e.target.value)} /></p>
        <div className="row"><button className="primary" onClick={() => auth(false)}>{t('Sign in')}</button><button onClick={() => auth(true)}>{t('Create account')}</button></div>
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
  const shown = all.filter((e) => (filter === 'all' || (filter === 'report') === (e.kind === 'report')) && (!q || e.body.toLowerCase().includes(q.toLowerCase())) && (area === 'all' || areasOf(e).has(area)) && (!day || dk(e.created_at) === day));
  const h = new Date().getHours();
  const greet = t(h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening');
  const groups = [];
  shown.forEach((e) => { const k = dk(e.created_at); (groups.find((g) => g.k === k) || (groups.push({ k, items: [] }), groups[groups.length - 1])).items.push(e); });
  const label = { ok: status.at ? t('Synced') + ' ' + hhmm(status.at) : t('Synced'), syncing: t('Syncing…'), offline: t('Offline, saved on this device'), error: t('Sync problem'), idle: t('Ready') }[status.state];

  return (
    <>
      <header className="bar"><div className="in">
        <h1 className="brand">MyLifeSeen<small>{t('Ideas, stories and lessons')}</small></h1>
        <nav className="hnav">{[['journal', 'Journal'], ['time', 'Time']].map(([k, n]) => <button key={k} aria-pressed={view === k} onClick={() => setView(k)}>{t(n)}</button>)}</nav>
        <div className="row">
          <span className={'chip ' + status.state} role="status"><i className="dot" />{label}</span>
          <a className="link" href="/pricing">{t('Plans')}</a>
          <button className="link" onClick={exportAll}>{t('Export')}</button>
          <button className="link" onClick={signOut}>{t('Sign out')}</button>
          <Settings prefs={prefs} set={changePref} />
        </div>
      </div></header>
      <main className="wrap">
        {view === 'time' ? <TimeView everything={everything} ai={ai} jump={jump} lang={lang} setLang={setLang} kick={kick} /> : <>
        {status.state === 'error' && (
          <div className="banner"><span><b>{t('Your entries are safe on this device, but not synced yet.')}</b><br />{status.msg}</span><button onClick={kick}>{t('Try again')}</button></div>
        )}
        <div className="hello"><h2>{greet}{t(', welcome back.')}</h2><p>{t('What is on your mind today?')}</p></div>
        {toast && <div className="toast" role="status"><span>{toast}</span><button className="link" onClick={() => { setJump({ unit: 'day', at: Date.now(), n: Date.now() }); setView('time'); }}>{t('View in Time')}</button></div>}
        <div className="stats">
          <div className="stat"><b>{notes.length}</b><span>{t('Entries')}</span></div>
          <div className="stat"><b>{week}</b><span>{t('Last 7 days')}</span></div>
          <div className="stat"><b>{streak}</b><span>{t('Day streak')}</span></div>
        </div>
        <div className="card">
          <textarea placeholder={t('Write an idea, story, experience or lesson…')} aria-label={t('New entry')} value={text} onChange={(e) => setText(e.target.value)} />
          <div className="row" style={{ marginTop: 10, justifyContent: 'space-between' }}>
            <div className="row">
              <div className="seg" role="group" aria-label="Language">
                <button aria-pressed={lang === 'en'} onClick={() => setLang('en')}>English</button>
                <button aria-pressed={lang === 'sw'} onClick={() => setLang('sw')}>Kiswahili</button>
              </div>
              <button className={rec ? 'rec' : ''} onClick={toggleRec}>{rec ? <><i />{t('Stop recording')}</> : t('Speak')}</button>
            </div>
            <button className="primary" onClick={add}>{t('Save entry')}</button>
          </div>
        </div>
        <div className="tools">
          <div className="tabs">
            {[['all', 'All'], ['note', 'Entries'], ['report', 'Reports']].map(([k, n]) => <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>{t(n)}</button>)}
          </div>
          <div className="row">
            <input className="search" type="search" placeholder={t('Search')} aria-label={t('Search entries')} value={q} onChange={(e) => setQ(e.target.value)} />
            <button onClick={analyze} disabled={!online || busy === 'report'}>{busy === 'report' ? t('Analyzing…') : t('Analyze 30 days')}</button>
          </div>
        </div>
        <div className="tools2">
          <div className="tabs">
            {[['all', 'Every area'], ['body', 'Body'], ['soul', 'Soul'], ['spirit', 'Spirit']].map(([k, n]) => <button key={k} aria-pressed={area === k} onClick={() => setArea(k)}>{t(n)}</button>)}
          </div>
          <label className="row go">{t('Go to date')} <input type="date" value={day} onChange={(e) => setDay(e.target.value)} />{day && <button className="link" onClick={() => setDay('')}>{t('Clear')}</button>}</label>
        </div>
        {groups.length === 0 && <div className="empty">{all.length ? t('Nothing matches your search.') : t('Your journal is empty. Write or speak your first idea above.')}</div>}
        {groups.map((g) => (
          <section key={g.k}>
            <h2 className="day">{dayLabel(g.k)}</h2>
            {g.items.map((e) => (
              <article className={'entry' + (e.kind === 'report' ? ' report' : '')} key={e.id}>
                <div className="meta">
                  <span>{hhmm(e.created_at)}</span>
                  <span className="tag">{e.kind === 'report' ? t('30-day analysis') : e.lang === 'sw' ? 'Kiswahili' : 'English'}</span>
                  {[...areasOf(e)].map((a) => <span key={a} className="tag gold">{t(AREAS[a])}</span>)}
                  {e.pending ? <span className="warn">{t('Waiting to transcribe')}</span> : null}
                  {e.dirty && !e.pending ? <span className="warn">{t('Not synced yet')}</span> : null}
                </div>
                <div className="filed"><span>{t('Filed under')}</span>{['day', 'session', '4hours', 'week', 'month', 'quarter', 'year'].map((u) => <button key={u} className="link" onClick={() => { setJump({ unit: u, at: new Date(e.created_at).getTime(), n: Date.now() }); setView('time'); }}>{u === 'day' ? new Date(e.created_at).toLocaleDateString(loc(), { day: 'numeric', month: 'short' }) : u === 'session' ? bucket(u, e.created_at).label.split(' · ')[1].split(' ')[0] : u === '4hours' ? bucket(u, e.created_at).label.split(' ').pop() : bucket(u, e.created_at).label.replace(t('Week of '), 'Wk ')}</button>)}</div>
                {e.kind === 'report' ? <Report title={'30-day analysis ' + dk(e.created_at)} text={e.body} /> : <Curated e={e} title={'Record ' + dk(e.created_at)} />}
                {e.info?.summary && <p className="summary">{txt(e.info.summary)}</p>}
                {e.info?.facts?.length > 0 && <ul className="facts">{e.info.facts.map((f, k) => <li key={k}>{txt(f.fact)}<span className="cat">{t(CATS[f.category])}</span></li>)}</ul>}
                {(e.loc || e.info?.where || e.info?.whom || e.info?.credentials || e.info?.ideology) && (
                  <dl className="info">
                    {(e.loc || e.info?.where) && <div><dt>{t('Place')}</dt><dd>{e.loc ? (e.loc.name || t("Locating…")) : e.info.where}{e.loc && <><br /><a href={mapUrl(e.loc)} target="_blank" rel="noreferrer">{e.loc.lat}, {e.loc.lon} · {t('Open map')}</a></>}</dd></div>}
                    {e.info?.whom && <div><dt>{t('With whom')}</dt><dd>{[].concat(e.info.whom).join(", ")}</dd></div>}
                    {e.info?.credentials && <div><dt>{t('Credentials')}</dt><dd>{[].concat(e.info.credentials).join(", ")}</dd></div>}
                    {e.info?.ideology && <div><dt>{t('Ideology')}</dt><dd>{[].concat(e.info.ideology).join(", ")}</dd></div>}
                  </dl>
                )}
                <Questions e={e} onDone={kick} />
                {(e.ai || []).map((a, i) => (
                  <details className="ainote" key={i}><summary>{t('AI notes, ')}{new Date(a.at).toLocaleDateString(loc())}</summary><Report title={(a.kind === 'develop' ? 'Developed idea ' : 'Report ') + dk(a.at)} text={a.text} /></details>
                ))}
                <div className="actions">
                  {e.kind !== 'report' && !e.pending && <button className="link" onClick={() => develop(e)} disabled={!online || busy === e.id}>{busy === e.id ? t('Working…') : t('Develop with AI')}</button>}
                  {!e.pending && <button className="link" onClick={() => edit(e)}>{t('Edit')}</button>}
                  <button className="link" onClick={() => confirm(t('Delete this entry?')) && saveEntry({ ...e, deleted: true }).then(kick)}>{t('Delete')}</button>
                </div>
              </article>
            ))}
          </section>
        ))}
        </>}
        <p className="ver">{t('Version 4 · curated records')}</p>
      </main>
    </>
  );
}
