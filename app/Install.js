"use client";
import { useEffect, useState } from "react";
import { t } from "../lib/i18n";

// Captures the browser's install prompt so the app can be installed from a button.
let deferred = null;
const subs = new Set();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; subs.forEach((f) => f()); });
  window.addEventListener("appinstalled", () => { deferred = null; subs.forEach((f) => f()); });
}

export function InstallButton({ className = "" }) {
  const [, tick] = useState(0);
  const [standalone, setStandalone] = useState(true);
  const [hint, setHint] = useState(false);
  useEffect(() => {
    const f = () => tick((n) => n + 1);
    subs.add(f);
    setStandalone(window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true);
    return () => subs.delete(f);
  }, []);
  if (standalone) return null;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  async function go() {
    if (deferred) { deferred.prompt(); try { await deferred.userChoice; } catch {} deferred = null; tick((n) => n + 1); }
    else setHint(!hint);
  }
  return (
    <span className={"install " + className}>
      <button type="button" className="link" onClick={go}>⬇ {t("Install app")}</button>
      {hint && <small className="ihint">{ios ? t("Tap the Share button, then “Add to Home Screen”.") : t("Open your browser menu and choose “Install app” or “Add to Home screen”.")}</small>}
    </span>
  );
}
