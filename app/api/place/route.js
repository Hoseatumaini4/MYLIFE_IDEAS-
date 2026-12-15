import { createClient } from "@supabase/supabase-js";

export async function POST(req) {
  const token = (req.headers.get("authorization") || "").replace("Bearer ", "");
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co", (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "placeholder-key").trim());
  const { data: { user } } = await sb.auth.getUser(token);
  if (!user) return Response.json({ error: "Please sign in again." }, { status: 401 });
  const { lat, lon } = await req.json();
  if (!Number.isFinite(+lat) || !Number.isFinite(+lon)) return Response.json({ error: "Bad coordinates" }, { status: 400 });
  const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&lat=${+lat}&lon=${+lon}`, { headers: { "User-Agent": "MyLifeSeen/1.0 (personal journal)", "Accept-Language": "en" } });
  if (!r.ok) return Response.json({ error: "Place lookup failed" }, { status: 502 });
  const j = await r.json();
  const a = j.address || {};
  const name = [j.name || a.amenity || a.building || a.road, a.suburb || a.neighbourhood || a.village, a.city || a.town || a.county, a.country].filter(Boolean).filter((v, i, x) => x.indexOf(v) === i).slice(0, 3).join(", ") || j.display_name || "";
  return Response.json({ name });
}
