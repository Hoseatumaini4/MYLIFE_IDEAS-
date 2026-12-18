"use client";
import { useState } from "react";
import { saveEntry } from "../lib/db";
import { txt } from "../lib/schema";
import { t } from "../lib/i18n";

// One question at a time; the AI keeps asking until the record is complete.
export default function Questions({ e, onDone }) {
  const [a, setA] = useState("");
  const q = txt(e.info?.questions?.[0]);
  if (e.info?.stale) return <div className="qbox">{t("Updating the curated record with your answer…")}</div>;
  if (!q || e.qdone) return null;
  async function next(answer) {
    const answers = answer ? [...(e.answers || []), { q, a: answer, at: new Date().toISOString() }] : e.answers || [];
    await saveEntry({ ...e, answers, round: (e.round || 0) + 1, info: e.info ? { ...e.info, stale: true } : null, qdone: false });
    setA(""); onDone();
  }
  return (
    <div className="qbox">
      <label>{q}<input type="text" value={a} onChange={(x) => setA(x.target.value)} /></label>
      <div className="row">
        <button className="primary" onClick={() => a.trim() && next(a.trim())}>{t("Answer")}</button>
        <button className="link" onClick={() => next("")}>{t("Skip this question")}</button>
        <button className="link" onClick={() => saveEntry({ ...e, qdone: true }).then(onDone)}>{t("Save now, stop asking")}</button>
      </div>
    </div>
  );
}
