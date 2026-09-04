import { Character, StatusEffect, StatusCategory, StatusEffectRestrictions, Item } from "../types/game";
import { logger } from "../utils/logger";

/**
 * Registry of Standard Preset Status Effects.
 * Defines concrete restrictions, categories, and behavioral rules.
 */
export const PRESET_STATUS_EFFECTS: Record<string, StatusEffect> = {
  gagged: {
    id: "gagged",
    name: "Кляп во рту",
    category: "speech",
    description: "В рот вставлен плотный кляп. Любые попытки заговорить превращаются в глухое мычание (Ммм! Мпф!).",
    icon: "🤐",
    severity: "moderate",
    durationTurns: -1,
    restrictions: {
      canSpeak: false,
      speechMuffleType: "gagged"
    }
  },
  blindfolded: {
    id: "blindfolded",
    name: "Завязанные глаза",
    category: "sensory",
    description: "Глаза плотно завязаны повязкой. Персонаж ничего не видит и ориентируется только на слух и осязание.",
    icon: "🙈",
    severity: "moderate",
    durationTurns: -1,
    restrictions: {
      canSee: false
    }
  },
  deafened: {
    id: "deafened",
    name: "Заткнуты уши / Глухота",
    category: "sensory",
    description: "Персонаж ничего не слышит. Обращенные к нему слова остаются без ответа, реагирует только на прикосновения и движения.",
    icon: "🙉",
    severity: "moderate",
    durationTurns: -1,
    restrictions: {
      canHear: false
    }
  },
  bound_hands: {
    id: "bound_hands",
    name: "Связанные руки",
    category: "action",
    description: "Руки крепко связаны веревкой или цепями. Персонаж не может использовать оружие, предметы или жестикулировать.",
    icon: "⛓️",
    severity: "severe",
    durationTurns: -1,
    restrictions: {
      canUseHands: false
    }
  },
  poisoned: {
    id: "poisoned",
    name: "Отравление",
    category: "ailment",
    description: "В крови циркулирует яд. Персонаж испытывает озноб и тошноту, теряя 5 HP каждый ход.",
    icon: "🧪",
    severity: "moderate",
    durationTurns: 5,
    restrictions: {
      statModifiers: { hpPerTurn: -5 }
    }
  },
  severe_headache: {
    id: "severe_headache",
    name: "Сильная головная боль",
    category: "ailment",
    description: "Мучительная пульсирующая боль в висках. Раздражают громкие звуки, внимание рассеяно.",
    icon: "🤕",
    severity: "minor",
    durationTurns: 3,
    restrictions: {
      statModifiers: { concentration: -3 }
    }
  },
  panicked: {
    id: "panicked",
    name: "Паника",
    category: "psychological",
    description: "Охвачен диким страхом. Действия хаотичны, персонаж пытается сбежать или спрятаться.",
    icon: "😱",
    severity: "moderate",
    durationTurns: 3,
    restrictions: {
      statModifiers: { morale: -5 }
    }
  },
  unconscious: {
    id: "unconscious",
    name: "Без сознания",
    category: "action",
    description: "Персонаж без сознания. Ничего не слышит, не видит, не может говорить и двигаться.",
    icon: "💤",
    severity: "severe",
    durationTurns: -1,
    restrictions: {
      canSee: false,
      canHear: false,
      canSpeak: false,
      canMove: false,
      canUseHands: false
    }
  },
  bleeding: {
    id: "bleeding",
    name: "Кровотечение",
    category: "ailment",
    description: "Открытая рана источает кровь. Теряет 3 HP каждый ход.",
    icon: "🩸",
    severity: "moderate",
    durationTurns: 4,
    restrictions: {
      statModifiers: { hpPerTurn: -3 }
    }
  },
  paralyzed: {
    id: "paralyzed",
    name: "Паралич",
    category: "action",
    description: "Тело сковано параличом. Мышцы не слушаются.",
    icon: "⚡",
    severity: "severe",
    durationTurns: 2,
    restrictions: {
      canMove: false,
      canUseHands: false
    }
  }
};

/**
 * Standard preset equipment templates with relational stat modifiers and status effects.
 */
