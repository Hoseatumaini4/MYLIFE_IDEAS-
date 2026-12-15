import crypto from 'crypto';
import { admin } from '../../../lib/server';
import { PLANS, BUSINESS, norm } from '../../../lib/plans';
import { bounds, compose } from '../../../lib/time';

const FACETS = ['where', 'doing', 'with', 'credentials', 'ideology'];
const AREAS = [['body', 'Body'], ['soul', 'Soul'], ['spirit', 'Spirit']];
const out = (s) => new Response(s, { headers: { 'content-type': 'text/plain; charset=utf-8' } });

// Demo data, used only until SUPABASE_SERVICE_ROLE_KEY is set. Demo number 255700000000, PIN 1234.
const T = (h) => new Date(Date.now() - h * 36e5).toISOString();
const DEMO = [['body', 'where', 'Office'], ['body', 'doing', 'Meeting'], ['body', 'with', 'Amina'], ['soul', 'doing', 'Calm'], ['spirit', 'doing', 'Prayer'], ['spirit', 'ideology', 'Faith first']]
  .map(([domain, facet, value], i) => ({ domain, facet, value, prec: 'minute', starts_at: T(30 + i), ends_at: null }));

function summary(facts, s, e) {
  const { cells } = compose(facts, s, e);
  const lines = AREAS.map(([d, n]) => {
    const v = FACETS.map((f) => cells[d + '|' + f]?.list[0]?.value).filter(Boolean);
    return v.length ? `${n}: ${v.join(', ')}` : null;
  }).filter(Boolean);
  const t = lines.join('\n') || 'Nothing recorded for that time.';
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

  if (parts.length === 1) return out('CON 1. Right now\n2. Yesterday\n3. Pick a date');
  let s, e;
  if (parts[1] === '1') [s, e] = bounds(new Date(), 'minute');
  else if (parts[1] === '2') [s, e] = bounds(new Date(Date.now() - 864e5), 'day');
  else if (parts[1] === '3') {
    if (parts.length === 2) return out('CON Enter the date as DDMMYYYY:');
    const m = /^(\d{2})(\d{2})(\d{4})$/.exec(parts[2]);
    if (!m) return out('END That date is not valid. Use DDMMYYYY, for example 05032024.');
    [s, e] = bounds(new Date(+m[3], +m[2] - 1, +m[1], 12), 'day');
  } else return out('END Choose 1, 2 or 3.');

  let facts = DEMO;
  if (db) {
    const r = await db.from('facts').select('*').eq('user_id', uid).eq('deleted', false).lt('starts_at', e.toISOString()).or(`ends_at.is.null,ends_at.gt.${s.toISOString()}`);
    facts = r.data || [];
  }
  return out('END ' + summary(facts, s, e));
}
