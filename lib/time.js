import { t as tr, loc } from "./i18n";
export const UNITS = [["minute", "Minute"], ["hour", "Hour"], ["session", "Session"], ["4hours", "4 Hours"], ["day", "Day"], ["3days", "3 Days"], ["week", "Week"], ["10days", "10 Days"], ["month", "Month"], ["quarter", "Quarter"], ["year", "Year"], ["4years", "4 Years"], ["decade", "Decade"], ["century", "Century"]];
export const CHILD = { hour: "minute", session: "hour", "4hours": "hour", day: "4hours", "3days": "day", week: "day", "10days": "3days", month: "10days", quarter: "month", year: "quarter", "4years": "year", decade: "year", century: "decade" };
const P = (n) => String(n).padStart(2, "0");
const fd = (d) => d.toLocaleDateString(loc(), { day: "numeric", month: "short", year: "numeric" });
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const mon = (i) => tr(MON[i]);

export function bucket(unit, t) {
  const d = new Date(t), y = d.getFullYear(), m = d.getMonth(), n = d.getDate(), h = d.getHours(), mi = d.getMinutes();
  const last = new Date(y, m + 1, 0).getDate();
  let s, e, label;
  if (unit === "minute") { s = new Date(y, m, n, h, mi); e = new Date(y, m, n, h, mi + 1); label = fd(s) + " " + P(h) + ":" + P(mi); }
  else if (unit === "hour") { s = new Date(y, m, n, h); e = new Date(y, m, n, h + 1); label = fd(s) + " " + P(h) + ":00–" + P(h + 1) + ":00"; }
  else if (unit === "session") {
    // Morning 05:00-11:59, Afternoon 12:00-16:59, Evening 17:00-19:59, Night 20:00-04:59 (belongs to the day it starts)
    const [name, a, z] = h >= 5 && h < 12 ? [tr("Morning"), 5, 12] : h >= 12 && h < 17 ? [tr("Afternoon"), 12, 17] : h >= 17 && h < 20 ? [tr("Evening"), 17, 20] : [tr("Night"), 20, 29];
    const day = h < 5 ? n - 1 : n;
    s = new Date(y, m, day, a); e = new Date(y, m, day, z); label = fd(s) + " · " + name + " " + P(a) + ":00–" + P(z % 24) + ":00";
  }
  else if (unit === "4hours") { const b = Math.floor(h / 4) * 4; s = new Date(y, m, n, b); e = new Date(y, m, n, b + 4); label = fd(s) + " " + P(b) + ":00–" + P(b + 4) + ":00"; }
  else if (unit === "day") { s = new Date(y, m, n); e = new Date(y, m, n + 1); label = d.toLocaleDateString(loc(), { weekday: "long", day: "numeric", month: "long", year: "numeric" }); }
  else if (unit === "3days") { const lead = n % 10 === 0 || n === 31, a = lead ? n : n - (((n % 10) - 1) % 3), z = lead ? n : Math.min(a + 2, last); s = new Date(y, m, a); e = new Date(y, m, z + 1); label = lead ? n + " " + mon(m) + " " + y + (n === 31 ? tr(" · top lead") : tr(" · lead")) : a + "–" + z + " " + mon(m) + " " + y; }
  else if (unit === "week") { const w = (d.getDay() + 6) % 7; s = new Date(y, m, n - w); e = new Date(y, m, n - w + 7); label = tr("Week of ") + fd(s); }
  else if (unit === "10days") { const i = Math.min(Math.floor((n - 1) / 10), 2), a = i * 10 + 1, z = i === 2 ? last : a + 9; s = new Date(y, m, a); e = new Date(y, m, z + 1); label = a + "–" + z + " " + mon(m) + " " + y; }
  else if (unit === "month") { s = new Date(y, m, 1); e = new Date(y, m + 1, 1); label = s.toLocaleDateString(loc(), { month: "long", year: "numeric" }); }
  else if (unit === "quarter") { const q = Math.floor(m / 3); s = new Date(y, q * 3, 1); e = new Date(y, q * 3 + 3, 1); label = "Q" + (q + 1) + " " + y; }
  else if (unit === "year") { s = new Date(y, 0, 1); e = new Date(y + 1, 0, 1); label = String(y); }
  else { const span = unit === "4years" ? 4 : unit === "decade" ? 10 : 100, a = y - (y % span); s = new Date(a, 0, 1); e = new Date(a + span, 0, 1); label = a + "–" + (a + span - 1); }
  return { s: s.getTime(), e: e.getTime(), label };
}
export function shift(unit, t, dir) { const b = bucket(unit, t); return dir > 0 ? b.e : b.s - 1; }