export const PRESET_EQUIPMENT_TEMPLATES: Record<string, Partial<Item>> = {
  knight_plate_armor: {
    name: "Рыцарский латный доспех",
    type: "armor",
    equipSlot: "chest",
    description: "Тяжелая кованая броня из стальных пластин. Обеспечивает колоссальную защиту, но снижает ловкость.",
    statModifiers: { armor: 15, agility: -3 },
    value: 350
  },
  steel_handcuffs: {
    name: "Тяжелые стальные кандалы",
    type: "tool",
    equipSlot: "accessory",
    description: "Массивные закованные кандалы. Надежно сковывают руки и ограничивают любые манипуляции.",
    statModifiers: { agility: -4 },
    statusEffectsProvided: [PRESET_STATUS_EFFECTS.bound_hands],
    value: 50
  },
  leather_gag: {
    name: "Кожаный ремневой кляп",
    type: "tool",
    equipSlot: "head",
    description: "Плотный кожаный кляп на пряжке. Не позволяет произносить разборчивые слова.",
    statusEffectsProvided: [PRESET_STATUS_EFFECTS.gagged],
    value: 20
  },
  silk_blindfold: {
    name: "Шелковая повязка на глаза",
    type: "tool",
    equipSlot: "head",
    description: "Непросвечивающая ткань, закрывающая глаза. Полностью лишает визуального обзора.",
    statusEffectsProvided: [PRESET_STATUS_EFFECTS.blindfolded],
    value: 15
  },
  wax_earplugs: {
    name: "Восковые беруши тишины",
    type: "tool",
    equipSlot: "head",
    description: "Плотный состав из пчелиного воска, блокирующий внешние звуки.",
    statusEffectsProvided: [PRESET_STATUS_EFFECTS.deafened],
    value: 10
  }
};

/**
 * Normalizes a raw string or StatusEffect object into a complete, structured StatusEffect.
 * Automatically maps legacy Russian status names to standard presets with restriction rules.
 */
export function normalizeStatusEffect(input: string | Partial<StatusEffect>): StatusEffect {
  const isObject = typeof input === "object" && input !== null;
  const name = isObject ? (input.name || "") : String(input).trim();
  const id = isObject ? (input.id || "") : "";

  const searchStr = name.toLowerCase();

  // Match against preset IDs or name keywords
  if (id === "gagged" || searchStr === "gagged" || searchStr.includes("кляп") || searchStr.includes("заткнут рот") || searchStr.includes("не может говорить")) {
    return { ...PRESET_STATUS_EFFECTS.gagged };
  }
  if (id === "blindfolded" || searchStr === "blindfolded" || searchStr.includes("завязанные глаза") || searchStr.includes("ослеплен") || searchStr.includes("слепой") || searchStr.includes("повязка на глазах")) {
    return { ...PRESET_STATUS_EFFECTS.blindfolded };
  }
  if (id === "deafened" || searchStr === "deafened" || searchStr.includes("заткнуты уши") || searchStr.includes("глух") || searchStr.includes("заложить уши") || searchStr.includes("не слышит")) {
    return { ...PRESET_STATUS_EFFECTS.deafened };
  }
  if (id === "bound_hands" || searchStr === "bound_hands" || searchStr.includes("связанные руки") || searchStr.includes("связан") || searchStr.includes("в наручниках") || searchStr.includes("связаны руки")) {
    return { ...PRESET_STATUS_EFFECTS.bound_hands };
  }
  if (id === "poisoned" || searchStr === "poisoned" || searchStr.includes("отравлен") || searchStr.includes("яды") || searchStr.includes("токсин")) {
    return { ...PRESET_STATUS_EFFECTS.poisoned };
  }
  if (id === "severe_headache" || searchStr === "severe_headache" || searchStr.includes("головная боль") || searchStr.includes("мигрень") || searchStr.includes("контужен")) {
    return { ...PRESET_STATUS_EFFECTS.severe_headache };
  }
  if (id === "panicked" || searchStr === "panicked" || searchStr.includes("паника") || searchStr.includes("испуган") || searchStr.includes("в страхе")) {
    return { ...PRESET_STATUS_EFFECTS.panicked };
  }
  if (id === "unconscious" || searchStr === "unconscious" || searchStr.includes("без сознания") || searchStr.includes("обморок") || searchStr.includes("спит")) {
    return { ...PRESET_STATUS_EFFECTS.unconscious };
  }
  if (id === "bleeding" || searchStr === "bleeding" || searchStr.includes("кровотечение") || searchStr.includes("исходит кровью")) {
    return { ...PRESET_STATUS_EFFECTS.bleeding };
  }
  if (id === "paralyzed" || searchStr === "paralyzed" || searchStr.includes("паралич") || searchStr.includes("обездвижен")) {
    return { ...PRESET_STATUS_EFFECTS.paralyzed };
  }

  // If it's a valid object that has both id and name, keep its specific properties
  if (isObject && id && name) {
    return {
      id,
      name,
      category: input.category || "ailment",
      description: input.description || "",
      icon: input.icon || "✨",
      severity: input.severity || "minor",
      durationTurns: typeof input.durationTurns === "number" ? input.durationTurns : -1,
      restrictions: input.restrictions || {}
    };
  }

  // Fallback for custom statuses - generate a stable ID based on lowercased alphanumeric/cyrillic slug
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9а-яё]/gi, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
  const stableId = id || `custom_${slug || "unknown"}`;

  return {
    id: stableId,
    name: name,
    category: isObject ? (input.category || "ailment") : "ailment",
    description: isObject ? (input.description || `Состояние: ${name}`) : `Состояние: ${name}`,
    icon: isObject ? (input.icon || "✨") : "✨",
    severity: isObject ? (input.severity || "minor") : "minor",
    durationTurns: isObject && typeof input.durationTurns === "number" ? input.durationTurns : -1,
    restrictions: isObject ? (input.restrictions || {}) : {}
  };
}

