"use client";
import { useEffect, useRef, useState } from "react";
import { db, saveEntry } from "../lib/db";
import Questions from "./Questions";
import Report from "./Report";
import { UNITS, CHILD, bucket, shift } from "../lib/time";
import { AREAS, areasOf, curatedOf, txt } from "../lib/schema";

const toInput = (ms) => new Date(ms - new Date(ms).getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
const uname = (u) => UNITS.find((x) => x[0] === u)[1];

export default function TimeView({ everything, ai, jump, lang, setLang, kick }) {
  const [unit, setUnit] = useState("day");
  const [at, setAt] = useState(Date.now());
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (jump) { setUnit(jump.unit); setAt(jump.at); } }, [jump]);
  const b = bucket(unit, at);
  const pdoc = everything.find((e) => e.kind === "period" && e.unit === unit && e.pkey === String(b.s));
  useEffect(() => setDraft(pdoc?.body || ""), [unit, b.s, pdoc?.id, pdoc?.body]);

  const inR = everything.filter((e) => e.kind === "note" && !e.pending && new Date(e.created_at) >= b.s && new Date(e.created_at) < b.e).sort((x, y) => (x.created_at < y.created_at ? -1 : 1));
  const cnt = { body: 0, soul: 0, spirit: 0 }, places = new Set(), people = new Set();
  inR.forEach((e) => {
    areasOf(e).forEach((a) => cnt[a]++);
    if (e.loc?.name) places.add(e.loc.name);
    String(e.info?.whom || "").split(",").map((x) => x.trim()).filter(Boolean).forEach((p) => people.add(p));
  });
  const cu = CHILD[unit], rows = [];
  if (cu) inR.forEach((e) => {
    const cb = bucket(cu, e.created_at);
    let r = rows.find((x) => x.s === cb.s);
    if (!r) { r = { s: cb.s, label: cb.label, n: 0, a: { body: 0, soul: 0, spirit: 0 } }; rows.push(r); }
    r.n++; areasOf(e).forEach((a) => r.a[a]++);
  });
  const inner = everything.filter((e) => e.kind === "period" && e.body && Number(e.pkey) >= b.s && Number(e.pkey) < b.e && e.id !== pdoc?.id
    && (bucket(e.unit, Number(e.pkey)).e <= b.e || (e.unit === "session" && b.e - b.s >= 828e5)));
  const text = [draft && `Details for ${b.label}: ${draft}`, ...inner.map((p) => `Details (${bucket(p.unit, Number(p.pkey)).label}): ${p.body}`),
    ...inR.slice(-80).map((e) => `[${new Date(e.created_at).toLocaleString()}] ${e.loc?.name ? `(${e.loc.name}) ` : ""}${curatedOf(e) || e.info?.summary || e.body}`)].filter(Boolean).join("\n\n").slice(0, 14000);

  async function save(extra = {}) {
    const changed = draft !== (pdoc?.body || "") ? { info: null, qdone: false } : {};
    const row = pdoc ? await saveEntry({ ...pdoc, body: draft, ...changed, ...extra })
      : await saveEntry({ kind: "period", unit, pkey: String(b.s), body: draft, lang, ...changed, ...extra });
    kick();
    return row;
  }
  const [rec, setRec] = useState(false);
  const mr = useRef(null);
  async function speak() {
    if (rec) return mr.current.stop();
    let s;
    try { s = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return alert("Microphone access is blocked. Allow it in your browser settings."); }
    const row = await save({ lang }), chunks = [], m = new MediaRecorder(s);
    mr.current = m;
    m.ondataavailable = (x) => chunks.push(x.data);
    m.onstop = async () => {
      s.getTracks().forEach((x) => x.stop()); setRec(false);
      await db.audio.put({ id: row.id, blob: new Blob(chunks, { type: m.mimeType }) });
      const cur = await db.entries.get(row.id);
      await saveEntry({ ...cur, pending: 1, audio_path: null });
      kick();
    };
    m.start(); setRec(true);
  }
  async function rollup() {
    if (!text) return alert("Nothing recorded in this period yet.");
    setBusy(true);
    try {
      const t = await ai({ action: "rollup", lang: inR.at(-1)?.lang || "en", label: `${uname(unit)}: ${b.label}`, text });
      await save({ ai: [{ kind: "rollup", text: t, at: new Date().toISOString() }] });
    } catch (x) { alert(x.message); }
    setBusy(false);
  }

  return (
    <section>
      <div className="units" role="group" aria-label="Time unit">
        {UNITS.map(([k, n]) => <button key={k} aria-pressed={unit === k} onClick={() => setUnit(k)}>{n}</button>)}
      </div>
      <div className="phead">
        <button onClick={() => setAt(shift(unit, at, -1))} aria-label="Previous">‹</button>
        <div><h2>{b.label}</h2><span className="meta">{uname(unit)}</span></div>
        <button onClick={() => setAt(shift(unit, at, 1))} aria-label="Next">›</button>
      </div>
      <div className="row" style={{ justifyContent: "center", marginBottom: 14 }}>
        <label className="go row">Go to <input type="datetime-local" value={toInput(at)} onChange={(e) => e.target.value && setAt(new Date(e.target.value).getTime())} /></label>
        <button className="link" onClick={() => setAt(Date.now())}>Now</button>
      </div>
      <div className="stats">
        <div className="stat"><b>{inR.length}</b><span>Entries</span></div>
        <div className="stat"><b>{places.size}</b><span>Places</span></div>
        <div className="stat"><b>{people.size}</b><span>People</span></div>
      </div>
      <div className="row" style={{ justifyContent: "center", marginBottom: 14 }}>
        {Object.entries(AREAS).map(([k, n]) => <span key={k} className="tag gold">{n} {cnt[k]}</span>)}
      </div>
      <div className="card">
        <b>Details for this {uname(unit).toLowerCase()}</b>
        <textarea style={{ minHeight: 80, marginTop: 8 }} placeholder={`Write or speak about this ${uname(unit).toLowerCase()}…`} value={draft} onChange={(e) => setDraft(e.target.value)} />
        <div className="row" style={{ marginTop: 8 }}>
          <button className="primary" onClick={() => save()} disabled={!draft.trim() && !pdoc}>Save details</button>
          <button className={rec ? "rec" : ""} onClick={speak} disabled={!!pdoc?.pending}>{rec ? "Stop recording" : pdoc?.pending ? "Waiting to transcribe" : "Speak"}</button>
          <select aria-label="Language" value={lang} onChange={(x) => setLang(x.target.value)}><option value="en">English</option><option value="sw">Kiswahili</option></select>
          <button onClick={rollup} disabled={busy}>{busy ? "Summarizing…" : "Summarize with AI"}</button>
        </div>
        {pdoc?.info?.facts?.length > 0 && <ul className="facts">{pdoc.info.facts.map((f, k) => <li key={k}>{txt(f.fact)}</li>)}</ul>}
        {curatedOf(pdoc) && <div className="curated"><span className="meta">Curated record</span><Report title={`${uname(unit)} record: ${b.label}`} text={curatedOf(pdoc)} /></div>}
        {pdoc?.answers?.some((a) => a.a) && <details className="ainote"><summary>Your answers</summary><ul className="facts">{pdoc.answers.filter((a) => a.a).map((a, i) => <li key={i}><span><b>{String(a.q)}</b><br />{String(a.a)}</span></li>)}</ul></details>}
        {pdoc && <Questions key={pdoc.id} e={pdoc} onDone={kick} />}
        {pdoc?.ai?.[0] && <details className="ainote" open><summary>Cumulative summary, {new Date(pdoc.ai[0].at).toLocaleDateString()}</summary><Report title={`${uname(unit)} report: ${b.label}`} text={pdoc.ai[0].text} /></details>}
      </div>
      {rows.length > 0 && <>
        <h2 className="day">By {uname(cu).toLowerCase()}</h2>
        {rows.map((r) => (
          <button key={r.s} className="trow" onClick={() => { setUnit(cu); setAt(r.s); }}>
            <span>{r.label}</span>
            <span className="meta">{r.n} {r.n === 1 ? "entry" : "entries"} · B{r.a.body} S{r.a.soul} Sp{r.a.spirit}</span>
          </button>
        ))}
      </>}
      {["minute", "hour", "session", "4hours", "day", "3days"].includes(unit) && inR.length > 0 && <>
        <h2 className="day">Entries</h2>
        {inR.map((e) => (
          <article className="entry" key={e.id}>
            <div className="meta"><span>{new Date(e.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>{e.loc?.name && <span>{e.loc.name}</span>}{[...areasOf(e)].map((a) => <span key={a} className="tag gold">{AREAS[a]}</span>)}</div>
            <div className="body">{curatedOf(e) || String(e.info?.summary || "") || e.body}</div>
          </article>
        ))}
      </>}
      {inR.length === 0 && <div className="empty">Nothing recorded in this period.</div>}
    </section>
  );
}
