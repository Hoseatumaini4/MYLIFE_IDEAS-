export const UNITS = ['minute', 'hour', 'day', 'week', 'month', 'quarter', 'year'];
const MIN = 6e4;

// [start, end) of the unit that contains time t
export function bounds(t, u) {
  const d = new Date(t); d.setSeconds(0, 0);
  if (u === 'minute') return [d, new Date(+d + MIN)];
  d.setMinutes(0);
  if (u === 'hour') return [d, new Date(+d + 36e5)];
  const y = d.getFullYear(), m = d.getMonth(), n = d.getDate();
  if (u === 'day') return [new Date(y, m, n), new Date(y, m, n + 1)];
  if (u === 'week') { const s = n - ((d.getDay() + 6) % 7); return [new Date(y, m, s), new Date(y, m, s + 7)]; }
  if (u === 'month') return [new Date(y, m, 1), new Date(y, m + 1, 1)];
  if (u === 'quarter') { const q = m - (m % 3); return [new Date(y, q, 1), new Date(y, q + 3, 1)]; }
  return [new Date(y, 0, 1), new Date(y + 1, 0, 1)];
}

function union(iv) {
  iv.sort((a, b) => a[0] - b[0]);
  const o = [];
  for (const v of iv) { const l = o[o.length - 1]; if (l && v[0] <= l[1]) l[1] = Math.max(l[1], v[1]); else o.push([...v]); }
  return o;
}
const mins = (u) => u.reduce((n, v) => n + (v[1] - v[0]), 0) / MIN;

// Compose the facts that overlap [s, e) into one cell per domain|facet.
// exact = minute-precision facts; approx = coarser notes, only where no exact fact exists;
// none = minutes with nothing recorded. Gaps are never filled by guessing.
export function compose(facts, s, e) {
  const S = +s, E = +e, now = Date.now(), total = (E - S) / MIN, cells = {};
  for (const f of facts) {
    if (f.deleted) continue;
    const a = Math.max(+new Date(f.starts_at), S), b = Math.min(f.ends_at ? +new Date(f.ends_at) : now, E);
    if (b <= a) continue;
    const c = cells[f.domain + '|' + f.facet] ||= { ex: [], vals: {} };
    const v = c.vals[f.value] ||= { ex: [], ap: [] };
    const exact = f.prec === 'minute';
    if (exact) c.ex.push([a, b]);
    (exact ? v.ex : v.ap).push([a, b]);
  }
  for (const c of Object.values(cells)) {
    const cx = union(c.ex), cxm = mins(cx), all = [];
    c.list = Object.entries(c.vals).map(([value, v]) => {
      all.push(...v.ap);
      return { value, exact: mins(union(v.ex)), approx: mins(union([...cx, ...v.ap])) - cxm };
    }).sort((p, q) => q.exact + q.approx - p.exact - p.approx);
    c.exact = cxm;
    c.approx = mins(union([...cx, ...all])) - cxm;
    c.none = Math.max(0, total - c.exact - c.approx);
  }
  return { total, cells };
}
