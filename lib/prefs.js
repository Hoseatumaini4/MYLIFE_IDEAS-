"use client";
import { useEffect, useState } from "react";
import { setUiLang } from "./i18n";

export const FONTS = [["classic", "Classic"], ["modern", "Modern"], ["readable", "Easy to read"], ["elegant", "Elegant"], ["rounded", "Rounded"]];
export const SIZES = [["m", "Normal"], ["l", "Large"], ["xl", "Extra large"]];

// Language, font and text size, remembered on this device.
export function usePrefs() {
  const [p, setP] = useState({ ui: "en", font: "classic", size: "m" });
  setUiLang(p.ui); // set before children render
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem("prefs") || "{}");
      setP((o) => ({ ui: s.ui === "sw" ? "sw" : "en", font: s.font || o.font, size: s.size || o.size }));
    } catch {}
  }, []);
  useEffect(() => {
    const d = document.documentElement;
    d.dataset.font = p.font; d.dataset.size = p.size; d.lang = p.ui;
  }, [p]);
  const set = (k, v) => setP((o) => {
    const n = { ...o, [k]: v };
    try { localStorage.setItem("prefs", JSON.stringify(n)); } catch {}
    return n;
  });
  return [p, set];
}
