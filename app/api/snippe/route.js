import crypto from 'crypto';
import { admin } from '../../../lib/server';
import { PLANS } from '../../../lib/plans';

// Snippe webhook. Verifies the HMAC-SHA256 signature, then activates the plan once per payment.
export async function POST(req) {
  const raw = await req.text(), db = admin(), key = process.env.SNIPPE_WEBHOOK_KEY;
  if (!key || !db) return Response.json({ error: 'not configured' }, { status: 503 });
  const sig = req.headers.get('x-webhook-signature') || '', ts = req.headers.get('x-webhook-timestamp') || '';
  const good = crypto.createHmac('sha256', key).update(ts + '.' + raw).digest('hex');
  const a = Buffer.from(good), b = Buffer.from(sig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b) || Math.abs(Date.now() / 1000 - Number(ts)) > 300)
    return Response.json({ error: 'bad signature' }, { status: 401 });
  const e = JSON.parse(raw);
  if (e.event === 'payment.failed') await db.from('payments').update({ status: 'failed' }).eq('reference', e.reference).eq('status', 'pending');
  if (e.event === 'payment.completed') {
    const { data: rows } = await db.from('payments').update({ status: 'completed' }).eq('reference', e.reference).neq('status', 'completed').select();
    const pay = rows?.[0];
    if (pay) {
      const { data: pr } = await db.from('profiles').select('plan_expires').eq('user_id', pay.user_id).maybeSingle();
      const base = Math.max(Date.now(), pr?.plan_expires ? +new Date(pr.plan_expires) : 0);
      await db.from('profiles').upsert({ user_id: pay.user_id, plan: pay.plan, plan_expires: new Date(base + PLANS[pay.plan].days * 864e5).toISOString() });
    }
  }
  return Response.json({ ok: true });
}
