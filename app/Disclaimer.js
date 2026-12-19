"use client";
import { useEffect, useState } from "react";
import { t } from "../lib/i18n";

const PARAS = [
  ["Your journal", "Your entries belong to you and are private to your account. You are responsible for what you write and for keeping your sign-in details safe."],
  ["AI assistance", "Follow-up questions, curated records, summaries and analyses are written by AI. They can contain mistakes or miss details, so please read them and use Edit to correct anything. Curated text replaces your original wording."],
  ["Not professional advice", "MyLifeSeen is not medical, psychological, legal or financial advice. If you are in crisis or in danger, contact your local emergency services or a trusted person right away."],
  ["Storage and privacy", "Entries are saved on your device and synced to secure online storage so they work offline and on all your devices. When you use AI features, the text of your entry is sent to an AI service to be processed. Do not write secrets you would not want processed, such as passwords or ID numbers."],
  ["Availability", "The app is provided as it is, without guarantees. Use Export from time to time to keep your own backup."],
];

// "Disclaimer" link that opens a readable dialog.
export default function Disclaimer({ label }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const k = (e) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open]);
  return (
    <>
      <button type="button" className="textlink" onClick={() => setOpen(true)}>{label || t("Disclaimer")}</button>
      {open && (
        <div className="overlay" onClick={() => setOpen(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label={t("Disclaimer")} onClick={(e) => e.stopPropagation()}>
            <h2>{t("Disclaimer")}</h2>
            {PARAS.map(([h, p]) => <div key={h}><h3>{t(h)}</h3><p>{t(p)}</p></div>)}
            <button type="button" className="primary wide" onClick={() => setOpen(false)}>{t("I understand")}</button>
          </div>
        </div>
      )}
    </>
  );
}