/**
 * Returns all equipped items for a character from relational items record.
 */
export function getCharacterEquippedItems(character: Character, itemsRecord?: Record<string, Item>): Item[] {
  if (!itemsRecord) return [];
  const equipped: Item[] = [];
  const addedIds = new Set<string>();

  // 1. Check equipment slot references
  if (character.equipment) {
    const slots = Object.values(character.equipment).filter(Boolean) as string[];
    for (const itemId of slots) {
      if (itemsRecord[itemId] && !addedIds.has(itemId)) {
        equipped.push(itemsRecord[itemId]);
        addedIds.add(itemId);
      }
    }
  }

  // 2. Check items in relational database assigned to character with isEquipped flag
  for (const item of Object.values(itemsRecord)) {
    if (item && item.ownerId === character.id && item.isEquipped && !addedIds.has(item.id)) {
      equipped.push(item);
      addedIds.add(item.id);
    }
  }

  return equipped;
}

/**
 * Extracts status effects provided by all equipped items on a character.
 */
export function getCharacterEquipmentStatusEffects(character: Character, itemsRecord?: Record<string, Item>): StatusEffect[] {
  const equippedItems = getCharacterEquippedItems(character, itemsRecord);
  const effects: StatusEffect[] = [];

  for (const item of equippedItems) {
    if (Array.isArray(item.statusEffectsProvided)) {
      for (const prov of item.statusEffectsProvided) {
        const norm = normalizeStatusEffect(prov);
        effects.push({
          ...norm,
          id: `item_eff_${item.id}_${norm.id}`,
          description: `${norm.description || norm.name} (источник: ${item.name})`
        });
      }
    }
  }

  return effects;
}

/**
 * Returns all active structured status effects for a character (combining direct status effects + equipment effects).
 */
export function getCharacterActiveStatusEffects(character: Character, itemsRecord?: Record<string, Item>): StatusEffect[] {
  const map = new Map<string, StatusEffect>();

  // 1. Process direct structured statusEffects if present
  if (Array.isArray(character.statusEffects)) {
    for (const eff of character.statusEffects) {
      if (eff && eff.name) {
        const norm = normalizeStatusEffect(eff);
        map.set(norm.id, norm);
      }
    }
  }

  // 2. Process legacy string statuses
  if (Array.isArray(character.statuses)) {
    for (const rawStatus of character.statuses) {
      if (typeof rawStatus === "string" && rawStatus.trim().length > 0) {
        const norm = normalizeStatusEffect(rawStatus);
        if (!map.has(norm.id)) {
          map.set(norm.id, norm);
        }
      }
    }
  }

  // 3. Process status effects granted by equipped items
  if (itemsRecord) {
    const equipEffects = getCharacterEquipmentStatusEffects(character, itemsRecord);
    for (const eff of equipEffects) {
      if (!map.has(eff.id)) {
        map.set(eff.id, eff);
      }
    }
  }

  return Array.from(map.values());
}

