import Dexie from 'dexie';
import { sb } from './supabase';

export const db = new Dexie('journal');
db.version(1).stores({ entries: 'id,created_at,dirty,pending', audio: 'id', meta: 'k' });
db.version(2).stores({ facts: 'id,starts_at,dirty' });

export async function saveEntry(e) {
  const now = new Date().toISOString();
  const row = { id: crypto.randomUUID(), body: '', lang: 'en', kind: 'note', ai: [], deleted: false, pending: 0, created_at: now, ...e, updated_at: now, dirty: 1 };
  await db.entries.put(row);
  return row;
}

export async function ai(payload) {
  const { data } = await sb.auth.getSession();
  const r = await fetch('/api/ai', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + data.session?.access_token },
    body: JSON.stringify(payload),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || 'AI request failed');
  return j.text;
}

export async function processPending() {
  for (const e of await db.entries.where('pending').equals(1).toArray()) {
    const a = await db.audio.get(e.id);
    if (!a) continue;
    try {
      const b64 = await new Promise((res) => { const f = new FileReader(); f.onload = () => res(f.result.split(',')[1]); f.readAsDataURL(a.blob); });
      const text = await ai({ action: 'transcribe', lang: e.lang, audio: b64, mime: a.blob.type.split(';')[0] });
      await saveEntry({ ...e, body: text, pending: 0 });
    } catch (x) { console.error(x); }
  }
}

function explain(m) {
  if (/schema cache|does not exist|relation/i.test(m)) return 'Database tables are missing. Run supabase/setup.sql in the Supabase SQL Editor.';
  if (/row-level security|permission denied/i.test(m)) return 'A permission rule blocked the save. Run supabase/setup.sql again.';
  if (/jwt|api key|apikey|expired/i.test(m)) return 'Your session or Supabase key is not valid. Sign out and sign in again, then check the key in Vercel.';
  if (/failed to fetch|network/i.test(m)) return 'No connection to Supabase. Check the project URL in Vercel and your internet.';
  return m;
}

export async function sync(uid) {
  try {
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
        id: e.id, user_id: uid, body: e.body, lang: e.lang, kind: e.kind, ai: e.ai,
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
    await syncFacts(uid);
    return { ok: true };
  } catch (x) {
    return { ok: false, error: explain(x?.message || String(x)) };
  }
}

export async function saveFact(f) {
  const now = new Date().toISOString();
  const row = { id: crypto.randomUUID(), prec: 'minute', ends_at: null, deleted: false, created_at: now, ...f, updated_at: now, dirty: 1 };
  await db.facts.put(row);
  return row;
}

async function syncFacts(uid) {
  for (const f of await db.facts.where('dirty').equals(1).toArray()) {
    const { dirty, ...r } = f;
    const { error } = await sb.from('facts').upsert({ ...r, user_id: uid });
    if (error) throw error;
    await db.facts.update(f.id, { dirty: 0 });
  }
  const m = await db.meta.get('pullf');
  const { data, error } = await sb.from('facts').select('*').gt('updated_at', m?.v || '1970-01-01').order('updated_at');
  if (error) throw error;
  for (const r of data || []) {
    const l = await db.facts.get(r.id);
    if (!l || (!l.dirty && l.updated_at < r.updated_at)) await db.facts.put({ ...r, dirty: 0 });
  }
  if (data?.length) await db.meta.put({ k: 'pullf', v: data[data.length - 1].updated_at });
}
