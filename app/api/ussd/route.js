import crypto from 'crypto';
import { admin } from '../../../lib/server';
import { PLANS, BUSINESS, norm } from '../../../lib/plans';
import { AREAS } from '../../../lib/schema';

const out = (s) => new Response(s, { headers: { 'content-type': 'text/plain; charset=utf-8' } });

// Tanzania is UTC+3 all year; the server itself runs on UTC.
const EAT = 3 * 36e5, DAY = 864e5;
const dayStart = (t) => Math.floor((t + EAT) / DAY) * DAY - EAT;

// Demo data, used only until SUPABASE_SERVICE_ROLE_KEY is set. Demo number 255700000000, PIN 1234.
const DEMO = [{ body: 'Meeting with Amina at the office', info: { facts: [{ area: 'soul', fact: 'Meeting with Amina at the office' }] } }];

function summary(entries) {
  const lines = Object.entries(AREAS).map(([k, n]) => {
    const v = entries.flatMap((e) => (e.info?.facts || []).filter((f) => f.area === k).map((f) => f.fact));
    return v.length ? `${n}: ${v.join('; ')}` : null;
  }).filter(Boolean);
  // Entries the AI has not read yet still show as plain text.
  const t = lines.join('\n') || entries.map((e) => e.info?.summary || e.body).filter(Boolean).join('; ') || 'Nothing recorded for that time.';
  return t.length > 150 ? t.slice(0, 147) + '...' : t;
}

export async function POST(req) {
  const f = await req.formData();
  const phone = norm(f.get('phoneNumber')), parts = String(f.get('text') || '').split('*').filter((x, i) => i || x !== '');
  const db = admin();
  let uid = null, demo = !db;
  if (db) {
    const { data: pr } = await db.from('profiles').select('user_id,plan,plan_expires').eq('phone', phone).maybeSingle();
    if (!pr) return out(`END This number is not linked yet. Open the ${BUSINESS.name} app, then Plans, and link your phone.`);
    if (!(PLANS[pr.plan]?.ussd && pr.plan_expires && new Date(pr.plan_expires) > new Date()))
      return out(`END Phone access needs an active plan. Open the ${BUSINESS.name} app and choose Plans.`);
    uid = pr.user_id;
  } else if (phone !== '255700000000') return out('END Demo mode. Use 255700000000, PIN 1234.');

  if (!parts.length) return out(`CON ${BUSINESS.name}${demo ? ' (demo)' : ''}\nEnter your PIN:`);

  if (db) {
    const { data: p } = await db.from('ussd_pins').select('*').eq('user_id', uid).maybeSingle();
    if (!p) return out('END Set your PIN in the app first.');
    if (p.locked_until && new Date(p.locked_until) > new Date()) return out('END Too many wrong PINs. Try again in 15 minutes.');
    const [salt, h] = p.pin_hash.split(':'), g = crypto.scryptSync(parts[0], salt, 32);
    if (!crypto.timingSafeEqual(g, Buffer.from(h, 'hex'))) {
      const fails = p.fails + 1;
      await db.from('ussd_pins').update({ fails: fails >= 5 ? 0 : fails, locked_until: fails >= 5 ? new Date(Date.now() + 9e5).toISOString() : null }).eq('user_id', uid);
      return out('END Wrong PIN.');
    }
    if (p.fails) await db.from('ussd_pins').update({ fails: 0 }).eq('user_id', uid);
  } else if (parts[0] !== '1234') return out('END Wrong PIN.');

  if (parts.length === 1) return out('CON 1. Last hour\n2. Yesterday\n3. Pick a date');
  let s, e;
  const now = Date.now();
  if (parts[1] === '1') [s, e] = [now - 36e5, now + 6e4]; // the last hour
  else if (parts[1] === '2') { e = dayStart(now); s = e - DAY; }
  else if (parts[1] === '3') {
    if (parts.length === 2) return out('CON Enter the date as DDMMYYYY:');
    const m = /^(\d{2})(\d{2})(\d{4})$/.exec(parts[2]);
    const t = m ? Date.UTC(+m[3], +m[2] - 1, +m[1]) : NaN;
    if (!m || new Date(t).getUTCDate() !== +m[1] || new Date(t).getUTCMonth() !== +m[2] - 1) return out('END That date is not valid. Use DDMMYYYY, for example 05032024.');
    s = t - EAT; e = s + DAY;
  } else return out('END Choose 1, 2 or 3.');

  let entries = DEMO;
  if (db) {
    const r = await db.from('entries').select('body,info').eq('user_id', uid).eq('kind', 'note').eq('deleted', false)
      .gte('created_at', new Date(s).toISOString()).lt('created_at', new Date(e).toISOString()).order('created_at', { ascending: false }).limit(20);
    if (r.error) return out('END Could not read your records. Try again later.');
    entries = r.data;
  }
  return out('END ' + summary(entries));
}