/**
 * Computes character's total stats combined with status effect modifiers and equipped item statModifiers.
 */
export function getCharacterTotalStats(character: Character, itemsRecord?: Record<string, Item>): Record<string, number> {
  const totalStats: Record<string, number> = { ...(character.stats || { hp: 100, maxHp: 100 }) };

  // 1. Add item stat modifiers
  const equippedItems = getCharacterEquippedItems(character, itemsRecord);
  for (const item of equippedItems) {
    if (item.statModifiers) {
      for (const [stat, val] of Object.entries(item.statModifiers)) {
        if (typeof val === "number") {
          totalStats[stat] = (totalStats[stat] || 0) + val;
        }
      }
    }
  }

  // 2. Add status effect stat modifiers
  const restrictions = checkCharacterRestrictions(character, itemsRecord);
  if (restrictions.statModifiers) {
    for (const [stat, val] of Object.entries(restrictions.statModifiers)) {
      if (typeof val === "number") {
        totalStats[stat] = (totalStats[stat] || 0) + val;
      }
    }
  }

  return totalStats;
}

/**
 * Checks if a character has specific physical/sensory restrictions considering direct statuses and equipped items.
 */
export function checkCharacterRestrictions(character: Character, itemsRecord?: Record<string, Item>): Required<StatusEffectRestrictions> {
  const effects = getCharacterActiveStatusEffects(character, itemsRecord);
  
  let canSee = true;
  let canHear = true;
  let canSpeak = true;
  let canUseHands = true;
  let canMove = true;
  let speechMuffleType: "gagged" | "slurred" | "groan" | "whisper" | undefined = undefined;
  const statModifiers: Record<string, number> = {};

  for (const eff of effects) {
    if (eff.restrictions) {
      if (eff.restrictions.canSee === false) canSee = false;
      if (eff.restrictions.canHear === false) canHear = false;
      if (eff.restrictions.canSpeak === false) canSpeak = false;
      if (eff.restrictions.canUseHands === false) canUseHands = false;
      if (eff.restrictions.canMove === false) canMove = false;
      if (eff.restrictions.speechMuffleType) speechMuffleType = eff.restrictions.speechMuffleType;
      
      if (eff.restrictions.statModifiers) {
        for (const [stat, val] of Object.entries(eff.restrictions.statModifiers)) {
          statModifiers[stat] = (statModifiers[stat] || 0) + val;
        }
      }
    }
  }

  return {
    canSee,
    canHear,
    canSpeak,
    canUseHands,
    canMove,
    speechMuffleType: speechMuffleType || "gagged",
    statModifiers
  };
}

/**
 * Convenient semantic alias for checkCharacterRestrictions.
 */
export const getCharacterRestrictions = checkCharacterRestrictions;

/**
 * Muffles spoken dialogue when gagged/muted into phonetically realistic muffled sounds, groans, or stutters.
 * Preserves punctuation, exclamation marks, and question marks for dramatic expressiveness!
 */
export function muffleSpeech(rawText: string, muffleType: string = "gagged"): string {
  if (!rawText || typeof rawText !== "string") return "Ммм... Мпф!";

  const muffledVariations = [
    "Ммм", "Мпф", "Мммм", "Мпф-ммм", "Ммм-гхм", "Гхмм", "М-мпф", "Ммм-мпф"
  ];

  // Function to muffle a single word preserving capitalization and length
  const muffleWord = (word: string, index: number): string => {
    const isCapitalized = word[0] === word[0].toUpperCase() && word[0] !== word[0].toLowerCase();
    const len = word.length;
    let chosen: string;

    if (len <= 2) {
      chosen = "мм";
    } else if (len <= 4) {
      chosen = "мпф";
    } else if (len <= 7) {
      chosen = index % 2 === 0 ? "мммм" : "мм-гхм";
    } else {
      chosen = index % 2 === 0 ? "мпф-гхмм" : "ммм-мпф";
    }

    if (isCapitalized) {
      chosen = chosen.charAt(0).toUpperCase() + chosen.slice(1);
    }
    return chosen;
  };

  let wordCount = 0;
  return rawText.replace(/([а-яА-Яa-zA-ZёЁ]+)/g, (match) => {
    wordCount++;
    return muffleWord(match, wordCount);
  });
}

