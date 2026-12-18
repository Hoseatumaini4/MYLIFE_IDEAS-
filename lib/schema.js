export const CATS = { health: "Health", food: "Food", shelter_clothes: "Shelter & clothes", residence: "Residence", leadership: "Leadership", relations: "Relations", profession_education: "Profession, education & knowledge", information: "Information", spirit: "Spirit" };
export const AREA_OF = { health: "body", food: "body", shelter_clothes: "body", residence: "body", leadership: "soul", relations: "soul", profession_education: "soul", information: "soul", spirit: "spirit" };
export const AREAS = { body: "Body", soul: "Soul", spirit: "Spirit" };
export const areasOf = (e) => new Set([...(e.info?.facts || []).map((f) => f.area), e.info?.area].filter(Boolean));
// The curated text as a plain string, whatever shape the AI returned (guards against objects crashing React).
export const curatedOf = (e) => {
  const c = e?.info?.curated;
  if (typeof c === "string") return c;
  if (Array.isArray(c)) return c.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join("\n\n");
  if (c && typeof c === "object") return Object.values(c).map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join("\n\n");
  return "";
};
// Any AI value as plain text (the AI sometimes returns {"question": "..."} instead of a string).
export const txt = (v) => {
  if (typeof v === "string") return v;
  if (v == null) return "";
  if (typeof v === "object") { const s = Object.values(v).find((x) => typeof x === "string"); return s || JSON.stringify(v); }
  return String(v);
};
