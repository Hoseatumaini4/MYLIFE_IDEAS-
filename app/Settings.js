"use client";
import { useState } from "react";
import { FONTS, SIZES } from "../lib/prefs";
import { t } from "../lib/i18n";
import { InstallButton } from "./Install";

// Language, font and text size for the whole app.
export default function Settings({ prefs, set }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="settings">
      <button className="link" aria-expanded={open} aria-label={t("Settings")} onClick={() => setOpen(!open)}>Aa</button>
      {open && (
        <div className="spanel" role="dialog" aria-label={t("Settings")}>
          <label>{t("Language")}
            <select value={prefs.ui} onChange={(e) => set("ui", e.target.value)}><option value="en">English</option><option value="sw">Kiswahili</option></select>
          </label>
          <label>{t("Font")}
            <select value={prefs.font} onChange={(e) => set("font", e.target.value)}>{FONTS.map(([k, n]) => <option key={k} value={k}>{t(n)}</option>)}</select>
          </label>
          <label>{t("Text size")}
            <select value={prefs.size} onChange={(e) => set("size", e.target.value)}>{SIZES.map(([k, n]) => <option key={k} value={k}>{t(n)}</option>)}</select>
          </label>
          <InstallButton />
          <button className="link" onClick={() => setOpen(false)}>{t("Close")}</button>
        </div>
      )}
    </span>
  );
}
