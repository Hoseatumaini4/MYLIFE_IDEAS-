import { createClient } from '@supabase/supabase-js';
export const maxDuration = 60;

export async function POST(req) {
  const token = (req.headers.get('authorization') || '').replace('Bearer ', '');
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co', process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-key');
  const { data: { user } } = await sb.auth.getUser(token);
  if (!user) return Response.json({ error: 'Please sign in again.' }, { status: 401 });

  const { action, lang, text, audio, mime } = await req.json();
  const L = lang === 'sw' ? 'Swahili' : 'English';
  let parts;
  if (action === 'transcribe') {
    parts = [{ inline_data: { mime_type: mime, data: audio } },
      { text: `Transcribe this ${L} audio faithfully. Then lightly clean it: remove filler words, add punctuation and paragraphs. Output only the final ${L} text.` }];
  } else if (action === 'develop') {
    parts = [{ text: `You are a thoughtful writing coach. Reply in ${L}. For the entry below give: 1) a short summary, 2) three deeper questions, 3) ways to expand or structure it, 4) one lesson or next step.\n\nENTRY:\n${text}` }];
  } else {
    parts = [{ text: `Reply in ${L}. Analyze these journal entries: recurring themes, mood and topic trends, ideas repeated but not acted on, signs of growth. Then give 5 concrete recommendations.\n\n${text}` }];
  }
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL || 'gemini-2.5-flash'}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({ contents: [{ parts }] }),
  });
  const j = await r.json();
  const out = j.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
  if (!out) return Response.json({ error: j.error?.message || 'No response from AI' }, { status: 502 });
  return Response.json({ text: out });
}
