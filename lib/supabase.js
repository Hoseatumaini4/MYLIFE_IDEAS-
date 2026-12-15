import { createClient } from '@supabase/supabase-js';
// Accepts either variable name for the public key. Fallbacks keep the build from crashing.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const sb = createClient(
  url && url.startsWith('http') ? url.trim() : 'https://placeholder.supabase.co',
  key && !key.startsWith('PASTE') ? key.trim() : 'placeholder-key'
);