export interface SpeechProcessingResult {
  processedText: string;
  wasMuffled: boolean;
  hasSpeech: boolean;
  rollDetails?: {
    roll: number;
    dc: number;
    success: boolean;
    clarity?: string;
    log: string;
  };
}

/**
 * Processes player input when speech is restricted (gag, blindfold/gag, silence).
 * Rules:
 * - Actions enclosed in **...**, *...*, (...), or //...// are completely preserved without alteration.
 * - Dialogue/speech parts outside of action markers are evaluated with a D20 roll:
 *   - On Success (D20 >= DC 14): Player strains vocal cords to utter choked, partially recognizable words.
 *   - On Failure (D20 < DC 14): Speech is transformed into realistic muffled groans ("Мммм... ммм!!!").
 */
export function processSpeechWithRestrictions(
  rawInput: string,
  restrictions: Required<StatusEffectRestrictions>,
  forcedRoll?: number
): SpeechProcessingResult {
  if (!rawInput || typeof rawInput !== "string") {
    return { processedText: rawInput || "", wasMuffled: false, hasSpeech: false };
  }

  // If player can speak normally, do not alter anything
  if (restrictions.canSpeak) {
    return { processedText: rawInput, wasMuffled: false, hasSpeech: true };
  }

  // Regex to match action blocks: **...**, *...*, (...), //...//
  // Group 1: **...**
  // Group 2: *...*
  // Group 3: (...)
  // Group 4: //...//
  const actionPattern = /(\*\*[^*]+\*\*|\*[^*]+\*|\([^)]+\)|\/\/[^/]+\/\/)/g;

  // Split input into alternating segments of speech and actions
  const segments: Array<{ isAction: boolean; text: string }> = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = actionPattern.exec(rawInput)) !== null) {
    if (match.index > lastIndex) {
      const speechPart = rawInput.substring(lastIndex, match.index);
      if (speechPart.length > 0) {
        segments.push({ isAction: false, text: speechPart });
      }
    }
    segments.push({ isAction: true, text: match[0] });
    lastIndex = actionPattern.lastIndex;
  }

  if (lastIndex < rawInput.length) {
    const trailingSpeech = rawInput.substring(lastIndex);
    if (trailingSpeech.length > 0) {
      segments.push({ isAction: false, text: trailingSpeech });
    }
  }

  // If no action segments were found, the entire input is speech
  if (segments.length === 0) {
    segments.push({ isAction: false, text: rawInput });
  }

  // Check if there is any speech content (excluding pure whitespace)
  const speechContent = segments
    .filter(s => !s.isAction)
    .map(s => s.text.trim())
    .join(" ");

  if (speechContent.length === 0) {
    // Only actions were entered, no speech to muffle
    return { processedText: rawInput, wasMuffled: false, hasSpeech: false };
  }

  // Speech is present! Perform D20 check for speech clarity through gag
  const dc = 14;
  const roll = typeof forcedRoll === "number" ? forcedRoll : Math.floor(Math.random() * 20) + 1;
  const isSuccess = roll >= dc;

  const rollLog = isSuccess
    ? `🎲 [D20 на внятность речи сквозь кляп: ${roll} против DC ${dc} (Успех)] Вы сдавленно прохрипели ключевые слоги!`
    : `🎲 [D20 на внятность речи сквозь кляп: ${roll} против DC ${dc} (Провал)] Сквозь плотную повязку раздается лишь невнятное мычание: "Мммм... ммм!".`;

  const processedSegments = segments.map((seg) => {
    if (seg.isAction) {
      // Actions remain untouched!
      return seg.text;
    }

    if (isSuccess) {
      // Partially strained speech on success: some words preserved, surrounded by muffled groans
      const words = seg.text.split(/(\s+)/);
      return words
        .map((w, idx) => {
          if (/^\s+$/.test(w)) return w;
          // Keep every 2nd or 3rd word, muffle others
          if (idx % 3 === 0 && w.length > 2) {
            return `«${w}!..»`;
          }
          return muffleSpeech(w, restrictions.speechMuffleType || "gagged");
        })
        .join("");
    }

    // Complete muffled speech on failure
    return muffleSpeech(seg.text, restrictions.speechMuffleType || "gagged");
  });

  return {
    processedText: processedSegments.join(""),
    wasMuffled: true,
    hasSpeech: true,
    rollDetails: {
      roll,
      dc,
      success: isSuccess,
      clarity: isSuccess ? "Успех" : "Провал",
      log: rollLog
    }
  };
}

