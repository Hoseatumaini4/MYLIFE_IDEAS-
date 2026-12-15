import Dexie from 'dexie';
import { sb } from './supabase';
import { AREA_OF } from './schema';

export const db = new Dexie('journal');
db.version(1).stores({ entries: 'id,created_at,dirty,pending', audio: 'id', meta: 'k' });

export async function saveEntry(e) {
  const now = new Date().toISOString();
  const row = { id: crypto.randomUUID(), body: '', lang: 'en', kind: 'note', ai: [], deleted: false, pending: 0, created_at: now, ...e, updated_at: now, dirty: 1 };
  await db.entries.put(row);
  return row;
}

// Merge fields into the latest saved copy of an entry (safe against concurrent updates).
export async function patch(id, f) {
  const cur = await db.entries.get(id);
  if (cur) await saveEntry({ ...cur, ...f });
}

async function token() {
  const { data } = await sb.auth.getSession();
  return data.session?.access_token;
}

export async function ai(payload) {
  const r = await fetch('/api/ai', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (await token()) },
    body: JSON.stringify(payload),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || 'AI request failed');
  return j.text;
}

export function getLoc() {
  return new Promise((res) => {
    if (!navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition(
      (p) => res({ lat: +p.coords.latitude.toFixed(6), lon: +p.coords.longitude.toFixed(6), acc: Math.round(p.coords.accuracy) }),
      () => res(null),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  });
}

export async function processPending() {
  for (const e of await db.entries.where('pending').equals(1).toArray()) {
    const a = await db.audio.get(e.id);
    if (!a) continue;
    try {
      const b64 = await new Promise((res) => { const f = new FileReader(); f.onload = () => res(f.result.split(',')[1]); f.readAsDataURL(a.blob); });
      const text = await ai({ action: 'transcribe', lang: e.lang, audio: b64, mime: a.blob.type.split(';')[0] });
      await patch(e.id, { body: text, pending: 0 });
    } catch (x) { console.error(x); }
  }
}

// Turns coordinates into a place name (when online).
export async function processPlaces() {
  for (const e of (await db.entries.toArray()).filter((x) => x.loc && !x.loc.name && !x.deleted).slice(0, 3)) {
    try {
      const r = await fetch('/api/place', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (await token()) },
        body: JSON.stringify({ lat: e.loc.lat, lon: e.loc.lon }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      await patch(e.id, { loc: { ...e.loc, name: j.name || 'Unnamed place' } });
    } catch (x) { console.error(x); break; }
  }
}

const uniq = (a) => [...new Set(a.filter(Boolean))].join(', ');

// AI reads each entry: summary, separate facts with categories, people, credentials, ideology, follow-up questions.
export async function processInfo() {
  const todo = (await db.entries.toArray()).filter((e) => e.kind === 'note' && !e.deleted && e.body && !e.pending && !e.info).slice(0, 5);
  await Promise.all(todo.map(async (e) => {
    try {
      const qa = (e.answers || []).map((a) => `Q: ${a.q}\nA: ${a.a}`).join('\n');
      const t = await ai({
        action: 'extract', lang: e.lang, when: e.created_at, round: e.round || 0, asked: e.asked || [],
        text: e.body + (qa ? '\n\nFollow-up answers:\n' + qa : ''),
      });
      let info;
      try {
        const j = JSON.parse(t.replace(/```json|```/g, '').trim());
        const facts = (j.facts || []).map((f) => {
          const c = AREA_OF[f.category] ? f.category : 'information';
          return { ...f, category: c, area: AREA_OF[c] };
        });
        info = {
          summary: j.summary || '', where: j.where || '', facts,
          questions: (j.questions || []).filter(Boolean).slice(0, 3),
          area: facts[0]?.area || '',
          whom: uniq(facts.map((f) => f.whom)),
          credentials: uniq(facts.map((f) => f.credentials)),
          ideology: uniq(facts.map((f) => f.ideology)),
        };
      } catch { info = { failed: true, facts: [], questions: [] }; }
      await patch(e.id, { info, asked: [...(e.asked || []), ...info.questions] });
    } catch (x) { console.error(x); }
  }));
}

function explain(m) {
  if (/schema cache|does not exist|relation|column/i.test(m)) return 'Database tables are missing or out of date. Run supabase/setup.sql in the Supabase SQL Editor.';
  if (/row-level security|permission denied/i.test(m)) return 'Supabase refused the save. Sign out and sign in again. If it continues, run supabase/setup.sql again in the SQL Editor (it now includes access grants).';
  if (/jwt|api key|apikey|expired/i.test(m)) return 'Your session or Supabase key is not valid. Sign out and sign in again, then check the key in Vercel.';
  if (/failed to fetch|network/i.test(m)) return 'No connection to Supabase. Check the project URL in Vercel and your internet.';
  return m;
}

export async function sync() {
  try {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return { ok: false, error: 'You are signed out on this device. Press Sign out, then sign in again.' };
    const uid = session.user.id;
    for (const e of await db.entries.where('dirty').equals(1).toArray()) {
      if (e.pending) continue;
      let audio_path = e.audio_path;
      const a = await db.audio.get(e.id);
      if (a && !audio_path) {
        const p = `${uid}/${e.id}.webm`;
        const { error } = await sb.storage.from('audio').upload(p, a.blob, { upsert: true, contentType: a.blob.type.split(';')[0] });
        if (!error) audio_path = p;
      }
      const { error } = await sb.from('entries').upsert({
        id: e.id, user_id: uid, body: e.body, lang: e.lang, kind: e.kind, ai: e.ai, info: e.info ?? null,
        loc: e.loc ?? null, answers: e.answers || [], asked: e.asked || [], round: e.round || 0, qdone: !!e.qdone,
        unit: e.unit ?? null, pkey: e.pkey ?? null,
        deleted: e.deleted, audio_path, created_at: e.created_at, updated_at: e.updated_at,
      });
      if (error) throw error;
      await db.entries.update(e.id, { dirty: 0, audio_path });
    }
    const m = await db.meta.get('pull');
    const { data, error } = await sb.from('entries').select('*').gt('updated_at', m?.v || '1970-01-01').order('updated_at');
    if (error) throw error;
    for (const r of data || []) {
      const l = await db.entries.get(r.id);
      if (!l || (!l.dirty && l.updated_at < r.updated_at)) await db.entries.put({ ...r, dirty: 0, pending: 0 });
    }
    if (data?.length) await db.meta.put({ k: 'pull', v: data[data.length - 1].updated_at });
    return { ok: true };
  } catch (x) {
    return { ok: false, error: explain(x?.message || String(x)) };
  }
}
