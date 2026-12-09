import { createClient } from '@supabase/supabase-js';
// Fallbacks keep "npm run build" from crashing if the variables are not set yet.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const sb = createClient(
  url && url.startsWith('http') ? url : 'https://placeholder.supabase.co',
  key && !key.startsWith('PASTE') ? key : 'placeholder-key'
);
