import { admin, userFrom } from '../../../lib/server';
import { PLANS, norm } from '../../../lib/plans';

// Starts a Snippe mobile-money payment (the customer gets a USSD prompt on their phone).
export async function POST(req) {
  const user = await userFrom(req);
  if (!user) return Response.json({ error: 'Please sign in again.' }, { status: 401 });
  const { plan, phone } = await req.json();
  const p = PLANS[plan], msisdn = norm(phone);
  if (!p || !p.price) return Response.json({ error: 'Unknown plan.' }, { status: 400 });
  if (!/^255\d{9}$/.test(msisdn)) return Response.json({ error: 'Enter a Tanzanian mobile number.' }, { status: 400 });
  const db = admin(), key = process.env.SNIPPE_API_KEY;
  if (!key || !db) return Response.json({ error: 'Payments are not switched on yet.' }, { status: 503 });
  const name = (user.email || 'customer').split('@')[0];
  const r = await fetch('https://api.snippe.sh/api/v1/payments', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json', 'Idempotency-Key': `${user.id}-${plan}-${Math.floor(Date.now() / 6e4)}` },
    body: JSON.stringify({
      payment_type: 'mobile', details: { amount: p.price, currency: 'TZS' }, phone_number: msisdn,
      customer: { firstname: name, lastname: 'User', email: user.email },
      webhook_url: (process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin) + '/api/snippe', metadata: { user_id: user.id, plan },
    }),
  });
  const j = await r.json().catch(() => ({})), d = j.data || j;
  if (!r.ok || !d.reference) return Response.json({ error: j.message || 'The payment could not be started.' }, { status: 502 });
  await db.from('payments').insert({ reference: d.reference, user_id: user.id, plan, amount: p.price, status: 'pending' });
  return Response.json({ reference: d.reference });
}
