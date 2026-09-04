import { Character, GameState, Item, Location, Faction, Deity, RaceInfo, Quest, Era } from "../types/game";

export type EntityType = "character" | "location" | "faction" | "deity" | "race" | "item" | "quest" | "glossary" | "world" | "law" | "trait" | "era" | "currency" | "shop" | "commodity";

export interface RelationalLink {
  targetId: string;
  targetName: string;
  type: EntityType;
  relationLabel: string;
}

export interface RelationalNode {
  id: string;
  type: EntityType;
  name: string;
  categoryLabel: string;
  description: string;
  attributes: Record<string, any>;
  outgoingLinks: RelationalLink[];
  incomingLinks: Array<{
    sourceId: string;
    sourceName: string;
    type: EntityType;
    relationLabel: string;
  }>;
}

export interface RelationalGraph {
  nodes: Record<string, RelationalNode>;
  edges: Array<{ source: string; target: string; label: string }>;
}

export interface ResolvedEntityLink {
  id: string;
  name: string;
}

/**
 * Normalizes an entity ID by ensuring a consistent prefix and avoiding double prefixes (e.g. 'race_race_human' -> 'race_human').
 */
export function normalizeEntityId(rawId: string, prefix: string): string {
  if (!rawId) return "";
  const clean = rawId.trim();
  const regex = new RegExp(`^(${prefix}_)+`, "i");
  const stripped = clean.replace(regex, "");
  return `${prefix}_${stripped}`;
}

/**
 * Formats a raw race identifier or string into a clean, human-readable Russian race name.
 * Strips technical prefixes like "race_", replaces delimiters, translates known technical keys,
 * and filters out accidental narrative sentences or hallucinations into concise 1-2 word race titles.
 */
