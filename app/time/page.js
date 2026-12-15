'use client';
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, saveFact, sync } from '../../lib/db';
import { UNITS, bounds, compose } from '../../lib/time';

const AREAS = [['body', 'Body'], ['soul', 'Soul'], ['spirit', 'Spirit']];
const FACETS = [['where', 'Where'], ['doing', 'Doing what'], ['with', 'With whom'], ['credentials', 'Credentials'], ['ideology', 'Ideology']];
const loc = (d) => new Date(+d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
const fmt = (n) => (n >= 1440 ? Math.round(n / 144) / 10 + ' days' : n >= 60 ? Math.round(n / 6) / 10 + ' h' : Math.round(n) + ' min');
const when = (x) => new Date(x).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

export default function Time() {
  const [t, setT] = useState(loc(new Date()));
  const [u, setU] = useState('hour');
  const [f, setF] = useState({ domain: 'body', facet: 'where', value: '', from: loc(new Date()), to: '', prec: 'minute', open: false });
  const facts = useLiveQuery(() => db.facts.toArray(), []) || [];
  const entries = useLiveQuery(() => db.entries.toArray(), []) || [];
  const uid = typeof window !== 'undefined' ? localStorage.getItem('uid') : null;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const [s, e] = bounds(new Date(t), u);
  const { total, cells } = compose(facts, s, e);
  const notes = entries.filter((x) => !x.deleted && x.kind !== 'report' && new Date(x.created_at) >= s && new Date(x.created_at) < e);
  const here = facts.filter((x) => !x.deleted && new Date(x.starts_at) < e && (!x.ends_at || new Date(x.ends_at) > s));

  async function save() {
    if (!f.value.trim()) return;
    const from = new Date(f.from);
    const end = f.open ? null : f.to ? new Date(f.to) : f.prec === 'minute' ? new Date(+from + 6e4) : bounds(from, f.prec)[1];
    await saveFact({ domain: f.domain, facet: f.facet, value: f.value.trim(), starts_at: from.toISOString(), ends_at: end && end.toISOString(), prec: f.prec });
    setF({ ...f, value: '' });
    if (uid) sync(uid);
  }
  const change = async (x, patch) => { await saveFact({ ...x, ...patch }); if (uid) sync(uid); };

  return (
    <main className="wrap">
      <header className="row" style={{ justifyContent: 'space-between' }}>
        <h1 className="brand">Time<small>Recall any moment, from a minute to a year</small></h1>
        <a className="link" href="/">Journal</a>
      </header>
      {!uid && <div className="banner">Sign in on the Journal page first, so your facts can sync.</div>}

      <div className="card">
        <div className="row">
          <input type="datetime-local" aria-label="Time" value={t} onChange={(x) => setT(x.target.value)} />
          <div className="seg" role="group" aria-label="Zoom">
            {UNITS.map((x) => <button key={x} aria-pressed={u === x} onClick={() => setU(x)}>{x}</button>)}
          </div>
        </div>
        <p>{s.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })} to {e.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })} ({fmt(total)})</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(250px,1fr))', gap: 12 }}>
        {AREAS.map(([d, name]) => (
          <section className="card" key={d}>
            <h2 className="day">{name}</h2>
            {FACETS.map(([k, label]) => {
              const c = cells[d + '|' + k];
              return (
                <div key={k} style={{ marginBottom: 12 }}>
                  <b>{label}</b>
                  {c ? <>
                    {c.list.slice(0, 4).map((v) => <div key={v.value}>{v.value}, {fmt(v.exact)}{v.approx ? ' + ~' + fmt(v.approx) : ''}</div>)}
                    <small>{fmt(c.exact)} exact, {fmt(c.approx)} approximate, {fmt(c.none)} not recorded</small>
                  </> : <div className="empty" style={{ padding: 0, textAlign: 'left' }}>Not recorded</div>}
                </div>
              );
            })}
          </section>
        ))}
      </div>

      {notes.length > 0 && <div className="card"><b>Entries in this period</b>{notes.map((n) => <p key={n.id}>{when(n.created_at)}: {n.body || '…'}</p>)}</div>}

      <div className="card">
        <b>Add a fact</b>
        <div className="row" style={{ marginTop: 8 }}>
          <select aria-label="Area" value={f.domain} onChange={set('domain')}>{AREAS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
          <select aria-label="Question" value={f.facet} onChange={set('facet')}>{FACETS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
          <input aria-label="Value" placeholder="e.g. Office, Meeting, Amina" value={f.value} onChange={set('value')} />
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          <label>From <input type="datetime-local" value={f.from} onChange={set('from')} /></label>
          <label>To <input type="datetime-local" value={f.to} onChange={set('to')} disabled={f.open} /></label>
          <button onClick={() => setF({ ...f, from: loc(new Date()) })}>Now</button>
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          <label>Precision <select value={f.prec} onChange={set('prec')}>{UNITS.map((x) => <option key={x}>{x}</option>)}</select></label>
          <label><input type="checkbox" checked={f.open} onChange={set('open')} /> Until I change it</label>
          <button className="primary" onClick={save}>Save fact</button>
        </div>
        <small>Precision other than minute marks the fact approximate. Exact minutes always outrank approximate notes.</small>
      </div>

      {here.length > 0 && <div className="card"><b>Facts in this period</b>
        {here.sort((a, b) => a.starts_at.localeCompare(b.starts_at)).map((x) => (
          <div className="row" key={x.id} style={{ justifyContent: 'space-between' }}>
            <span>{x.domain} / {x.facet}: {x.value} ({when(x.starts_at)} to {x.ends_at ? when(x.ends_at) : 'running'}{x.prec !== 'minute' ? ', ~' + x.prec : ''})</span>
            <span>
              {!x.ends_at && <button className="link" onClick={() => change(x, { ends_at: new Date().toISOString() })}>Stop</button>}
              <button className="link" onClick={() => confirm('Delete this fact?') && change(x, { deleted: true })}>Delete</button>
            </span>
          </div>
        ))}</div>}
    </main>
  );
}
