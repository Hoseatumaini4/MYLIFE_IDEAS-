import crypto from 'crypto';
import { admin, userFrom } from '../../../lib/server';
import { norm } from '../../../lib/plans';

// Links the signed-in user's phone number and a 4-6 digit USSD PIN.
export async function POST(req) {
  const user = await userFrom(req);
  if (!user) return Response.json({ error: 'Please sign in again.' }, { status: 401 });
  const { phone, pin } = await req.json();
  const p = norm(phone);
  if (!/^255\d{9}$/.test(p) || !/^\d{4,6}$/.test(pin || '')) return Response.json({ error: 'Use a Tanzanian number and a 4 to 6 digit PIN.' }, { status: 400 });
  const db = admin();
  if (!db) return Response.json({ error: 'Phone access is not switched on yet.' }, { status: 503 });
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = salt + ':' + crypto.scryptSync(pin, salt, 32).toString('hex');
  const a = await db.from('profiles').upsert({ user_id: user.id, phone: p });
  if (a.error) return Response.json({ error: a.error.message.includes('duplicate') ? 'That number is linked to another account.' : a.error.message }, { status: 400 });
  await db.from('ussd_pins').upsert({ user_id: user.id, pin_hash: hash, fails: 0, locked_until: null });
  return Response.json({ ok: true });
}
