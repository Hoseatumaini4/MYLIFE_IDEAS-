import { createClient } from '@supabase/supabase-js';
export const maxDuration = 60;

export async function POST(req) {
  const token = (req.headers.get('authorization') || '').replace('Bearer ', '');
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co', (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'placeholder-key').trim());
  const { data: { user } } = await sb.auth.getUser(token);
  if (!user) return Response.json({ error: 'Please sign in again.' }, { status: 401 });

  const { action, lang, text, audio, mime, when, asked, label } = await req.json();
  const L = lang === 'sw' ? 'Swahili' : 'English';
  const STYLE = `Reply in ${L}, translating the section headings too. Start each section with "## " and use short paragraphs or "- " bullets. No tables, no emojis, no opening remarks. Use only what the records say; never invent facts.`;
  let parts;
  if (action === 'transcribe') {
    parts = [{ inline_data: { mime_type: mime, data: audio } },
      { text: `Transcribe this ${L} audio faithfully. Then lightly clean it: remove filler words, add punctuation and paragraphs. Output only the final ${L} text.` }];
  } else if (action === 'extract') {
    parts = [{ text: `Read this journal entry recorded on ${when || 'an unknown date'}. Return ONLY a JSON object: {"summary": a faithful 2-3 sentence summary, "curated": the whole record rewritten as one clean, professional first-person account that merges the original entry AND every follow-up answer (fix grammar, remove filler, arrange in short paragraphs, keep every detail, never invent anything), "where": a place named in the text or "", "facts": [{"fact": one atomic fact, "whom": people involved or "", "credentials": roles, titles or qualifications mentioned or "", "ideology": beliefs or values expressed or "", "category": one of health, food, shelter_clothes, residence, leadership, relations, profession_education, information, spirit}], "questions": [short questions]}. Split the entry into separate atomic facts. Categories: health (body, illness, exercise, sleep), food, shelter_clothes (shelter and clothing), residence (home and where one lives), leadership (leading, deciding, responsibility), relations (family, friends, community), profession_education (work, study, skills, knowledge), information (news, data, things learned or heard), spirit (faith, purpose, values, prayer, meaning). Questions: return exactly ONE short question about the most important detail still missing (exact time, what was done, who with, where exactly, how long, credentials or role, belief or ideology, cost, reason, outcome, feelings, and the Body, Soul and Spirit sides). Return an empty list only when the record is complete, or when nothing sensible is left to ask. Never repeat these already asked: ${JSON.stringify(asked || [])}. Never invent facts; use "" when not stated. Write values in ${L}.\n\nENTRY:\n${text}` }];
  } else if (action === 'rollup') {
    parts = [{ text: `${STYLE} Write a professional cumulative report on one period of a person's life (${label}). Use these sections: ## Overview, ## Body, ## Soul, ## Spirit, ## People and places, ## Patterns, ## Missing details. Body covers health, food, shelter, clothes and residence; Soul covers leadership, relations, profession, education, knowledge and information. Leave out a section that has nothing recorded.\n\nRECORDS:\n${text}` }];
  } else if (action === 'develop') {
    parts = [{ text: `${STYLE} You nourish a person's idea or experience. Use these sections: ## Summary, ## What is strong, ## Questions to deepen it (three), ## How to grow it, ## Next step.\n\nENTRY:\n${text}` }];
  } else {
    parts = [{ text: `${STYLE} Write a professional analysis of these journal entries. Use these sections: ## Overview, ## Recurring themes, ## Mood and topic trends, ## Ideas not yet acted on, ## Signs of growth, ## Recommendations (five concrete ones).\n\nENTRIES:\n${text}` }];
  }
  const call = () => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL || 'gemini-2.5-flash'}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({ contents: [{ parts }], ...(action === 'extract' ? { generationConfig: { responseMimeType: 'application/json', thinkingConfig: { thinkingBudget: 0 } } } : action === 'transcribe' ? { generationConfig: { thinkingConfig: { thinkingBudget: 0 } } } : {}) }),
  });
  let r = await call();
  if ([429, 500, 503].includes(r.status)) { await new Promise((ok) => setTimeout(ok, 2000)); r = await call(); }
  const j = await r.json();
  const out = j.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
  if (!out) return Response.json({ error: j.error?.message || 'No response from AI' }, { status: 502 });
  return Response.json({ text: out });
}
