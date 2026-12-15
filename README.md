# Idea Journal
1. Supabase: create a project, open SQL Editor, run supabase/setup.sql, then supabase/storage.sql.
2. Fill .env.local (Supabase URL + anon key from Project Settings > API; Gemini key from Google AI Studio).
3. Test locally: npm install && npm run dev
4. Push to GitHub, import in Vercel, add the same 4 variables under Settings > Environment Variables, deploy.
5. Open the Vercel link on your phone, then Add to Home Screen.

## Time database (new)
6. In the Supabase SQL Editor run `supabase/time.sql` (after setup.sql). It adds the `facts` table.
7. Open `/time` (link "Time" in the header). Pick a time and zoom level (minute to year) to see Where, Doing what, With whom, Credentials and Ideology across Body, Soul and Spirit.
- A fact is saved once with a start and an end. Tick "Until I change it" for credentials, ideology or anything still running.
- Higher units are composed from the facts that overlap them. Coverage shows exact, approximate and not-recorded minutes. A minute-precision fact outranks a coarser note.

## Business: plans, payments (Snippe) and phone access (Africa's Talking USSD)
8. In Supabase run `supabase/business.sql` (after setup.sql and time.sql).
9. Edit `lib/plans.js`: your business name, support contact, shortcode, TIN and prices.
10. Copy `.env.example` into Vercel's environment variables. Add `SUPABASE_SERVICE_ROLE_KEY` (server only) and `NEXT_PUBLIC_SITE_URL`.
11. Snippe: add `SNIPPE_API_KEY` and `SNIPPE_WEBHOOK_KEY`; set the webhook URL in the Snippe dashboard to `https://YOUR-SITE/api/snippe`.
12. Africa's Talking: create a USSD channel and set its callback URL to `https://YOUR-SITE/api/ussd`.

Works before any keys exist: `/ussd-sim` runs the real USSD menu in demo mode (number 255700000000, PIN 1234). Payments and live phone access switch on when the keys above are added.
