import { createClient } from '@supabase/supabase-js';
export const maxDuration = 60;

export async function POST(req) {
  const token = (req.headers.get('authorization') || '').replace('Bearer ', '');
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co', (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'placeholder-key').trim());
  const { data: { user } } = await sb.auth.getUser(token);
  if (!user) return Response.json({ error: 'Please sign in again.' }, { status: 401 });

  const { action, lang, text, audio, mime, when, round, asked, label } = await req.json();
  const L = lang === 'sw' ? 'Swahili' : 'English';
  let parts;
  if (action === 'transcribe') {
    parts = [{ inline_data: { mime_type: mime, data: audio } },
      { text: `Transcribe this ${L} audio faithfully. Then lightly clean it: remove filler words, add punctuation and paragraphs. Output only the final ${L} text.` }];
  } else if (action === 'extract') {
    parts = [{ text: `Read this journal entry recorded on ${when || 'an unknown date'}. Return ONLY a JSON object: {"summary": a faithful 2-3 sentence summary, "where": a place named in the text or "", "facts": [{"fact": one atomic fact, "whom": people involved or "", "credentials": roles, titles or qualifications mentioned or "", "ideology": beliefs or values expressed or "", "category": one of health, food, shelter_clothes, residence, leadership, relations, profession_education, information, spirit}], "questions": [short questions]}. Split the entry into separate atomic facts. Categories: health (body, illness, exercise, sleep), food, shelter_clothes (shelter and clothing), residence (home and where one lives), leadership (leading, deciding, responsibility), relations (family, friends, community), profession_education (work, study, skills, knowledge), information (news, data, things learned or heard), spirit (faith, purpose, values, prayer, meaning). Questions: ${Number(round) >= 2 ? 'return an empty list' : 'up to 3 short questions about missing details that matter, such as exact time, who, where exactly, how long, cost, reason, outcome, or feelings'}. Never repeat these already asked: ${JSON.stringify(asked || [])}. Never invent facts; use "" when not stated. Write values in ${L}.\n\nENTRY:\n${text}` }];
  } else if (action === 'rollup') {
    parts = [{ text: `Reply in ${L}. Below are the records of one period of a person's life (${label}). Write a clear cumulative summary: key facts, places, people, and patterns across Body (health, food, shelter, clothes, residence), Soul (leadership, relations, profession, education, knowledge, information) and Spirit. End with 2-3 details worth recording that are missing.\n\n${text}` }];
  } else if (action === 'develop') {
    parts = [{ text: `You are a thoughtful writing coach. Reply in ${L}. For the entry below give: 1) a short summary, 2) three deeper questions, 3) ways to expand or structure it, 4) one lesson or next step.\n\nENTRY:\n${text}` }];
  } else {
    parts = [{ text: `Reply in ${L}. Analyze these journal entries: recurring themes, mood and topic trends, ideas repeated but not acted on, signs of growth. Then give 5 concrete recommendations.\n\n${text}` }];
  }
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL || 'gemini-2.5-flash'}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({ contents: [{ parts }], ...(action === 'extract' ? { generationConfig: { responseMimeType: 'application/json', thinkingConfig: { thinkingBudget: 0 } } } : action === 'transcribe' ? { generationConfig: { thinkingConfig: { thinkingBudget: 0 } } } : {}) }),
  });
  const j = await r.json();
  const out = j.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
  if (!out) return Response.json({ error: j.error?.message || 'No response from AI' }, { status: 502 });
  return Response.json({ text: out });
}
