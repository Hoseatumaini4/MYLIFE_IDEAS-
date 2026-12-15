// Edit this file to change your business details and prices (TZS). Nothing else needs touching.
export const BUSINESS = {
  name: 'MyLifeSeen',
  tagline: 'Your life, recalled by time',
  support: 'support@example.com', // replace
  ussd: '*000#',                  // replace with your Africa\'s Talking shortcode
  tin: '',                        // optional: your TIN, shown in the footer when filled
};
export const PLANS = {
  free:    { name: 'Free',    price: 0,     days: 0,   ussd: false, perks: ['Journal with voice and AI notes', 'Time recall, minute to year', 'Works offline, syncs when online'] },
  monthly: { name: 'Monthly', price: 3000,  days: 30,  ussd: true,  perks: ['Everything in Free', 'Recall your day by USSD, no internet needed', 'Protected by your own PIN'] },
  yearly:  { name: 'Yearly',  price: 30000, days: 365, ussd: true,  perks: ['Everything in Monthly', 'Two months free'] },
};
export const norm = (p) => { const d = String(p || '').replace(/\D/g, ''); return d.startsWith('0') ? '255' + d.slice(1) : d; };