/**
 * Adds a new status effect to a character.
 */
export function addStatusToCharacter(character: Character, statusInput: string | StatusEffect): Character {
  const norm = normalizeStatusEffect(statusInput);
  const currentEffects = getCharacterActiveStatusEffects(character);
  
  // Prevent duplicate ID or name
  const filtered = currentEffects.filter(e => e.id !== norm.id && e.name !== norm.name);
  const updatedEffects = [...filtered, norm];
  
  const updatedStatuses = Array.from(new Set([...(character.statuses || []), norm.name]));

  return {
    ...character,
    statuses: updatedStatuses,
    statusEffects: updatedEffects
  };
}

/**
 * Removes a status effect from a character by ID or name.
 */
export function removeStatusFromCharacter(character: Character, statusIdOrName: string): Character {
  const key = statusIdOrName.trim().toLowerCase();
  const currentEffects = getCharacterActiveStatusEffects(character);
  
  const updatedEffects = currentEffects.filter(e => 
    e.id.toLowerCase() !== key && e.name.toLowerCase() !== key
  );

  const updatedStatuses = (character.statuses || []).filter(s => 
    s.toLowerCase() !== key && normalizeStatusEffect(s).id.toLowerCase() !== key
  );

  return {
    ...character,
    statuses: updatedStatuses,
    statusEffects: updatedEffects
  };
}

/**
 * Applies per-turn tick effects (e.g. poison damage, duration decrement).
 */
export function applyStatusEffectsTurnTick(character: Character): {
  updatedCharacter: Character;
  tickLogs: string[];
  hpDelta: number;
} {
  const activeEffects = getCharacterActiveStatusEffects(character);
  const tickLogs: string[] = [];
  let hpDelta = 0;

  const nextEffects: StatusEffect[] = [];

  for (const eff of activeEffects) {
    // 1. Process HP tick damage (e.g., Poison, Bleeding)
    if (eff.restrictions?.statModifiers?.hpPerTurn) {
      const damage = eff.restrictions.statModifiers.hpPerTurn;
      hpDelta += damage;
      tickLogs.push(`${character.name} испытывает воздействие эффекта «${eff.name}» (${damage > 0 ? `+${damage}` : damage} HP).`);
    }

    // 2. Decrement turn duration if limited
    let nextDuration = eff.durationTurns;
    if (typeof nextDuration === "number" && nextDuration > 0) {
      nextDuration -= 1;
      if (nextDuration <= 0) {
        tickLogs.push(`Действие эффекта «${eff.name}» на ${character.name} закончилось.`);
        continue; // Expired, do not keep
      }
    }

    nextEffects.push({
      ...eff,
      durationTurns: nextDuration
    });
  }

  // Calculate new HP if modified
  const currentHp = character.stats?.hp ?? 100;
  const maxHp = character.stats?.maxHp ?? 100;
  const newHp = Math.max(0, Math.min(maxHp, currentHp + hpDelta));

  const updatedCharacter: Character = {
    ...character,
    stats: {
      ...character.stats,
      hp: newHp
    },
    statusEffects: nextEffects,
    statuses: nextEffects.map(e => e.name)
  };

  return {
    updatedCharacter,
    tickLogs,
    hpDelta
  };
}
