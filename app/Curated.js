"use client";
import Report from "./Report";
import { curatedOf } from "../lib/schema";

// One record per entry: the AI-curated text (original words and answers merged). No separate raw text or answer list.
export default function Curated({ e, title }) {
  const curated = curatedOf(e) || e.body;
  if (!curated) return <div className="body">…</div>;
  return <div className="curated"><Report title={title} text={curated} /></div>;
}
