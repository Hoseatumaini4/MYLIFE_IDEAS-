export const CATS = { health: "Health", food: "Food", shelter_clothes: "Shelter & clothes", residence: "Residence", leadership: "Leadership", relations: "Relations", profession_education: "Profession, education & knowledge", information: "Information", spirit: "Spirit" };
export const AREA_OF = { health: "body", food: "body", shelter_clothes: "body", residence: "body", leadership: "soul", relations: "soul", profession_education: "soul", information: "soul", spirit: "spirit" };
export const AREAS = { body: "Body", soul: "Soul", spirit: "Spirit" };
export const areasOf = (e) => new Set([...(e.info?.facts || []).map((f) => f.area), e.info?.area].filter(Boolean));