export function formatRaceDisplayName(rawRace?: string | null): string {
  if (!rawRace || typeof rawRace !== "string") return "Человек";
  let cleaned = rawRace.trim();
  if (!cleaned) return "Человек";

  // Remove technical prefixes like "race_", "race-", "races_", "race:"
  cleaned = cleaned.replace(/^race[s]?[-_:]+/i, "").trim();
  
  // Replace underscores and multiple hyphens with spaces
  cleaned = cleaned.replace(/[_-]+/g, " ").trim();

  // Known dictionary mappings for standard technical terms
  const lower = cleaned.toLowerCase();
  const knownDict: Record<string, string> = {
    "human": "Человек",
    "humans": "Люди",
    "человек": "Человек",
    "люди": "Люди",
    "elf": "Эльф",
    "elves": "Эльфы",
    "эльф": "Эльф",
    "эльфы": "Эльфы",
    "high elf": "Высший эльф",
    "high_elf": "Высший эльф",
    "dark elf": "Темный эльф",
    "dark_elf": "Темный эльф",
    "wood elf": "Лесной эльф",
    "wood_elf": "Лесной эльф",
    "dwarf": "Дворф",
    "dwarves": "Дворфы",
    "дворф": "Дворф",
    "дворфы": "Дворфы",
    "gnome": "Гном",
    "gnomes": "Гномы",
    "гном": "Гном",
    "гномы": "Гномы",
    "orc": "Орк",
    "orcs": "Орки",
    "орк": "Орк",
    "орки": "Орки",
    "goblin": "Гоблин",
    "goblins": "Гоблины",
    "гоблин": "Гоблин",
    "гоблины": "Гоблины",
    "cyborg": "Киборг",
    "киборг": "Киборг",
    "android": "Андроид",
    "андроид": "Андроид",
    "synth": "Синтет",
    "синт": "Синтет",
    "синтет": "Синтет",
    "tiefling": "Тифлинг",
    "тифлинг": "Тифлинг",
    "dragonborn": "Драконид",
    "драконид": "Драконид",
    "undead": "Нежить",
    "нежить": "Нежить",
    "mutant": "Мутант",
    "мутант": "Мутант",
    "beastman": "Зверолюд",
    "зверолюд": "Зверолюд",
    "vampire": "Вампир",
    "вампир": "Вампир"
  };

  if (knownDict[lower]) {
    return knownDict[lower];
  }

  // Check if raw race contains an entire narrative sentence or backstory clause
  const words = cleaned.split(/\s+/);
  const narrativeIndicators = [
    "был", "была", "были", "стал", "стала", "родился", "служил", "ищет", "продан", 
    "продали", "сражается", "живет", "является", "находится", "теперь", "потом",
    "was", "been", "born", "sold", "seeking", "trained", "fighting", "now"
  ];
  const hasNarrativeWords = narrativeIndicators.some(ind => lower.includes(ind));
  const hasPunctuation = /[.,!?;:]/.test(cleaned);

  if (words.length > 3 || cleaned.length > 30 || hasNarrativeWords || hasPunctuation) {
    // Scan for any embedded known race keywords
    for (const [key, val] of Object.entries(knownDict)) {
      if (lower.includes(key)) {
        return val;
      }
    }
    return "Человек";
  }

  // Capitalize each word properly for clean short race names
  return words
    .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

/**
 * Strict title and name sanitizer for relational database models.
 * Enforces strict word count (e.g. max 4-6 words) and character boundaries (e.g. max 50-70 chars),
 * strips accidental multi-paragraph/multi-sentence synopsis, collapses whitespace,
 * and removes trailing punctuation.
 */
export function sanitizeTitleOrName(
  val: any,
  maxWords: number = 5,
  maxChars: number = 60,
  fallback: string = "Безымянная сущность"
): string {
  if (val === null || val === undefined) return fallback;
  let str = String(val).trim();
  if (!str) return fallback;

  // 1. If text contains newlines (e.g. 10-line synopsis hallucinated into worldName), take the first meaningful line
  const lines = str.split(/[\r\n]+/).map(l => l.trim()).filter(Boolean);
  if (lines.length > 0) {
    str = lines[0];
  }

  // 2. Collapse internal whitespace
  str = str.replace(/\s+/g, " ").trim();

  // 3. If there's an obvious title separator like ":", "—", "-", take the primary title part if long
  if (str.length > maxChars || str.split(" ").length > maxWords) {
    if (str.includes(":")) {
      const parts = str.split(":");
      const candidate = parts[0].trim();
      if (candidate.length >= 2 && candidate.length <= maxChars && candidate.split(" ").length <= maxWords) {
        str = candidate;
      }
    } else if (str.includes("—")) {
      const parts = str.split("—");
      const candidate = parts[0].trim();
      if (candidate.length >= 2 && candidate.length <= maxChars && candidate.split(" ").length <= maxWords) {
        str = candidate;
      }
    } else if (str.includes(" - ")) {
      const parts = str.split(" - ");
      const candidate = parts[0].trim();
      if (candidate.length >= 2 && candidate.length <= maxChars && candidate.split(" ").length <= maxWords) {
        str = candidate;
      }
    }
  }

  // 4. If string still contains full sentences, take the first sentence
  const sentenceMatch = str.match(/^([^.!?]+)[.!?]/);
  if (sentenceMatch && sentenceMatch[1] && sentenceMatch[1].trim().length >= 2) {
    const firstSentence = sentenceMatch[1].trim();
    if (firstSentence.split(" ").length <= maxWords + 2) {
      str = firstSentence;
    }
  }

  // 5. Enforce word count limit
  const words = str.split(" ").filter(Boolean);
  if (words.length > maxWords) {
    str = words.slice(0, maxWords).join(" ");
  }

  // 6. Enforce character count limit
  if (str.length > maxChars) {
    str = str.slice(0, maxChars).trim();
  }

  // 7. Strip trailing commas, colons, semicolons, dashes, periods
  str = str.replace(/[,:;\-—.\s]+$/, "").trim();

  return str || fallback;
}

/**
 * Humanizes a machine slug ID (e.g. 'megacorp_neon_samurais' -> 'Мегакорпорация Неоновых Самураев' / 'Neon Samurais Megacorp')
 */
export function humanizeSlug(rawSlug?: string, isRussian: boolean = true): string {
  if (!rawSlug || typeof rawSlug !== "string") return isRussian ? "Неизвестный объект" : "Unknown Object";
  
  // Strip prefixes
  let cleaned = rawSlug
    .replace(/^(loc|faction|char|race|deity|item|quest|era|comm|shop|curr)_+/i, "")
    .replace(/[_-]+/g, " ")
    .trim();

  if (!cleaned) return isRussian ? "Безымянный объект" : "Unnamed Entity";

  // Common dictionary translation tokens for slugs
  const dict: Record<string, string> = {
    "megacorp": "Мегакорпорация",
    "neon": "Неоновый",
    "samurais": "Самураи",
    "samurai": "Самурай",
    "cyber": "Кибер",
    "city": "Город",
    "tower": "Башня",
    "district": "Квартал",
    "market": "Рынок",
    "tavern": "Таверна",
    "temple": "Храм",
    "guild": "Гильдия",
    "syndicate": "Синдикат",
    "order": "Орден",
    "plaza": "Площадь",
    "dungeon": "Подземелье",
    "ruins": "Руины",
    "palace": "Дворец",
    "harbor": "Гавань",
    "gate": "Врата",
    "alley": "Переулок",
    "bar": "Бар",
    "club": "Клуб",
    "citadel": "Цитадель",
    "fortress": "Крепость",
    "laboratory": "Лаборатория",
    "lab": "Лаборатория",
    "vault": "Убежище",
    "sanctuary": "Святилище",
    "docks": "Доки",
    "slums": "Трущобы",
    "headquarters": "Штаб-квартира",
    "hq": "Штаб-квартира",
    "academy": "Академия",
    "armory": "Оружейная"
  };

  const tokens = cleaned.split(/\s+/);
  if (isRussian) {
    const translated = tokens.map(t => dict[t.toLowerCase()] || t);
    return translated
      .map(w => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
  }

  return tokens
    .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

/**
 * Checks if a name is a lazy, degenerate single-word placeholder
 * (e.g. "мегакорпорация", "город", "локация", "персонаж", "человек", "вещь", "предмет").
 */
export function isDegeneratePlaceholderName(name?: string): boolean {
  if (!name || typeof name !== "string") return true;
  const trimmed = name.trim().toLowerCase();
  if (trimmed.length < 2) return true;

  const genericTokens = new Set([
    "мегакорпорация", "корпорация", "город", "локация", "место", "здание", "дом", "база",
    "персонаж", "нпс", "человек", "житель", "непись", "существо", "монстр",
    "фракция", "группировка", "организация", "гильдия",
    "бог", "божество", "демиург", "дух",
    "квест", "задание", "поручение", "миссия",
    "предмет", "вещь", "лут", "артефакт", "оружие", "броня",
    "эра", "эпоха", "период",
    "термин", "понятие", "слово",
    "city", "location", "place", "building", "character", "npc", "person", "human", "item", "thing", "quest", "faction", "god"
  ]);

  return genericTokens.has(trimmed);
}

/**
 * Repairs degenerate / placeholder entities:
 * 1. If name is a lazy 1-word generic noun while ID contains richer tokens, upgrades name to a distinct title.
 * 2. Cleans whitespace, trims formatting, and sanitizes character limits. Never injects hardcoded canned templates.
 */
export function repairEntityIdentity(params: {
  id?: string;
  name?: string;
  description?: string;
  type: EntityType;
  worldContext?: string;
  worldName?: string;
  isRussian?: boolean;
}): { name: string; description: string } {
  const { id = "", type, isRussian = true } = params;
  let name = params.name ? String(params.name).trim() : "";
  let description = params.description ? String(params.description).trim() : "";

  // 1. Repair degenerate or lazy name
  const isLazyName = !name || isDegeneratePlaceholderName(name);
  if (isLazyName && id) {
    const humanized = humanizeSlug(id, isRussian);
    if (humanized && !isDegeneratePlaceholderName(humanized)) {
      name = humanized;
    }
  }

  if (!name) {
    if (type === "location") name = isRussian ? "Локация" : "Location";
    else if (type === "faction") name = isRussian ? "Фракция" : "Faction";
    else if (type === "character") name = isRussian ? "Персонаж" : "Character";
    else if (type === "deity") name = isRussian ? "Божество" : "Deity";
    else if (type === "quest") name = isRussian ? "Поручение" : "Quest";
    else if (type === "item") name = isRussian ? "Предмет" : "Item";
    else name = isRussian ? "Сущность" : "Entity";
  }

  // Sanitize title length
  name = sanitizeTitleOrName(name, 5, 60, name);

  // Clean description whitespace without injecting fake boilerplate strings
  if (description) {
    description = description.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").trim();
  }

  return { name, description };
}

/**
 * Bidirectional phonetic transliteration for character and entity name matching
 * (e.g. "Elena" <-> "Елена", "Marcus" <-> "Маркус", "Dmitry" <-> "Дмитрий", "Kael" <-> "Каэль")
 */
export function transliterateEnToRu(latin: string): string {
  if (!latin) return "";
  let str = latin.trim().toLowerCase();
  
  // Multi-char replacements
  const multiMap: Array<[RegExp, string]> = [
    [/shch/g, "щ"],
    [/yo/g, "ё"],
    [/zh/g, "ж"],
    [/ch/g, "ч"],
    [/sh/g, "ш"],
    [/kh/g, "х"],
    [/ts/g, "ц"],
    [/th/g, "т"],
    [/ph/g, "ф"],
    [/yu/g, "ю"],
    [/ya/g, "я"],
    [/ye/g, "е"],
    [/ae/g, "э"],
    [/oe/g, "э"],
    [/ck/g, "к"],
    [/qu/g, "кв"],
    [/ia/g, "ия"],
    [/iy/g, "ий"],
    [/ij/g, "ий"],
    [/jj/g, "й"],
  ];
  for (const [pattern, repl] of multiMap) {
    str = str.replace(pattern, repl);
  }

  const singleMap: Record<string, string> = {
    a: "а", b: "б", c: "к", d: "д", e: "е", f: "ф", g: "г", h: "х",
    i: "и", j: "й", k: "к", l: "л", m: "м", n: "н", o: "о", p: "п",
    q: "к", r: "р", s: "с", t: "т", u: "у", v: "в", w: "в", x: "кс",
    y: "ы", z: "з"
  };

  return str.split("").map(char => singleMap[char] || char).join("");
}

export function transliterateRuToEn(cyrillic: string): string {
  if (!cyrillic) return "";
  let str = cyrillic.trim().toLowerCase();

  const multiMap: Array<[RegExp, string]> = [
    [/щ/g, "shch"],
    [/ё/g, "yo"],
    [/ж/g, "zh"],
    [/ч/g, "ch"],
    [/ш/g, "sh"],
    [/х/g, "kh"],
    [/ц/g, "ts"],
    [/ю/g, "yu"],
    [/я/g, "ya"],
    [/ий/g, "iy"],
    [/ия/g, "ia"],
    [/кс/g, "x"]
  ];
  for (const [pattern, repl] of multiMap) {
    str = str.replace(pattern, repl);
  }

  const singleMap: Record<string, string> = {
    а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", з: "z", и: "i",
    й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r",
    с: "s", т: "t", у: "u", ф: "f", ъ: "", ы: "y", ь: "", э: "e"
  };

  return str.split("").map(char => singleMap[char] || char).join("");
}

export function normalizeNameForMatching(name?: string): string {
  if (!name || typeof name !== "string") return "";
  return name
    .toLowerCase()
    .trim()
    .replace(/^char_|^npc_|^guard_|^loc_|^item_/, "")
    .replace(/[_\-–—]+/g, " ")
    .replace(/[.,!?:;«»"'()]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Deep relational lookup to find an already existing character by ID, clean ID, exact name,
 * transliterated name (English <-> Russian), or registered aliases.
 */
export function findMatchingExistingCharacter(
  state: GameState,
  candidate?: {
    id?: string;
    name?: string;
    exists?: boolean;
    existingCharacterId?: string;
    locationId?: string;
  }
): Character | null {
  if (!candidate || !state || !state.characters) return null;
  const characters = Object.values(state.characters).filter((c): c is Character => Boolean(c && typeof c === "object"));

  // 1. Explicit existingCharacterId
  if (candidate.existingCharacterId && state.characters[candidate.existingCharacterId]) {
    return state.characters[candidate.existingCharacterId];
  }

  const targetId = (candidate.id || "").trim().toLowerCase();
  const cleanTargetId = targetId.replace(/^(char|npc|guard)_+/i, "");

  // 2. Exact match by ID or clean ID
  if (targetId) {
    const idMatch = characters.find(c => {
      const cId = (c.id || "").toLowerCase();
      const cCleanId = cId.replace(/^(char|npc|guard)_+/i, "");
      return cId === targetId || cCleanId === cleanTargetId || cId === `char_${cleanTargetId}`;
    });
    if (idMatch) return idMatch;
  }

  const rawCandidateName = (candidate.name || "").trim();
  if (!rawCandidateName) return null;

  const normCandidateName = normalizeNameForMatching(rawCandidateName);
  const translitCandidateRu = transliterateEnToRu(normCandidateName);
  const translitCandidateEn = transliterateRuToEn(normCandidateName);

  // 3. Exact name match (case insensitive)
  for (const c of characters) {
    const normCName = normalizeNameForMatching(c.name);
    if (normCName && normCName === normCandidateName) {
      return c;
    }
  }

  // 4. Transliterated match (e.g. candidate "Elena" <-> existing "Елена", or candidate "Маркус" <-> existing "Marcus")
  for (const c of characters) {
    const normCName = normalizeNameForMatching(c.name);
    if (!normCName) continue;
    const normCRu = transliterateEnToRu(normCName);
    const normCEn = transliterateRuToEn(normCName);

    if (
      normCRu === translitCandidateRu ||
      normCEn === translitCandidateEn ||
      normCRu === normCandidateName ||
      normCName === translitCandidateRu ||
      normCEn === normCandidateName ||
      normCName === translitCandidateEn
    ) {
      return c;
    }
  }

  // 5. Check character aliases
  for (const c of characters) {
    if (Array.isArray(c.aliases)) {
      for (const a of c.aliases) {
        if (!a || !a.name) continue;
        const normAlias = normalizeNameForMatching(a.name);
        if (
          normAlias === normCandidateName ||
          transliterateEnToRu(normAlias) === translitCandidateRu
        ) {
          return c;
        }
      }
    }
  }

  // 6. If candidate marked as exists: true, try fuzzy containment in current location
  if (candidate.exists) {
    const locId = candidate.locationId || state.player.locationId;
    const localChars = characters.filter(c => c.locationId === locId && c.isAlive !== false);
    for (const c of localChars) {
      const normC = normalizeNameForMatching(c.name);
      if (normC.includes(normCandidateName) || normCandidateName.includes(normC)) {
        return c;
      }
    }
  }

  return null;
}

/**
 * Resolves a character reference against state.characters by ID, name, or transliterated match.
 */
export function resolveCharacter(state: GameState, charOrId?: string): ResolvedEntityLink | null {
  if (!charOrId) return null;
  const match = findMatchingExistingCharacter(state, { id: charOrId, name: charOrId });
  if (match) {
    return {
      id: match.id,
      name: match.name
    };
  }
  return null;
}

/**
 * Ensures that all locations have 100% UNIQUE names across the game world.
 * Automatically disambiguates duplicate or repeating names by appending contextual qualifiers,
 * parent district tags, or sub-area titles.
 */
export function deduplicateLocationNames(
  locations: Record<string, Location> | Location[],
  isRussian: boolean = true
): Record<string, Location> {
  const result: Record<string, Location> = {};
  const list: Location[] = Array.isArray(locations) ? locations : Object.values(locations || {});
  
  const nameOccurrences = new Map<string, number>();

  list.forEach(loc => {
    if (!loc || typeof loc !== "object") return;
    const cleanName = sanitizeTitleOrName(loc.name, 5, 60, "Безымянная локация");
    const lower = cleanName.toLowerCase();
    
    let finalName = cleanName;
    const count = nameOccurrences.get(lower) || 0;
    
    if (count > 0) {
      // Disambiguate duplicate name!
      const idTokens = (loc.id || "").replace(/^loc_/, "").split(/[_-]+/).filter(Boolean);
      const uniqueQualifier = idTokens.length > 1 ? humanizeSlug(idTokens.slice(1).join("_"), isRussian) : "";

      if (uniqueQualifier && !cleanName.toLowerCase().includes(uniqueQualifier.toLowerCase())) {
        finalName = `${cleanName} (${uniqueQualifier})`;
      } else if (loc.atmosphere && loc.atmosphere.length > 3 && loc.atmosphere.length < 25) {
        finalName = `${cleanName}: ${sanitizeTitleOrName(loc.atmosphere, 3, 30)}`;
      } else {
        const suffix = isRussian ? `(Сектор ${count + 1})` : `(Sector ${count + 1})`;
        finalName = `${cleanName} ${suffix}`;
      }
      // Ensure length stays within limit
      finalName = sanitizeTitleOrName(finalName, 6, 65, cleanName);
    }
    
    nameOccurrences.set(lower, count + 1);

    const { name: repairedName, description: repairedDesc } = repairEntityIdentity({
      id: loc.id,
      name: finalName,
      description: loc.description,
      type: "location",
      isRussian
    });

    const finalLocId = loc.id || `loc_${Math.random().toString(36).slice(2, 8)}`;
    result[finalLocId] = {
      ...loc,
      id: finalLocId,
      name: repairedName,
      description: repairedDesc
    };
  });

  return result;
}

/**
 * Robust sanitizer for character race.
 * Separates accidental narrative/backstory hallucinations from the actual race classification.
 */
export function sanitizeRace(rawRace?: any, isEnglish = false): { cleanRace: string; extractedNarrative?: string } {
  const defaultRace = isEnglish ? "Human" : "Человек";
  if (!rawRace || typeof rawRace !== "string") {
    return { cleanRace: defaultRace };
  }

  const str = rawRace.trim();
  if (!str) return { cleanRace: defaultRace };

  const clean = formatRaceDisplayName(str);
  const words = str.split(/\s+/);
  const hasNarrative = words.length > 3 || str.length > 30 || /[.,!?;:]/.test(str) || /был|продан|ищет|родился|служил|was|sold|born|seeking/i.test(str);

  if (hasNarrative) {
    const cleanedNarrative = str.replace(/^race[s]?[-_:]+/i, "").replace(/[_-]+/g, " ").trim();
    return {
      cleanRace: clean,
      extractedNarrative: cleanedNarrative
    };
  }

  return { cleanRace: clean };
}

/**
 * Robust sanitizer for character gender.
 * Guards against AI hallucinating combat classes (e.g. "Мощный боец...") into the gender field.
 */
export function sanitizeGender(rawGender?: any, isEnglish = false): { cleanGender: string; extractedArchetype?: string } {
  const defaultMale = isEnglish ? "Male" : "Мужской";
  const defaultFemale = isEnglish ? "Female" : "Женский";
  const defaultNonBinary = isEnglish ? "Non-binary" : "Небинарный";
  const defaultGenderless = isEnglish ? "Genderless" : "Бесполый";

  if (!rawGender || typeof rawGender !== "string") {
    return { cleanGender: defaultMale };
  }

  const str = rawGender.trim();
  const lower = str.toLowerCase();

  // Check for genuine gender matches
  if (lower.includes("жен") || lower.includes("female") || lower.includes("girl") || lower.includes("woman") || lower.includes("девушка") || lower.includes("женщина")) {
    return { cleanGender: defaultFemale };
  }
  if (lower.includes("муж") || lower.includes("male") || lower.includes("boy") || lower.includes("man") || lower.includes("парень") || lower.includes("мужчина")) {
    return { cleanGender: defaultMale };
  }
  if (lower.includes("небинар") || lower.includes("non-binary") || lower.includes("nonbinary")) {
    return { cleanGender: defaultNonBinary };
  }
  if (lower.includes("беспол") || lower.includes("genderless") || lower.includes("agender") || lower.includes("оно") || lower.includes("it")) {
    return { cleanGender: defaultGenderless };
  }

  // If the string is a combat description, class, or sentence (e.g., "Мощный боец, специализирующийся на ближний бой")
  const isCombatOrClass = str.length > 15 || /[.,!?;:]/.test(str) || /боец|воин|маг|лучник|убийца|плут|страж|fighter|warrior|mage|rogue/i.test(str);
  if (isCombatOrClass) {
    return {
      cleanGender: defaultMale,
      extractedArchetype: str
    };
  }

  return { cleanGender: isEnglish ? str : "Мужской" };
}

/**
 * Resolves a race reference against state.lore.races by ID, name, or semantic match.
 * Guarantees that both Player and NPCs pointing to the same race lineage resolve to the exact same canonical ID.
 */
export function resolveRace(state: GameState, raceOrId?: string): ResolvedEntityLink | null {
  if (!raceOrId) return null;
  const target = String(raceOrId).trim().toLowerCase();
  const rawTargetId = target.replace(/^race_/, "");

  const racesList: RaceInfo[] = Array.isArray(state.lore?.races)
    ? state.lore.races
    : Object.values(state.lore?.races || {});

  // 1. Exact match on canonical ID or stripped ID
  let match = racesList.find(r => {
    const rId = (r.id || "").toLowerCase();
    const rCleanId = rId.replace(/^race_/, "");
    return rId === target || rCleanId === rawTargetId || rId === `race_${rawTargetId}`;
  });

  // 2. Exact match on Race Name
  if (!match) {
    match = racesList.find(r => (r.name || "").toLowerCase() === target);
  }

  // 3. Partial or root match on Race Name (e.g. "Человек" <-> "Люди" <-> "Человеческая раса")
  if (!match) {
    match = racesList.find(r => {
      const rName = (r.name || "").toLowerCase();
      return rName.includes(target) || target.includes(rName);
    });
  }

  if (match) {
    const canonicalId = normalizeEntityId(match.id || match.name, "race");
    return {
      id: canonicalId,
      name: formatRaceDisplayName(match.name)
    };
  }

  // Fallback canonical ID with user-friendly display name
  const fallbackId = normalizeEntityId(raceOrId, "race");
  return {
    id: fallbackId,
    name: formatRaceDisplayName(raceOrId)
  };
}

/**
 * Resolves a faction reference against factions in game lore.
 */
export function resolveFaction(state: GameState, factionOrId?: string): ResolvedEntityLink | null {
  if (!factionOrId) return null;
  const target = String(factionOrId).trim().toLowerCase();
  const rawTargetId = target.replace(/^faction_/, "");

  const rawFactions = state.lore?.factions || {};
  const factionsList: Array<Faction | string> = Array.isArray(rawFactions)
    ? rawFactions
    : Object.entries(rawFactions).map(([k, v]) => typeof v === "object" ? v : { id: k, name: k, description: String(v), reputationWithPlayer: 0 });

  let match: Faction | null = null;

  for (const f of factionsList) {
    if (!f) continue;
    const fObj: Faction = typeof f === "string" ? { id: f, name: f, description: "", reputationWithPlayer: 0 } : f;
    const fId = (fObj.id || "").toLowerCase();
    const fCleanId = fId.replace(/^faction_/, "");
    const fName = (fObj.name || "").toLowerCase();

    if (fId === target || fCleanId === rawTargetId || fId === `faction_${rawTargetId}` || fName === target) {
      match = fObj;
      break;
    }
  }

  if (match) {
    const canonicalId = normalizeEntityId(match.id || match.name, "faction");
    return {
      id: canonicalId,
      name: match.name
    };
  }

  const fallbackId = normalizeEntityId(factionOrId, "faction");
  return {
    id: fallbackId,
    name: factionOrId
  };
}

/**
 * Resolves a deity reference against deities in game lore.
 */
export function resolveDeity(state: GameState, deityOrId?: string): ResolvedEntityLink | null {
  if (!deityOrId) return null;
  const target = String(deityOrId).trim().toLowerCase();
  const rawTargetId = target.replace(/^deity_/, "");

  const deitiesList: Deity[] = Array.isArray(state.lore?.deities)
    ? state.lore.deities
    : Object.values(state.lore?.deities || {});

  let match = deitiesList.find(d => {
    const dId = (d.id || "").toLowerCase();
    const dCleanId = dId.replace(/^deity_/, "");
    const dName = (d.name || "").toLowerCase();
    return dId === target || dCleanId === rawTargetId || dId === `deity_${rawTargetId}` || dName === target;
  });

  if (match) {
    const canonicalId = normalizeEntityId(match.id || match.name, "deity");
    return {
      id: canonicalId,
      name: match.name
    };
  }

  const fallbackId = normalizeEntityId(deityOrId, "deity");
  return {
    id: fallbackId,
    name: deityOrId
  };
}

/**
 * Resolves an era reference against state.lore.eras by ID, name, or semantic match.
 */
export function resolveEra(state: GameState, eraOrId?: string): ResolvedEntityLink | null {
  if (!eraOrId) return null;
  const target = String(eraOrId).trim().toLowerCase();
  const rawTargetId = target.replace(/^era_/, "");

  const eras: Era[] = Array.isArray(state.lore?.eras) ? state.lore.eras : [];

  let match = eras.find(e => {
    const eId = (e.id || "").toLowerCase();
    const eCleanId = eId.replace(/^era_/, "");
    const eName = (e.name || "").toLowerCase();
    return eId === target || eCleanId === rawTargetId || eId === `era_${rawTargetId}` || eName === target;
  });

  if (!match) {
    match = eras.find(e => {
      const eName = (e.name || "").toLowerCase();
      return eName.includes(target) || target.includes(eName);
    });
  }

  if (match) {
    const canonicalId = normalizeEntityId(match.id || match.name, "era");
    return {
      id: canonicalId,
      name: match.name
    };
  }

  const fallbackId = normalizeEntityId(eraOrId, "era");
  return {
    id: fallbackId,
    name: eraOrId
  };
}

export function getPlayerInventory(state: GameState): Item[] {
  const playerId = state.player?.id || "player";
  return Object.values(state.items || {}).filter(item => item && item.ownerId === playerId);
}

export function getItemsInLocation(state: GameState, locationId: string): Item[] {
  return Object.values(state.items || {}).filter(item => item && item.locationId === locationId && !item.ownerId);
}

export function getCharactersInLocation(state: GameState, locationId: string): Character[] {
  return Object.values(state.characters || {}).filter(char => char && char.locationId === locationId && char.isAlive !== false);
}

export function getCurrentLocation(state: GameState): Location {
  const locId = state.player?.locationId || Object.keys(state.locations || {})[0] || "loc_start";
  if (state.locations && state.locations[locId]) {
    return state.locations[locId];
  }
  return {
    id: locId,
    name: "Неизвестная локация",
    description: "Информация о локации отсутствует.",
    connections: []
  };
}

export function getConnectedLocations(state: GameState, locationId: string): Location[] {
  const loc = state.locations[locationId];
  if (!loc || !Array.isArray(loc.connections)) return [];
  return loc.connections
    .map(connId => state.locations[connId])
    .filter((l): l is Location => !!l);
}

export function getFactionDetails(state: GameState, factionKeyOrId: string): Faction | null {
  if (!state.lore?.factions) return null;
  const match = resolveFaction(state, factionKeyOrId);
  if (!match) return null;
  const raw = (state.lore.factions as any)[match.id] || (state.lore.factions as any)[match.id.replace(/^faction_/, "")];
  if (raw && typeof raw === "object") return raw;
  return {
    id: match.id,
    name: match.name,
    description: typeof raw === "string" ? raw : "Влиятельная организация этого мира.",
    reputationWithPlayer: 0
  };
}

export function getEquippedItems(state: GameState): Record<string, Item | null> {
  const eq = state.player.equipment || {};
  const res: Record<string, Item | null> = {
    head: null,
    cloak: null,
    chest: null,
    legs: null,
    feet: null,
    mainHand: null,
    offHand: null,
    accessory: null,
  };

  for (const [slot, itemId] of Object.entries(eq)) {
    if (itemId && state.items[itemId]) {
      res[slot] = state.items[itemId];
    }
  }
  return res;
}

/**
 * Builds a complete relational database graph of all entities in the world,
 * linking characters, locations, factions, deities, races, items, quests, and glossary lore.
 * Computes bidirectional relationships and Wikipedia/Obsidian style backlinks.
 */
export function buildRelationalGraph(state: GameState): RelationalGraph {
  const nodes: Record<string, RelationalNode> = {};
  const edges: Array<{ source: string; target: string; label: string }> = [];

  const worldName = state.lore?.worldName || "Безымянные Земли";
  const originalPrompt = state.lore?.originalPrompt || state.worldContext || "";

  // 1. Root World Node
  const worldId = "node_world_root";
  const worldDescription = [
    state.lore?.history || "",
    state.lore?.preHistory || "",
    originalPrompt ? `\n### 📜 Исходный Замысел Мира (Оригинальный промпт)\n> "${originalPrompt}"` : ""
  ].filter(Boolean).join("\n\n").trim() || "Древний мир с богатой историей.";

  nodes[worldId] = {
    id: worldId,
    type: "world",
    name: worldName,
    categoryLabel: "Мир и Сеттинг",
    description: worldDescription,
    attributes: {
      "Мир": worldName,
      "Дата": state.lore?.currentDate ? `${state.lore.currentDate.day} ${state.lore.currentDate.monthName}, ${state.lore.currentDate.year} г. (${state.lore.currentDate.era})` : "Неизвестная эра"
    },
    outgoingLinks: [],
    incomingLinks: []
  };

  // 2. Index Locations
  Object.values(state.locations || {}).forEach((loc) => {
    if (!loc || !loc.id) return;
    const cleanLocName = (loc.name && loc.name !== "p1" && !loc.name.startsWith("loc_auto_")) 
      ? loc.name 
      : (loc.id.replace(/^loc_auto_|^loc_/, "").replace(/_/g, " ") || "Локация");

    const fallbackLocDesc = "Атмосферное и колоритное место, хранящее память о прошлых эпохах и неразгаданных тайнах этого мира.";

    const node: RelationalNode = {
      id: loc.id,
      type: "location",
      name: cleanLocName,
      categoryLabel: "Локация",
      description: `
${(loc.description && loc.description.trim().length > 0) ? loc.description : fallbackLocDesc}

${loc.preHistory ? `### История места и его возникновение\n${loc.preHistory}\n` : ""}
${loc.architecture ? `### Архитектура и материалы\n${loc.architecture}\n` : ""}
${loc.designDetails ? `### Дизайнерские детали и тайны\n${loc.designDetails}\n` : ""}
${loc.atmosphere ? `### Атмосфера и окружение\n${loc.atmosphere}\n` : ""}
${loc.pointsOfInterest && loc.pointsOfInterest.length > 0 ? `### Точки Интереса\n${loc.pointsOfInterest.map(p => `- ${p}`).join("\n")}\n` : ""}
`.trim(),
      attributes: {
        "Атмосфера": loc.atmosphere || "Колоритная",
        "Погода": loc.weather || "Ясно",
        "Опасность": loc.dangerLevel || "Нормальный",
        "Безопасность": loc.securityLevel || "Охраняется"
      },
      outgoingLinks: [],
      incomingLinks: []
    };

    // Location connections
    if (Array.isArray(loc.connections)) {
      loc.connections.forEach(connId => {
        const targetLoc = state.locations[connId];
        if (targetLoc) {
          node.outgoingLinks.push({
            targetId: connId,
            targetName: targetLoc.name,
            type: "location",
            relationLabel: "Соседняя локация"
          });
        }
      });
    }

    // Faction relationship
    if (loc.factionId) {
      const resolved = resolveFaction(state, loc.factionId);
      if (resolved) {
        node.outgoingLinks.push({
          targetId: resolved.id,
          targetName: resolved.name,
          type: "faction",
          relationLabel: "Контролирующая фракция"
        });
      }
    }

    // Dominant race in territory
    if (loc.dominantRaceId) {
      const resolved = resolveRace(state, loc.dominantRaceId);
      if (resolved) {
        node.outgoingLinks.push({
          targetId: resolved.id,
          targetName: resolved.name,
          type: "race",
          relationLabel: "Преобладающая раса"
        });
      }
    }

    // Patron deity of the location
    if (loc.patronDeityId) {
      const resolved = resolveDeity(state, loc.patronDeityId);
      if (resolved) {
        node.outgoingLinks.push({
          targetId: resolved.id,
          targetName: resolved.name,
          type: "deity",
          relationLabel: "Бог-покровитель места"
        });
      }
    }

    // Parent location relationship
    if (loc.parentLocationId && state.locations[loc.parentLocationId]) {
      node.outgoingLinks.push({
        targetId: loc.parentLocationId,
        targetName: state.locations[loc.parentLocationId].name,
        type: "location",
        relationLabel: "Находится внутри"
      });
    }

    // Location Laws indexed as relational nodes
    if (Array.isArray(loc.laws) && loc.laws.length > 0) {
      loc.laws.forEach((law, idx) => {
        const lawId = `law_${loc.id}_${idx}`;
        const lawNode: RelationalNode = {
          id: lawId,
          type: "law",
          name: `Закон: ${law.substring(0, 20)}...`,
          categoryLabel: "Местный Закон",
          description: law,
          attributes: { "Локация": loc.name },
          outgoingLinks: [],
          incomingLinks: []
        };
        nodes[lawId] = lawNode;

        node.outgoingLinks.push({
          targetId: lawId,
          targetName: lawNode.name,
          type: "law",
          relationLabel: "Действующий закон"
        });
      });
    }

    nodes[loc.id] = node;
    nodes[worldId].outgoingLinks.push({
      targetId: loc.id,
      targetName: loc.name,
      type: "location",
      relationLabel: "Регион мира"
    });
  });

  // 3. Index Races FIRST (so characters and locations can link cleanly to registered race nodes)
  if (state.lore?.races) {
    const racesList: RaceInfo[] = Array.isArray(state.lore.races)
      ? state.lore.races
      : Object.values(state.lore.races);

    racesList.forEach((race, rIdx) => {
      if (!race || !race.name) return;
      const raceId = normalizeEntityId(race.id || race.name, "race");
      const node: RelationalNode = {
        id: raceId,
        type: "race",
        name: race.name,
        categoryLabel: "Раса / Народ",
        description: `
${race.description || "Самобытная раса этой вселенной."}
${race.physicalTraits ? `\n### Внешние черты\n${race.physicalTraits}` : ""}
${race.culturalTraits && race.culturalTraits.length > 0 ? `\n### Культура и традиции\n${race.culturalTraits.map(c => `- ${c}`).join("\n")}` : ""}
${race.subRaces && race.subRaces.length > 0 ? `\n### Подвиды и ветви\n${race.subRaces.map(sr => `**${sr.name}**: ${sr.description}`).join("\n")}` : ""}
`.trim(),
        attributes: {
          "Особенности": race.traits ? race.traits.join(", ") : "Адаптивность"
        },
        outgoingLinks: [],
        incomingLinks: []
      };

      if (race.culturalTraits && race.culturalTraits.length > 0) {
        race.culturalTraits.forEach((trait, idx) => {
          const traitId = `trait_${raceId}_${idx}`;
          const traitNode: RelationalNode = {
            id: traitId,
            type: "trait",
            name: `Традиция: ${trait.substring(0, 20)}...`,
            categoryLabel: "Культурная традиция",
            description: trait,
            attributes: { "Раса": race.name },
            outgoingLinks: [],
            incomingLinks: []
          };
          nodes[traitId] = traitNode;
          
          node.outgoingLinks.push({
            targetId: traitId,
            targetName: traitNode.name,
            type: "trait",
            relationLabel: "Культурная черта"
          });
        });
      }

      if (race.subRaces && race.subRaces.length > 0) {
        race.subRaces.forEach((subRace, idx) => {
          const name = subRace.name;
          const desc = subRace.description;
          const subId = `subrace_${raceId}_${idx}`;
          const subNode: RelationalNode = {
            id: subId,
            type: "race",
            name: name,
            categoryLabel: "Подвид",
            description: desc,
            attributes: { "Основная раса": race.name },
            outgoingLinks: [],
            incomingLinks: []
          };
          nodes[subId] = subNode;
          
          node.outgoingLinks.push({
            targetId: subId,
            targetName: subNode.name,
            type: "race",
            relationLabel: "Подвид расы"
          });
        });
      }

      nodes[raceId] = node;
      nodes[worldId].outgoingLinks.push({
        targetId: raceId,
        targetName: race.name,
        type: "race",
        relationLabel: "Народ мира"
      });
    });
  }

  // 4. Index Deities (Pantheon)
  if (Array.isArray(state.lore?.deities)) {
    state.lore.deities.forEach((deity) => {
      if (!deity || !deity.name) return;
      const deityId = normalizeEntityId(deity.id || deity.name, "deity");
      const node: RelationalNode = {
        id: deityId,
        type: "deity",
        name: deity.name,
        categoryLabel: "Бог / Пантеон",
        description: `
${deity.title ? `${deity.title}. ` : ""}${deity.description}
${deity.commandments && deity.commandments.length > 0 ? `\n### Заповеди и Догмы\n${deity.commandments.map(c => `- ${c}`).join("\n")}` : ""}
`.trim(),
        attributes: {
          "Титул": deity.title || "Высшая сущность",
          "Сфера": deity.domain || "Вселенная",
          "Мировоззрение": deity.alignment || "Божественное"
        },
        outgoingLinks: [],
        incomingLinks: []
      };

      if (deity.followersFactionId) {
        const resolved = resolveFaction(state, deity.followersFactionId);
        if (resolved) {
          node.outgoingLinks.push({
            targetId: resolved.id,
            targetName: resolved.name,
            type: "faction",
            relationLabel: "Культ почитателей"
          });
        }
      }

      if (deity.originEraId || deity.originEraName) {
        const resolvedEra = resolveEra(state, deity.originEraId || deity.originEraName);
        if (resolvedEra) {
          node.outgoingLinks.push({
            targetId: resolvedEra.id,
            targetName: resolvedEra.name,
            type: "era",
            relationLabel: "Эпоха зарождения"
          });
        }
      }

      if (Array.isArray(deity.alliedDeityIds)) {
        deity.alliedDeityIds.forEach(allyId => {
          const resolved = resolveDeity(state, allyId);
          if (resolved) {
            node.outgoingLinks.push({
              targetId: resolved.id,
              targetName: resolved.name,
              type: "deity",
              relationLabel: "Божественный союзник"
            });
          }
        });
      }

      if (Array.isArray(deity.rivalDeityIds)) {
        deity.rivalDeityIds.forEach(rivalId => {
          const resolved = resolveDeity(state, rivalId);
          if (resolved) {
            node.outgoingLinks.push({
              targetId: resolved.id,
              targetName: resolved.name,
              type: "deity",
              relationLabel: "Враг в пантеоне"
            });
          }
        });
      }

      if (deity.commandments && deity.commandments.length > 0) {
        deity.commandments.forEach((cmd, idx) => {
          const cmdId = `cmd_${deityId}_${idx}`;
          const cmdNode: RelationalNode = {
            id: cmdId,
            type: "law",
            name: `Догма: ${cmd.substring(0, 20)}...`,
            categoryLabel: "Божественная Догма",
            description: cmd,
            attributes: { "Божество": deity.name },
            outgoingLinks: [],
            incomingLinks: []
          };
          nodes[cmdId] = cmdNode;
          
          node.outgoingLinks.push({
            targetId: cmdId,
            targetName: cmdNode.name,
            type: "law",
            relationLabel: "Священная заповедь"
          });
        });
      }

      nodes[deityId] = node;
      nodes[worldId].outgoingLinks.push({
        targetId: deityId,
        targetName: deity.name,
        type: "deity",
        relationLabel: "Божество мира"
      });
    });
  }

  // 4.5 Index Eras & Epochs
  if (Array.isArray(state.lore?.eras)) {
    state.lore.eras.forEach((era) => {
      if (!era || !era.name) return;
      const eraId = normalizeEntityId(era.id || era.name, "era");
      const node: RelationalNode = {
        id: eraId,
        type: "era",
        name: era.name,
        categoryLabel: "Историческая Эпоха",
        description: `
${era.description}
${era.theme ? `\n**Дух эпохи**: ${era.theme}` : ""}
${era.majorEventsSummary ? `\n\n### Главные Вехи\n${era.majorEventsSummary}` : ""}
`.trim(),
        attributes: {
          "Порядок": `#${era.order}`,
          "Временные рамки": era.startYear ? (era.endYear ? `${era.startYear} - ${era.endYear} гг.` : `С ${era.startYear} г. (Текущая)`) : "Древняя эпоха",
          "Тема": era.theme || "История"
        },
        outgoingLinks: [],
        incomingLinks: []
      };

      nodes[eraId] = node;
      nodes[worldId].outgoingLinks.push({
        targetId: eraId,
        targetName: era.name,
        type: "era",
        relationLabel: "Хронологическая эпоха"
      });
    });
  }

  // 5. Index Factions
  if (state.lore?.factions) {
    Object.entries(state.lore.factions).forEach(([key, fVal]) => {
      const name = typeof fVal === "string" ? key : fVal.name;
      const factionId = normalizeEntityId(typeof fVal === "object" ? fVal.id || key : key, "faction");
      const desc = typeof fVal === "string" ? fVal : fVal.description;
      const rep = typeof fVal === "string" ? 0 : fVal.reputationWithPlayer;

      const node: RelationalNode = {
        id: factionId,
        type: "faction",
        name,
        categoryLabel: "Фракция / Орден",
        description: `
${desc || "Влиятельная организация данного региона."}
${typeof fVal === "object" && fVal.laws && fVal.laws.length > 0 ? `\n### Законы и Кодексы\n${fVal.laws.map(l => `- ${l}`).join("\n")}` : ""}
`.trim(),
        attributes: {
          "Репутация": `${rep ?? 0} очков`,
          "Мировоззрение": typeof fVal === "object" ? fVal.alignment || "Нейтральное" : "Нейтральное"
        },
        outgoingLinks: [],
        incomingLinks: []
      };

      if (typeof fVal === "object") {
        if (fVal.foundingEraId || fVal.foundingEraName) {
          const resolvedEra = resolveEra(state, fVal.foundingEraId || fVal.foundingEraName);
          if (resolvedEra) {
            node.outgoingLinks.push({
              targetId: resolvedEra.id,
              targetName: resolvedEra.name,
              type: "era",
              relationLabel: "Эпоха основания"
            });
          }
        }

        if (Array.isArray(fVal.allies)) {
          fVal.allies.forEach(ally => {
            const resolved = resolveFaction(state, ally);
            if (resolved) {
              node.outgoingLinks.push({
                targetId: resolved.id,
                targetName: resolved.name,
                type: "faction",
                relationLabel: "Союзная фракция"
              });
            }
          });
        }
        if (Array.isArray(fVal.rivals)) {
          fVal.rivals.forEach(rival => {
            const resolved = resolveFaction(state, rival);
            if (resolved) {
              node.outgoingLinks.push({
                targetId: resolved.id,
                targetName: resolved.name,
                type: "faction",
                relationLabel: "Враждебная фракция"
              });
            }
          });
        }

        if (fVal.laws && fVal.laws.length > 0) {
          fVal.laws.forEach((law, idx) => {
            const lawId = `law_${factionId}_${idx}`;
            const lawNode: RelationalNode = {
              id: lawId,
              type: "law",
              name: `Кодекс: ${law.substring(0, 20)}...`,
              categoryLabel: "Закон / Правило",
              description: law,
              attributes: { "Фракция": name },
              outgoingLinks: [],
              incomingLinks: []
            };
            nodes[lawId] = lawNode;
            
            node.outgoingLinks.push({
              targetId: lawId,
              targetName: lawNode.name,
              type: "law",
              relationLabel: "Свод законов"
            });
          });
        }
      }

      nodes[factionId] = node;

      // Link to issued currencies if any
      if (state.economy?.currencies) {
        const factionObj = typeof fVal === "object" ? fVal : null;
        Object.values(state.economy.currencies).forEach(curr => {
          if (
            curr.issuingFactionId === factionId || 
            (factionObj && curr.issuingFactionId === factionObj.id) || 
            (factionObj && curr.issuingFactionName === factionObj.name)
          ) {
            node.outgoingLinks.push({
              targetId: curr.id,
              targetName: `${curr.name} (${curr.symbol})`,
              type: "currency",
              relationLabel: "Официальная валюта фракции"
            });
          }
        });
      }

      nodes[worldId].outgoingLinks.push({
        targetId: factionId,
        targetName: name,
        type: "faction",
        relationLabel: "Фракция мира"
      });
    });
  }

  // 6. Index Characters (including Player)
  const allChars: Character[] = [
    ...(state.player ? [{ ...state.player, id: state.player.id || "player" }] : []),
    ...Object.values(state.characters || {})
  ];

  allChars.forEach((char) => {
    if (!char || !char.id) return;
    const isPlayer = char.id === (state.player?.id || "player");
    const resolvedRaceLink = resolveRace(state, char.raceId || char.race);
    const resolvedFactionLink = resolveFaction(state, char.factionId || char.faction);
    const resolvedDeityLink = resolveDeity(state, char.patronDeityId);

    const node: RelationalNode = {
      id: char.id,
      type: "character",
      name: char.name || char.id,
      categoryLabel: isPlayer ? "Главный Герой" : "Персонаж (NPC)",
      description: `
${char.description || "Описание отсутствует."}

${char.backstory ? (typeof char.backstory === 'string' ? `### Личная Предыстория\n${char.backstory}\n` : `### Личная Предыстория\n**Происхождение**: ${char.backstory.chapter1_origins}\n**Поворотный момент**: ${char.backstory.chapter2_turningPoint}\n**Текущие мотивы**: ${char.backstory.chapter3_currentMotives}\n`) : ""}
${char.shortTermGoal ? `### Краткосрочная Цель\n${char.shortTermGoal}\n` : ""}
${char.longTermGoal ? `### Долгосрочная Амбиция\n${char.longTermGoal}\n` : ""}
${char.secrets && char.secrets.length > 0 ? `### Секреты\n${char.secrets.map(s => `- ${s}`).join("\n")}\n` : ""}
${char.dialogueStyle ? `### Стиль Речи и Поведение\n${char.dialogueStyle}\n` : ""}
`.trim(),
      attributes: {
        "Раса": resolvedRaceLink?.name || char.race || "Человек",
        "Архетип": char.personalityArchetype || char.archetype || "Искатель приключений",
        "Отношение": isPlayer ? "Главный герой" : (char.relationshipStatus || "Нейтральный"),
        "Стиль речи": char.dialogueStyle || "Стандартный"
      },
      outgoingLinks: [],
      incomingLinks: []
    };

    // Location link
    if (char.locationId && state.locations[char.locationId]) {
      node.outgoingLinks.push({
        targetId: char.locationId,
        targetName: state.locations[char.locationId].name,
        type: "location",
        relationLabel: "Текущее местонахождение"
      });
    }

    // Canonical Race link
    if (resolvedRaceLink) {
      node.outgoingLinks.push({
        targetId: resolvedRaceLink.id,
        targetName: resolvedRaceLink.name,
        type: "race",
        relationLabel: "Расовая принадлежность"
      });
    }

    // Sub-Race Link
    if (char.subRaceId) {
      node.outgoingLinks.push({
        targetId: char.subRaceId,
        targetName: char.subRaceId,
        type: "race",
        relationLabel: "Подвид расы"
      });
    }

    // Patron Deity Link
    if (resolvedDeityLink) {
      node.outgoingLinks.push({
        targetId: resolvedDeityLink.id,
        targetName: resolvedDeityLink.name,
        type: "deity",
        relationLabel: "Почитаемое божество"
      });
    }

    // Faction link
    if (resolvedFactionLink) {
      node.outgoingLinks.push({
        targetId: resolvedFactionLink.id,
        targetName: resolvedFactionLink.name,
        type: "faction",
        relationLabel: "Принадлежит к фракции"
      });
    }

    // Equipment links
    if (char.equipment) {
      Object.entries(char.equipment).forEach(([slot, itemVal]) => {
        if (!itemVal) return;
        const itemId = typeof itemVal === "object" ? itemVal.id : itemVal;
        const itemName = typeof itemVal === "object" ? itemVal.name : (state.items?.[itemId]?.name || itemId);
        const normItemId = normalizeEntityId(itemId, "item");
        node.outgoingLinks.push({
          targetId: normItemId,
          targetName: itemName,
          type: "item",
          relationLabel: `Экипирован в слот: ${slot}`
        });
      });
    }

    nodes[char.id] = node;
  });

  // 6.5 Process NPC Relationships
  if (state.lore?.npcRelationships) {
    state.lore.npcRelationships.forEach(rel => {
      const n1 = nodes[rel.npc1Id];
      const n2 = nodes[rel.npc2Id];
      
      if (n1 && n2) {
        n1.outgoingLinks.push({
          targetId: rel.npc2Id,
          targetName: n2.name,
          type: "character",
          relationLabel: `${rel.relationship} (${rel.trustScore}/100)`
        });
        n2.outgoingLinks.push({
          targetId: rel.npc1Id,
          targetName: n1.name,
          type: "character",
          relationLabel: `${rel.relationship} (${rel.trustScore}/100)`
        });
      }
    });
  }

  // 7. Index Items
  Object.values(state.items || {}).forEach((item) => {
    if (!item || !item.id) return;
    const itemId = normalizeEntityId(item.id, "item");
    const node: RelationalNode = {
      id: itemId,
      type: "item",
      name: item.name || item.id,
      categoryLabel: "Предмет / Артефакт",
      description: `
${item.description || "Предмет экипировки или инвентаря."}

${item.lore ? `### История и происхождение\n${item.lore}\n` : ""}
`.trim(),
      attributes: {
        "Тип": item.type || "misc",
        "Слот": item.equipSlot || item.slot || "—",
        "Ценность": `${item.value && item.value > 0 ? item.value : 10} монет`
      },
      outgoingLinks: [],
      incomingLinks: []
    };

    if (item.ownerId && nodes[item.ownerId]) {
      node.outgoingLinks.push({
        targetId: item.ownerId,
        targetName: nodes[item.ownerId].name,
        type: "character",
        relationLabel: "Владелец предмета"
      });
    }

    if (item.locationId && nodes[item.locationId]) {
      node.outgoingLinks.push({
        targetId: item.locationId,
        targetName: nodes[item.locationId].name,
        type: "location",
        relationLabel: "Находится в локации"
      });
    }

    // Patron deity of artifact/relic
    if ((item as any).patronDeityId || (item as any).deityId) {
      const resolvedDeity = resolveDeity(state, (item as any).patronDeityId || (item as any).deityId);
      if (resolvedDeity) {
        node.outgoingLinks.push({
          targetId: resolvedDeity.id,
          targetName: resolvedDeity.name,
          type: "deity",
          relationLabel: "Священный артефакт божества"
        });
      }
    }

    // Faction forging / allegiance
    if ((item as any).factionId || (item as any).faction) {
      const resolvedFaction = resolveFaction(state, (item as any).factionId || (item as any).faction);
      if (resolvedFaction) {
        node.outgoingLinks.push({
          targetId: resolvedFaction.id,
          targetName: resolvedFaction.name,
          type: "faction",
          relationLabel: "Артефакт фракции"
        });
      }
    }

    // Era origin of relic
    if ((item as any).eraId || (item as any).era) {
      const resolvedEra = resolveEra(state, (item as any).eraId || (item as any).era);
      if (resolvedEra) {
        node.outgoingLinks.push({
          targetId: resolvedEra.id,
          targetName: resolvedEra.name,
          type: "era",
          relationLabel: "Реликвия эпохи"
        });
      }
    }

    nodes[itemId] = node;
  });

  // 8. Index Quests
  if (Array.isArray(state.lore?.quests)) {
    state.lore.quests.forEach((quest) => {
      if (!quest || !quest.id) return;
      const questId = normalizeEntityId(quest.id, "quest");
      const node: RelationalNode = {
        id: questId,
        type: "quest",
        name: quest.title || quest.id,
        categoryLabel: quest.type === "main" ? "Основной Квест" : "Побочное Задание",
        description: quest.description || "Инструкции квеста.",
        attributes: {
          "Тип": quest.type === "main" ? "Основной сюжет" : "Побочное",
          "Статус": quest.status === "completed" ? "Завершено" : "Активно",
          "Награда": quest.reward || "Опыт и признание"
        },
        outgoingLinks: [],
        incomingLinks: []
      };

      if (quest.giverId && nodes[quest.giverId]) {
        node.outgoingLinks.push({
          targetId: quest.giverId,
          targetName: nodes[quest.giverId].name,
          type: "character",
          relationLabel: "Квестодатель"
        });
      }

      if (quest.locationId && nodes[quest.locationId]) {
        node.outgoingLinks.push({
          targetId: quest.locationId,
          targetName: nodes[quest.locationId].name,
          type: "location",
          relationLabel: "Локация задания"
        });
      }

      if (quest.targetNpcId && nodes[quest.targetNpcId]) {
        node.outgoingLinks.push({
          targetId: quest.targetNpcId,
          targetName: nodes[quest.targetNpcId].name,
          type: "character",
          relationLabel: "Цель задания (NPC)"
        });
      }

      if (quest.targetItemId) {
        const cleanItemId = normalizeEntityId(quest.targetItemId, "item");
        if (nodes[cleanItemId]) {
          node.outgoingLinks.push({
            targetId: cleanItemId,
            targetName: nodes[cleanItemId].name,
            type: "item",
            relationLabel: "Целевой предмет"
          });
        }
      }

      if (quest.factionId) {
        const resolved = resolveFaction(state, quest.factionId);
        if (resolved && nodes[resolved.id]) {
          node.outgoingLinks.push({
            targetId: resolved.id,
            targetName: resolved.name,
            type: "faction",
            relationLabel: "Связанная фракция"
          });
        }
      }

      nodes[questId] = node;
    });
  }

  // 8.5 Index Timeline History Events
  if (Array.isArray(state.lore?.timelineEvents)) {
    state.lore.timelineEvents.forEach((event, idx) => {
      if (!event) return;
      const eventId = event.id || `timeline_event_${event.year}_${idx}`;
      const node: RelationalNode = {
        id: eventId,
        type: "glossary",
        name: event.title || `Событие ${event.year} года`,
        categoryLabel: "Летопись / Событие",
        description: `**${event.year} год ${event.era ? `(${event.era})` : ''}**: ${event.description}`,
        attributes: {
          "Год": `${event.year} г.`,
          "Эра": event.era || "Древняя эпоха"
        },
        outgoingLinks: [],
        incomingLinks: []
      };

      if (event.locationId && nodes[event.locationId]) {
        node.outgoingLinks.push({
          targetId: event.locationId,
          targetName: nodes[event.locationId].name,
          type: "location",
          relationLabel: "Место исторического события"
        });
      }

      if (event.eraId || event.era) {
        const resolvedEra = resolveEra(state, event.eraId || event.era);
        if (resolvedEra) {
          node.outgoingLinks.push({
            targetId: resolvedEra.id,
            targetName: resolvedEra.name,
            type: "era",
            relationLabel: "Эпоха события"
          });
        }
      }

      if (Array.isArray(event.participants)) {
        event.participants.forEach(pId => {
          if (nodes[pId]) {
            node.outgoingLinks.push({
              targetId: pId,
              targetName: nodes[pId].name,
              type: nodes[pId].type,
              relationLabel: "Участник события"
            });
          }
        });
      }

      nodes[eventId] = node;
      nodes[worldId].outgoingLinks.push({
        targetId: eventId,
        targetName: node.name,
        type: "glossary",
        relationLabel: "Историческое событие"
      });
    });
  }

  // 9. Index Glossary Lore Terms
  if (state.lore?.glossary) {
    Object.entries(state.lore.glossary).forEach(([term, def]) => {
      if (!term || !term.trim()) return;
      const termId = `glossary_${term.trim()}`;
      const description = def || "Описание термина лора отсутствует.";

      const node: RelationalNode = {
        id: termId,
        type: "glossary",
        name: term.trim(),
        categoryLabel: "Термин Лора",
        description: description,
        attributes: {},
        outgoingLinks: [],
        incomingLinks: []
      };

      nodes[termId] = node;
    });
  }

  // 9.5 Index Economy (Currencies, Shops, Commodities)
  if (state.economy) {
    // Index Currencies
    Object.values(state.economy.currencies || {}).forEach((curr) => {
      if (!curr || !curr.id) return;
      const currId = curr.id;
      const node: RelationalNode = {
        id: currId,
        type: "currency",
        name: `${curr.name} (${curr.symbol})`,
        categoryLabel: "Валюта",
        description: curr.description || "Денежная единица мира.",
        attributes: {
          "Символ": curr.symbol,
          "Код": curr.code,
          "Базовый курс к RSU": curr.baseRate,
          "Тип": curr.isPrimary ? "Основная государственная валюта" : "Региональная / Торговая валюта",
          "Фракция-эмитент": curr.issuingFactionName || "Государство"
        },
        outgoingLinks: [],
        incomingLinks: []
      };

      if (curr.issuingFactionId && nodes[curr.issuingFactionId]) {
        node.outgoingLinks.push({
          targetId: curr.issuingFactionId,
          targetName: nodes[curr.issuingFactionId].name,
          type: "faction",
          relationLabel: "Эмитент валюты"
        });
      }

      nodes[currId] = node;
    });

    // Index Shops
    Object.values(state.economy.shops || {}).forEach((shop) => {
      if (!shop || !shop.id) return;
      const shopId = shop.id;
      const node: RelationalNode = {
        id: shopId,
        type: "shop",
        name: shop.name,
        categoryLabel: shop.type === "bank" ? "Банкирский Дом" : "Торговая Лавка",
        description: shop.description || "Торговое предприятие.",
        attributes: {
          "Владелец": shop.ownerName,
          "Тип": shop.type,
          "Сложность торга (DC)": shop.haggleDifficulty || 13,
          "Товаров в наличии": shop.inventory?.length || 0
        },
        outgoingLinks: [],
        incomingLinks: []
      };

      if (shop.locationId && nodes[shop.locationId]) {
        node.outgoingLinks.push({
          targetId: shop.locationId,
          targetName: nodes[shop.locationId].name,
          type: "location",
          relationLabel: "Расположение лавки"
        });
      }

      if (shop.ownerCharacterId && nodes[shop.ownerCharacterId]) {
        node.outgoingLinks.push({
          targetId: shop.ownerCharacterId,
          targetName: nodes[shop.ownerCharacterId].name,
          type: "character",
          relationLabel: "Владелец лавки"
        });
      }

      if (shop.primaryCurrencyId && nodes[shop.primaryCurrencyId]) {
        node.outgoingLinks.push({
          targetId: shop.primaryCurrencyId,
          targetName: nodes[shop.primaryCurrencyId].name,
          type: "currency",
          relationLabel: "Основная валюта расчётов"
        });
      }

      nodes[shopId] = node;
    });

    // Index Commodities
    Object.values(state.economy.standardCommodities || {}).forEach((comm) => {
      if (!comm || !comm.id) return;
      const commId = comm.id;
      const node: RelationalNode = {
        id: commId,
        type: "commodity",
        name: comm.name,
        categoryLabel: "Рыночный Товар",
        description: comm.description || "Эталонный товар потребительской корзины.",
        attributes: {
          "Категория": comm.category,
          "Эталонная цена (RSU)": comm.standardPriceRSU
        },
        outgoingLinks: [],
        incomingLinks: []
      };

      nodes[commId] = node;
    });
  }

  // 10. COMPUTE BIDIRECTIONAL BACKLINKS & TEXTUAL CROSS-REFERENCES
  const nodeNameList = Object.values(nodes).map(n => ({
    id: n.id,
    name: n.name,
    type: n.type
  })).sort((a, b) => b.name.length - a.name.length);

  Object.values(nodes).forEach((sourceNode) => {
    const sourceText = `${sourceNode.name} ${sourceNode.description} ${JSON.stringify(sourceNode.attributes)}`.toLowerCase();

    nodeNameList.forEach((target) => {
      if (target.id === sourceNode.id || target.name.length < 3) return;
      const lowerTargetName = target.name.toLowerCase();

      if (sourceText.includes(lowerTargetName)) {
        const alreadyHasOutgoing = sourceNode.outgoingLinks.some(l => l.targetId === target.id);
        if (!alreadyHasOutgoing) {
          sourceNode.outgoingLinks.push({
            targetId: target.id,
            targetName: target.name,
            type: target.type,
            relationLabel: "Упоминается в тексте"
          });
        }
      }
    });
  });

  // Populate incomingLinks (Obsidian Backlinks) from all outgoingLinks
  Object.values(nodes).forEach((sourceNode) => {
    sourceNode.outgoingLinks.forEach((link) => {
      const targetNode = nodes[link.targetId];
      if (targetNode) {
        const alreadyHasIncoming = targetNode.incomingLinks.some(l => l.sourceId === sourceNode.id);
        if (!alreadyHasIncoming) {
          targetNode.incomingLinks.push({
            sourceId: sourceNode.id,
            sourceName: sourceNode.name,
            type: sourceNode.type,
            relationLabel: link.relationLabel
          });
        }
        edges.push({
          source: sourceNode.id,
          target: link.targetId,
          label: link.relationLabel
        });
      }
    });
  });

  return { nodes, edges };
}

/**
 * Searches the relational database by name or entity ID.
 */
export function queryRelationalNode(state: GameState, query: string): RelationalNode | null {
  const graph = buildRelationalGraph(state);
  if (graph.nodes[query]) return graph.nodes[query];

  const lower = query.toLowerCase().trim();
  const match = Object.values(graph.nodes).find(
    n => n.name.toLowerCase() === lower || n.id.toLowerCase() === lower
  );

  return match || null;
}

/**
 * STRICT SEPARATION GUARANTEE:
 * Ensures location names NEVER match or collide with character names/NPC titles.
 * Automatically renames locations that are incorrectly named after NPCs (e.g. "Браган" -> "Кузница «Браган»").
 * Also links commercial establishments (blacksmith, alchemy, bank, tavern, shops) to owner NPCs and vice-versa.
 */
export function ensureLocationNpcNameSeparation(
  locations: Record<string, Location>,
  characters: Record<string, Character>,
  isRussian: boolean = true
): { locations: Record<string, Location>; characters: Record<string, Character> } {
  if (!locations || typeof locations !== "object" || !characters || typeof characters !== "object") {
    return { locations: locations || {}, characters: characters || {} };
  }

  const updatedLocations = { ...locations };
  const updatedCharacters = { ...characters };

  // Collect all NPC names (lowercase)
  const npcNameMap = new Map<string, { charId: string; charName: string; occupation?: string; role?: string }>();
  Object.values(updatedCharacters).forEach(char => {
    if (!char || !char.name) return;
    const cleanName = char.name.trim();
    if (cleanName.length > 1) {
      npcNameMap.set(cleanName.toLowerCase(), {
        charId: char.id,
        charName: cleanName,
        occupation: char.occupation || char.role,
        role: char.role
      });
    }
  });

  // Check every location
  Object.keys(updatedLocations).forEach(locId => {
    const loc = updatedLocations[locId];
    if (!loc || !loc.name) return;

    const locNameTrimmed = loc.name.trim();
    const locNameLower = locNameTrimmed.toLowerCase();

    // Check if location name is equal to an NPC's name or purely an NPC title like "Кузнец Торбин"
    let matchingNpc = npcNameMap.get(locNameLower);

    if (!matchingNpc) {
      for (const [npcLower, npcData] of npcNameMap.entries()) {
        if (
          locNameLower === npcLower ||
          locNameLower === `кузнец ${npcLower}` ||
          locNameLower === `торговец ${npcLower}` ||
          locNameLower === `банкир ${npcLower}` ||
          locNameLower === `травник ${npcLower}` ||
          locNameLower === `алхимик ${npcLower}` ||
          locNameLower === `трактирщик ${npcLower}`
        ) {
          matchingNpc = npcData;
          break;
        }
      }
    }

    if (matchingNpc) {
      // FIX NAME COLLISION! Convert location name into a proper establishment/place title!
      const occ = (matchingNpc.occupation || matchingNpc.role || "").toLowerCase();
      let prefix = "Лавка";
      if (occ.includes("кузнец") || occ.includes("коваль") || locNameLower.includes("кузнец")) {
        prefix = "Кузница";
      } else if (occ.includes("банк") || occ.includes("меняла") || locNameLower.includes("банкир")) {
        prefix = "Банковский дом";
      } else if (occ.includes("алхимик") || occ.includes("травник") || locNameLower.includes("травник")) {
        prefix = "Алхимическая лавка";
      } else if (occ.includes("трактир") || occ.includes("таверна") || occ.includes("повар")) {
        prefix = "Таверна";
      } else {
        prefix = "Торговая лавка";
      }

      const newLocName = `${prefix} «${matchingNpc.charName}»`;
      console.warn(`⚠️ [LOCATION-NPC NAME SEPARATION FIX] Location "${loc.name}" collided with NPC "${matchingNpc.charName}". Renaming location to "${newLocName}".`);
      
      updatedLocations[locId] = {
        ...loc,
        name: newLocName,
        isCommercialEstablishment: true,
        ownerCharacterId: matchingNpc.charId
      };

      // Also update character link
      const charObj = updatedCharacters[matchingNpc.charId];
      if (charObj) {
        updatedCharacters[matchingNpc.charId] = {
          ...charObj,
          shopLocationId: locId,
          locationId: locId,
          isStreetVendor: false
        };
      }
    }
  });

  return { locations: updatedLocations, characters: updatedCharacters };
}

/**
 * Sanitizes suggested actions to guarantee:
 * 1. "Направиться в / Перейти в" ONLY targets Location names, NOT NPC personal names.
 * 2. If an action suggests approaching an NPC on the street/current location, it uses "Подойти к / Заговорить с [NPC]", NOT "Направиться к [NPC]".
 */
export function sanitizeSuggestedActions(
  actions: string[],
  locations: Record<string, Location>,
  characters: Record<string, Character>
): string[] {
  if (!Array.isArray(actions) || actions.length === 0) return [];

  const locNames = Object.values(locations || {}).map(l => ({ id: l.id, name: l.name, lower: l.name.toLowerCase() }));
  const charNames = Object.values(characters || {}).map(c => ({ id: c.id, name: c.name, lower: c.name.toLowerCase(), shopLocId: c.shopLocationId }));

  return actions.map(act => {
    if (!act || typeof act !== "string") return act;

    let cleanAct = act.trim();

    // Check if phrase starts with "Направиться к" or "Перейти к" followed by an NPC name
    const travelNpcMatch = cleanAct.match(/^(направиться|перейти|пойти|отправиться)\s+к\s+([^,.]+)/i);
    if (travelNpcMatch) {
      const verb = travelNpcMatch[1];
      const targetName = travelNpcMatch[2].trim().toLowerCase();

      // Find matching NPC
      const matchedChar = charNames.find(c => c.lower === targetName || targetName.includes(c.lower));
      if (matchedChar) {
        // Check if NPC has an establishment location
        const shopLoc = matchedChar.shopLocId ? locations[matchedChar.shopLocId] : null;
        if (shopLoc) {
          const newAct = `Направиться в ${shopLoc.name}`;
          console.warn(`⚠️ [ACTION REWRITE] Rewrote travel action "${act}" -> "${newAct}" (targeting establishment location instead of NPC name).`);
          return newAct;
        } else {
          // If NPC is on current street/location, rewrite as interaction "Подойти к..."
          const newAct = `Подойти к ${matchedChar.name}`;
          console.warn(`⚠️ [ACTION REWRITE] Rewrote travel action "${act}" -> "${newAct}" (changing 'travel to' into 'approach' NPC).`);
          return newAct;
        }
      }
    }

    return cleanAct;
  });
}


