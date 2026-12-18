'use client';
import { useEffect, useState } from 'react';
import { sb } from '../../lib/supabase';
import { PLANS, BUSINESS } from '../../lib/plans';
import { usePrefs } from '../../lib/prefs';
import Settings from '../Settings';
import { t, loc } from '../../lib/i18n';

const auth = async () => ({ 'content-type': 'application/json', authorization: 'Bearer ' + (await sb.auth.getSession()).data.session?.access_token });
const post = async (url, body) => {
  const r = await fetch(url, { method: 'POST', headers: await auth(), body: JSON.stringify(body) });
  const j = await r.json(); if (!r.ok) throw new Error(j.error || t('Something went wrong.')); return j;
};

export default function Pricing() {
  const [prefs, setPref] = usePrefs();
  const [prof, setProf] = useState(null);
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [msg, setMsg] = useState('');
  const [wait, setWait] = useState(false);
  const load = async () => { const { data } = await sb.from('profiles').select('*').maybeSingle(); setProf(data); return data; };
  useEffect(() => { load(); }, []);
  const active = prof?.plan_expires && new Date(prof.plan_expires) > new Date();

  async function pay(plan) {
    setMsg('');
    try {
      await post('/api/pay', { plan, phone });
      setMsg(t('Check your phone and enter your mobile-money PIN to approve the payment.')); setWait(true);
      for (let i = 0; i < 30; i++) { await new Promise((r) => setTimeout(r, 4000)); const d = await load(); if (d?.plan === plan && d.plan_expires && new Date(d.plan_expires) > new Date()) { setMsg(t('Payment received. Your plan is active.')); break; } }
    } catch (x) { setMsg(x.message); }
    setWait(false);
  }
  async function link() { try { await post('/api/account', { phone, pin }); setPin(''); setMsg(t('Phone linked. Dial ') + BUSINESS.ussd + t(' to recall your day.')); load(); } catch (x) { setMsg(x.message); } }

  return (
    <main className="wrap">
      <header className="row" style={{ justifyContent: 'space-between' }}>
        <h1 className="brand">{t('Plans')}<small>{BUSINESS.name}: {t(BUSINESS.tagline)}</small></h1>
        <span className="row"><a className="link" href="/">{t('Journal')}</a><Settings prefs={prefs} set={setPref} /></span>
      </header>
      {active && <div className="banner"><span>{t('Active: ')}<b>{t(PLANS[prof.plan].name)}</b>{t(' until ')}{new Date(prof.plan_expires).toLocaleDateString(loc())}</span></div>}
      <div className="card">
        <b>{t('Your mobile number')}</b>
        <p><input type="text" inputMode="tel" placeholder="0712 345 678" aria-label={t('Mobile number')} value={phone} onChange={(e) => setPhone(e.target.value)} /></p>
        <div className="row"><input type="password" inputMode="numeric" placeholder={t('Choose a 4 to 6 digit USSD PIN')} aria-label={t('USSD PIN')} value={pin} onChange={(e) => setPin(e.target.value)} style={{ flex: 1 }} /><button onClick={link}>{t('Link phone')}</button></div>
        {msg && <p role="status" className="warn">{msg}</p>}
      </div>
      <div className="plans">
        {Object.entries(PLANS).map(([k, p]) => (
          <section key={k} className={'card plan' + (k === 'yearly' ? ' best' : '')}>
            <h2 className="day">{t(p.name)}</h2>
            <div className="price">{p.price ? p.price.toLocaleString() : '0'}<small> TZS{p.days === 365 ? t(' / year') : p.days ? t(' / month') : ''}</small></div>
            <ul>{p.perks.map((x) => <li key={x}>{t(x)}</li>)}</ul>
            {p.price > 0 && <button className="primary" disabled={wait || !phone} onClick={() => pay(k)}>{wait ? t('Waiting for approval…') : t('Pay with mobile money')}</button>}
          </section>
        ))}
      </div>
      <p className="foot">{BUSINESS.name}{BUSINESS.tin ? ' · TIN ' + BUSINESS.tin : ''} · {BUSINESS.support}{t(' · Phone recall: ')}{BUSINESS.ussd}</p>
    </main>
  );
}
