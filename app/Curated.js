"use client";
import Report from "./Report";
import { curatedOf } from "../lib/schema";

// Shows the AI-curated record (original entry + all answers merged), the answers given, and the original words.
export default function Curated({ e, title }) {
  const answers = (e.answers || []).filter((a) => a.a);
  const curated = curatedOf(e);
  return (
    <>
      {curated ? <div className="curated"><span className="meta">Curated record</span><Report title={title} text={curated} /></div>
        : <div className="body">{e.body || "…"}</div>}
      {answers.length > 0 && !curated && !e.info?.failed && <p className="meta">Curating your answers…</p>}
      {answers.length > 0 && (
        <details className="ainote"><summary>Your answers ({answers.length})</summary>
          <ul className="facts">{answers.map((a, i) => <li key={i}><span><b>{String(a.q)}</b><br />{String(a.a)}</span></li>)}</ul>
        </details>
      )}
      {curated && e.body && <details className="ainote"><summary>Original words</summary><div className="body">{e.body}</div></details>}
    </>
  );
}
