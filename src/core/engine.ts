import { 
  GameState, 
  Player, 
  Location, 
  Character, 
  Item, 
  WorldLore, 
  HistoryEntry, 
  ActionStateChanges, 
  EquipSlot, 
  WorldDate, 
  Faction, 
  RaceInfo, 
  Quest 
} from "../types/game";
import { sanitizeStateChanges } from "./sanitizer";
import { autoEquipCharacterFromAppearance } from "./equipmentGenerator";
import { validateAndEnforceWorldLore, validateLocationsAndPlayer } from "./validator";
import { autoHealPlotHoles } from "./reconciler";
import { resolveRace, resolveFaction, resolveDeity } from "./relational";
import { 
  getCharacterActiveStatusEffects, 
  applyStatusEffectsTurnTick,
  addStatusToCharacter,
  removeStatusFromCharacter 
} from "./statusEffects";
import { 
  normalizeQuest, 
  reconcileQuestOffer, 
  reconcileQuestProgress, 
  formatWorldDateString 
} from "./quests";
import { 
  ensureWorldEconomy, 
  triggerMacroeconomicEvent 
} from "./economy";
import { logger } from "../utils/logger";

const TIME_OF_DAY_ORDER: Array<WorldDate["timeOfDay"]> = [
  "Рассвет", 
  "День", 
  "Закат", 
  "Ночь", 
  "Глубокая полночь"
];

export function advanceWorldTime(date?: WorldDate, hoursToAdd = 1): WorldDate {
  const current: WorldDate = date || {
    era: "Новая Эра",
    year: 742,
    monthName: "Листопад",
    day: 14,
    timeOfDay: "День",
    hour: 12
  };

  let newHour = (current.hour + hoursToAdd);
  let daysToAdd = Math.floor(newHour / 24);
  newHour = newHour % 24;
  let newDay = current.day + daysToAdd;

  let timeOfDay: WorldDate["timeOfDay"] = "День";
  if (newHour >= 5 && newHour < 10) timeOfDay = "Рассвет";
  else if (newHour >= 10 && newHour < 18) timeOfDay = "День";
  else if (newHour >= 18 && newHour < 22) timeOfDay = "Закат";
  else if (newHour >= 22 || newHour < 2) timeOfDay = "Ночь";
  else timeOfDay = "Глубокая полночь";

  return {
    ...current,
    hour: newHour,
    day: newDay,
    timeOfDay
  };
}

export function normalizeGameState(state: any): GameState | null {
  if (state === null || state === undefined) {
    return null;
  }
  if (typeof state !== "object") {
    logger.error("[ERROR in StateNormalization] normalizeGameState received non-object state!", state);
    return null;
  }

  // 1. Lore Strict Validation & Fallback FIRST so canonical reference dictionary is available
  const rawPlayer = state.player || {};
  const { lore } = validateAndEnforceWorldLore(state.lore, state.worldContext, rawPlayer.description);

  // Helper context state for canonical entity resolver lookups
  const lookupContextState: GameState = {
    lore,
    locations: {},
    characters: {},
    items: {},
    player: {} as any,
    history: [],
    worldContext: state.worldContext || lore.history || "",
    worldDate: lore.currentDate || {} as any
  };

  // 2. Locations
  const locations: Record<string, Location> = {};
  if (state.locations && typeof state.locations === "object") {
    for (const [id, loc] of Object.entries<any>(state.locations)) {
      if (loc && typeof loc === "object") {
        const dominantRaceResolved = resolveRace(lookupContextState, loc.dominantRaceId);
        const patronDeityResolved = resolveDeity(lookupContextState, loc.patronDeityId);
        const factionResolved = resolveFaction(lookupContextState, loc.factionId);

        locations[id] = {
          id: loc.id || id,
          name: loc.name || "Безымянная локация",
          description: loc.description || "",
          preHistory: loc.preHistory || "",
          architecture: loc.architecture || "",
          designDetails: loc.designDetails || "",
          dominantRaceId: dominantRaceResolved ? dominantRaceResolved.id : undefined,
          patronDeityId: patronDeityResolved ? patronDeityResolved.id : undefined,
          factionId: factionResolved ? factionResolved.id : undefined,
          connections: Array.isArray(loc.connections) ? loc.connections : [],
          coordinates: loc.coordinates || { x: 0, y: 0 },
          visited: Boolean(loc.visited),
          isEnriched: loc.isEnriched !== undefined ? Boolean(loc.isEnriched) : true
        };
      } else {
        logger.error(`[ERROR in StateNormalization/Locations] Location entry '${id}' is not an object!`, loc);
      }
    }
  }

  // 3. Player normalization with canonical race and faction resolution
  const playerRaceResolved = resolveRace(lookupContextState, rawPlayer.raceId || rawPlayer.race);
  const playerFactionResolved = resolveFaction(lookupContextState, rawPlayer.factionId || rawPlayer.faction);
  const playerDeityResolved = resolveDeity(lookupContextState, rawPlayer.patronDeityId);

  const player: Player = {
    id: rawPlayer.id || "player",
    name: rawPlayer.name || "Главный герой",
    gender: rawPlayer.gender || "Мужской",
    bodyType: rawPlayer.bodyType || "Атлетическое",
    eyeColor: rawPlayer.eyeColor || "Серые",
    hairColor: rawPlayer.hairColor || "Темные",
    hairLength: rawPlayer.hairLength || "Короткая стрижка",
    clothing: rawPlayer.clothing || "Простая одежда",
    appearance: rawPlayer.appearance || "",
    booruTags: rawPlayer.booruTags || "",
    race: playerRaceResolved ? playerRaceResolved.name : (rawPlayer.race || "Человек"),
    raceId: playerRaceResolved ? playerRaceResolved.id : undefined,
    subRaceId: rawPlayer.subRaceId,
    patronDeityId: playerDeityResolved ? playerDeityResolved.id : undefined,
    description: rawPlayer.description || "",
    stats: rawPlayer.stats && typeof rawPlayer.stats === "object" ? { ...rawPlayer.stats } : { hp: 100, maxHp: 100, stamina: 50 },
    statuses: Array.isArray(rawPlayer.statuses) ? [...rawPlayer.statuses] : [],
    statusEffects: getCharacterActiveStatusEffects(rawPlayer as Character),
    locationId: rawPlayer.locationId || "loc_start",
    contextMemory: rawPlayer.contextMemory || "",
    faction: playerFactionResolved ? playerFactionResolved.name : (rawPlayer.faction || ""),
    factionId: playerFactionResolved ? playerFactionResolved.id : undefined,
    equipment: rawPlayer.equipment || {
      mainHand: undefined,
      offHand: undefined,
      head: undefined,
      chest: undefined,
      legs: undefined,
      accessory: undefined
    },
    isAlive: rawPlayer.isAlive !== false
  };

  // Ensure HP has maxHp fallback
  if (player.stats.hp !== undefined && player.stats.maxHp === undefined) {
    player.stats.maxHp = Math.max(100, player.stats.hp);
  }

  // Validate locations and player location binding
  const { safeStartLocId } = validateLocationsAndPlayer(locations, player);
  player.locationId = safeStartLocId;
  if (locations[safeStartLocId]) {
    locations[safeStartLocId].visited = true;
  }

  // 4. Characters (NPCs) with canonical entity resolution
  const characters: Record<string, Character> = {};
  if (state.characters && typeof state.characters === "object") {
    for (const [id, char] of Object.entries<any>(state.characters)) {
      if (char && typeof char === "object") {
        const isComp = Boolean(char.isCompanion);
        const charLocId = isComp && char.isAlive !== false
          ? player.locationId
          : (char.locationId && locations[char.locationId] ? char.locationId : safeStartLocId);

        const charRaceResolved = resolveRace(lookupContextState, char.raceId || char.race);
        const charFactionResolved = resolveFaction(lookupContextState, char.factionId || char.faction);
        const charDeityResolved = resolveDeity(lookupContextState, char.patronDeityId);

        characters[id] = {
          id: char.id || id,
          name: char.name || "Персонаж",
          description: char.description || "",
          race: charRaceResolved ? charRaceResolved.name : (char.race || "Человек"),
          raceId: charRaceResolved ? charRaceResolved.id : undefined,
          subRaceId: char.subRaceId,
          patronDeityId: charDeityResolved ? charDeityResolved.id : undefined,
          backstory: char.backstory || "",
          secretGoals: char.secretGoals || char.secretGoal || "",
          appearance: char.appearance || "",
          gender: char.gender || "Мужской",
          bodyType: char.bodyType || "Атлетическое",
          eyeColor: char.eyeColor || "Карие",
          hairColor: char.hairColor || "Черные",
          hairLength: char.hairLength || "Короткая",
          clothing: char.clothing || "Обычная одежда",
          booruTags: char.booruTags || "",
          personalityArchetype: char.personalityArchetype || "",
          dialogueStyle: char.dialogueStyle || "",
          faction: charFactionResolved ? charFactionResolved.name : (char.faction || ""),
          factionId: charFactionResolved ? charFactionResolved.id : undefined,
          stats: char.stats && typeof char.stats === "object" ? { ...char.stats } : { hp: 50 },
          statuses: Array.isArray(char.statuses) ? [...char.statuses] : [],
          statusEffects: getCharacterActiveStatusEffects(char),
          contextMemory: char.contextMemory || "",
          locationId: charLocId,
          dialogueHooks: Array.isArray(char.dialogueHooks) ? [...char.dialogueHooks] : [],
          isCompanion: isComp,
          relationshipLevel: typeof char.relationshipLevel === "number" ? char.relationshipLevel : 0,
          relationshipStatus: char.relationshipStatus || "Нейтральный",
          isAlive: char.isAlive !== false,
          isEnriched: char.isEnriched !== undefined ? Boolean(char.isEnriched) : true
        };
      } else {
        logger.error(`[ERROR in StateNormalization/Characters] Character entry '${id}' is not an object!`, char);
      }
    }
  }

  // 5. Items
  const items: Record<string, Item> = {};
  if (state.items && typeof state.items === "object") {
    for (const [id, item] of Object.entries<any>(state.items)) {
      if (item && typeof item === "object") {
        items[id] = {
          ...item,
          id: item.id || id,
          name: item.name || "Предмет",
          description: item.description || "",
          type: item.type || "misc",
          equipSlot: item.equipSlot,
          effects: item.effects || {},
          ownerId: item.ownerId,
          locationId: item.locationId,
          quantity: item.quantity || 1,
          value: item.value || 0,
          isEquipped: item.isEquipped
        };
      } else {
        logger.error(`[ERROR in StateNormalization/Items] Item entry '${id}' is not an object!`, item);
      }
    }
  }

  // Auto-equip apparel, armor, cloaks, weapons, and boots described in appearance
  autoEquipCharacterFromAppearance(player, items);
  for (const char of Object.values(characters)) {
    autoEquipCharacterFromAppearance(char, items);
  }

  // --- Auto-Heal Missing Factions ---
  if (!lore.factions) {
    lore.factions = {};
  }

  const referencedFactions = new Map<string, { name: string; id?: string }>();

  if (player.faction) {
    const key = (player.factionId || player.faction).trim().toLowerCase();
    referencedFactions.set(key, { name: player.faction, id: player.factionId });
  }
  for (const char of Object.values(characters)) {
    if (char.faction) {
      const key = (char.factionId || char.faction).trim().toLowerCase();
      referencedFactions.set(key, { name: char.faction, id: char.factionId });
    }
  }
  for (const loc of Object.values(locations)) {
    if (loc.factionId) {
      const key = loc.factionId.trim().toLowerCase();
      referencedFactions.set(key, { name: loc.factionId, id: loc.factionId });
    }
  }

  const tempStateForResolution = { lore, locations, characters, items, player, worldContext: "", history: [], worldDate: {} as any };

  for (const [key, ref] of referencedFactions.entries()) {
    const nameOrId = ref.id || ref.name;
    const resolved = resolveFaction(tempStateForResolution, nameOrId);
    
    if (resolved) {
      const fId = resolved.id;
      const fName = resolved.name;
      const fIdNoPrefix = fId.replace(/^faction_/, "");
      
      let exists = false;
      if (lore.factions[fId] || lore.factions[fIdNoPrefix]) {
        exists = true;
      }

      if (!exists) {
        const description = `Влиятельная организация этого мира, известная как "${fName}".`;
        lore.factions[fId] = {
          id: fId,
          name: fName,
          description,
          reputationWithPlayer: 0,
          alignment: "Нейтральный",
          allies: [],
          rivals: []
        };
        logger.info(`[RECONCILER/FACTION] Automatically materialized missing faction: '${fName}' (${fId}).`);
      }

      // Sync player/character IDs and names
      if (player.faction && (player.factionId || player.faction).trim().toLowerCase() === key) {
        player.faction = fName;
        player.factionId = fId;
      }
      for (const char of Object.values(characters)) {
        if (char.faction && (char.factionId || char.faction).trim().toLowerCase() === key) {
          char.faction = fName;
          char.factionId = fId;
        }
      }
      for (const loc of Object.values(locations)) {
        if (loc.factionId && loc.factionId.trim().toLowerCase() === key) {
          loc.factionId = fId;
        }
      }
    }
  }

  const worldDate = state.worldDate || lore.currentDate;
  const history = Array.isArray(state.history) ? state.history : [];

  const baseState: GameState = {
    player,
    locations,
    characters,
    items,
    lore,
    worldContext: state.worldContext || lore.history || "Вы начинаете свое приключение.",
    history,
    worldDate,
    economy: state.economy,
    pendingLocationProposal: state.pendingLocationProposal,
    isGameOver: state.isGameOver,
    gameOverReason: state.gameOverReason
  };

  // 6. Automatic Narrative Plot Hole Resolution & Hole Repair
  const { state: healedState } = autoHealPlotHoles(baseState);
  
  // 7. Ensure Living Relational World Economy & Multi-Currency Wallets
  const finalState = ensureWorldEconomy(healedState);
  return finalState;
}

/**
 * Detects any characters or guards mentioned in narrative or structured dialogue blocks
 * who are not yet present in the current location, and automatically initializes them.
 */
export function detectAndMaterializeDialogueCharacters(
  narrative: string,
  narrativeBlocks: any[] | undefined,
  state: GameState,
  targetLocId: string
) {
  const curLoc = state.locations[targetLocId];
  const locName = curLoc?.name || "текущая локация";
  const existingCharsHere = Object.values(state.characters).filter(
    c => c && c.locationId === targetLocId && c.isAlive !== false
  );

  const isCharPresent = (nameOrId: string) => {
    if (!nameOrId) return true;
    const lower = nameOrId.toLowerCase().trim();
    if (lower === "player" || lower === "игрок" || lower === state.player.name.toLowerCase()) return true;
    return existingCharsHere.some(
      c => c.id.toLowerCase() === lower || c.name.toLowerCase() === lower || c.name.toLowerCase().includes(lower)
    );
  };

  // 1. Process structured dialogue blocks
  if (Array.isArray(narrativeBlocks)) {
    for (const block of narrativeBlocks) {
      if (!block || typeof block !== "object") continue;
      if (block.type === "dialogue") {
        const speakerName = (block.speakerName || block.speaker || block.character || block.name || "").trim();
        const speakerId = block.speakerId || block.id;
        
        if (speakerName && !isCharPresent(speakerName)) {
          const charId = speakerId || `npc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          const isFemale = /женщ|девушк|дама|госпожа|трактирщиц|колдунь|жриц/i.test(speakerName);
          const newChar: Character = {
            id: charId,
            name: speakerName,
            description: `Собеседник, встреченный в локации "${locName}". Ведет активный диалог с героем.`,
            race: "Человек",
            gender: isFemale ? "Женский" : "Мужской",
            clothing: "Одежда горожанина",
            appearance: `Внимательный взгляд, выразительные манеры речи.`,
            stats: { hp: 50, maxHp: 50 },
            statuses: ["В диалоге"],
            locationId: targetLocId,
            isAlive: true,
            contextMemory: `Ведет беседу с персонажем ${state.player.name}.`
          };
          autoEquipCharacterFromAppearance(newChar, state.items);
          state.characters[charId] = newChar;
          existingCharsHere.push(newChar);
        }
      }
    }
  }

  // 2. Process guard encounters mentioned in narrative (surrounding, escorting, arresting)
  if (narrative && /(?:страж(?:а|и|ник|ники|ников|ам|ами|ах)?|караул|конвой|гвардейцы|патруль)/i.test(narrative)) {
    const hasGuard = existingCharsHere.some(c => /страж|караул|конвой|гвардей/i.test(c.name));
    if (!hasGuard) {
      const isSurrounding = /(?:окруж|кольц|обнаж|держат|прегражд|схвати|взяли\s+под\s+стражу|конвоир)/i.test(narrative);
      const guardId = `guard_${targetLocId}_${Math.random().toString(36).slice(2, 6)}`;
      const guardName = /окруж|кольц|толп/i.test(narrative)
        ? "Городские стражники"
        : /город/i.test(locName)
          ? "Городской стражник"
          : "Стражник караула";

      const guard: Character = {
        id: guardId,
        name: guardName,
        description: `Вооруженная стража порядка, контролирующая обстановку в локации "${locName}".`,
        race: "Человек",
        gender: "Мужской",
        clothing: "Кольчужный доспех стражи, гербовая накидка, стальной шлем",
        appearance: "Суровое лицо воина, оружие наготове, тяжелая уверенная поступь.",
        stats: { hp: 60, maxHp: 60, armor: 4 },
        statuses: isSurrounding ? ["Окружают героя", "Оружие наготове"] : ["Настороже"],
        faction: "Городская стража",
        locationId: targetLocId,
        isAlive: true,
        contextMemory: `Контролирует персонажа ${state.player.name} в локации ${locName}.`
      };
      autoEquipCharacterFromAppearance(guard, state.items);
      state.characters[guardId] = guard;
      existingCharsHere.push(guard);
    }

    // Check if Captain or Sergeant is also explicitly mentioned
    if (/(?:капитан|сержант|командир|офицер|начальник\s+караула)/i.test(narrative)) {
      const hasCaptain = existingCharsHere.some(c => /капитан|сержант|командир/i.test(c.name));
      if (!hasCaptain) {
        const capId = `cap_${targetLocId}_${Math.random().toString(36).slice(2, 6)}`;
        const cap: Character = {
          id: capId,
          name: "Капитан стражи",
          description: `Опытный командир караула в начищенных латах с властным командным голосом.`,
          race: "Человек",
          gender: "Мужской",
          clothing: "Стальной пластинчатый доспех с золоченой гравировкой, алый плащ",
          appearance: "Шрам через бровь, цепкий взгляд командира, тяжелая стальная рукавица.",
          stats: { hp: 80, maxHp: 80, armor: 6, attack: 14 },
          statuses: ["Командует стражей"],
          faction: "Городская стража",
          locationId: targetLocId,
          isAlive: true,
          contextMemory: `Отдает приказы страже относительно ${state.player.name}.`
        };
        autoEquipCharacterFromAppearance(cap, state.items);
        state.characters[capId] = cap;
        existingCharsHere.push(cap);
      }
    }
  }

  // 3. Process narrative dialogue lines and speaker tags
  if (narrative) {
    // 3a. Format: "Имя/Титул: «...»" or "Имя: \"...\"" or "Имя: — ..."
    const colonDialogueRegex = /(?:^|\n)\s*([А-ЯЁ][а-яёA-ZА-ЯЁ\s]{2,25})\s*:\s*[«"“—\-]/gm;
    let match: RegExpExecArray | null;
    while ((match = colonDialogueRegex.exec(narrative)) !== null) {
      const detectedName = match[1].trim();
      if (detectedName && !isCharPresent(detectedName) && !/вы|игрок|ведущий|гм|мастер/i.test(detectedName)) {
        const charId = `npc_detected_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const isFemale = /женщ|девушк|дама|госпожа|трактирщиц/i.test(detectedName);
        const detectedChar: Character = {
          id: charId,
          name: detectedName,
          description: `Действующее лицо сцены в локации "${locName}".`,
          race: "Человек",
          gender: isFemale ? "Женский" : "Мужской",
          clothing: "Походная одежда",
          stats: { hp: 50, maxHp: 50 },
          statuses: ["В диалоге"],
          locationId: targetLocId,
          isAlive: true,
          contextMemory: `Участвует в разговоре в локации ${locName}.`
        };
        autoEquipCharacterFromAppearance(detectedChar, state.items);
        state.characters[charId] = detectedChar;
        existingCharsHere.push(detectedChar);
      }
    }

    // 3b. Format: "— Реплика, — (сказал/ответил/усмехнулся/крикнул) Имя/Персонаж."
    const speechSpeechRegex = /(?:—|[«"“])[^»"”\n]+(?:[»"”])?\s*,\s*—\s*(?:сказал|произнес|ответил|спросил|усмехнулся|крикнул|скомандовал|прошептал|заявил|вставил|прорычал)\s+([А-ЯЁ][а-яёA-ZА-ЯЁ\s]{2,25}?)(?=[,\.\n!?;]|—)/gm;
    while ((match = speechSpeechRegex.exec(narrative)) !== null) {
      const detectedName = match[1].trim();
      if (detectedName && !isCharPresent(detectedName) && !/вы|игрок|он|она|они/i.test(detectedName)) {
        const capitalized = detectedName.charAt(0).toUpperCase() + detectedName.slice(1);
        const charId = `npc_speech_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const detectedChar: Character = {
          id: charId,
          name: capitalized,
          description: `Собеседник, участвующий в разговоре в локации "${locName}".`,
          race: "Человек",
          gender: /женщ|девушк|дама/i.test(capitalized) ? "Женский" : "Мужской",
          clothing: "Походная одежда",
          stats: { hp: 50, maxHp: 50 },
          statuses: ["В диалоге"],
          locationId: targetLocId,
          isAlive: true,
          contextMemory: `Ведет разговор с ${state.player.name}.`
        };
        autoEquipCharacterFromAppearance(detectedChar, state.items);
        state.characters[charId] = detectedChar;
        existingCharsHere.push(detectedChar);
      }
    }
  }
}

/**
 * Strictly detects if the narrative describes the player moving or being moved/escorted
 * to another location when the AI omitted `movePlayerToLocationId`.
 */
export function detectLocationTransitionFromNarrative(
  narrative: string,
  state: GameState,
  currentLocId: string
): { targetName: string; matchedId?: string } | null {
  if (!narrative) return null;
  const currentLoc = state.locations[currentLocId];
  const curName = (currentLoc?.name || "").toLowerCase();

  // 1. Check if an already known connected or registered location is mentioned as destination
  for (const [id, loc] of Object.entries(state.locations)) {
    if (id === currentLocId) continue;
    const locLower = loc.name.toLowerCase();
    const locRegex = new RegExp(`(?:ведут|конвоируют|тащат|доставляют|приводят|заталкивают|входите|переходите|спускаетесь|поднимаетесь|оказываетесь|выходите)\\s+(?:в|во|на|по|к)\\s+${locLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i');
    if (locRegex.test(narrative)) {
      return { targetName: loc.name, matchedId: id };
    }
  }

  // 2. Detect narrative destination phrases:
  // e.g. "вас ведут/конвоируют/тащат/доставляют/приводят/отводят/переводят/заталкивают в [место]"
  // e.g. "вы спускаетесь/поднимаетесь/входите/переходите/проходите/оказываетесь в [место]"
  const escortRegex = /(?:вас\s+(?:ведут|конвоируют|тащат|доставляют|приводят|отводят|переводят|заталкивают|бросают|сопровождают)|стражники\s+(?:ведут|тащат|отводят|сопровождают)\s+вас|вы\s+(?:входите|переходите|спускаетесь|поднимаетесь|ступаете|проходите|оказываетесь|выходите))\s+(?:в|во|на|к)\s+([а-яёa-z\s«»"—]{3,45}?)(?=[,\.\n!?;]|—|\s+(?:где|чтобы|и\s+(?:останавливаетесь|запирают|усаживают|бросают|ждут)))/i;

  const match = narrative.match(escortRegex);
  if (match && match[1]) {
    const rawDest = match[1].trim().replace(/^[\s«"]+|[\s»"]+$/g, "");
    if (rawDest.length >= 3 && !rawDest.toLowerCase().includes(curName) && !curName.includes(rawDest.toLowerCase())) {
      const formatted = rawDest.charAt(0).toUpperCase() + rawDest.slice(1);
      const existing = Object.values(state.locations).find(
        l => l.name.toLowerCase() === formatted.toLowerCase() || formatted.toLowerCase().includes(l.name.toLowerCase())
      );
      return {
        targetName: formatted,
        matchedId: existing ? existing.id : undefined
      };
    }
  }

  return null;
}

/**
 * Applies sanitized state delta changes to the game state safely and immutably.
 */
export function applyStateChangesToGame(
  currentState: GameState, 
  rawChanges: ActionStateChanges
): GameState {
  const next: GameState = JSON.parse(JSON.stringify(currentState));
  const changes = sanitizeStateChanges(rawChanges, currentState);

  // 1. Player stat modifications with boundary checking
  if (changes.playerStatsChanges) {
    for (const [statKey, delta] of Object.entries(changes.playerStatsChanges)) {
      const currentVal = next.player.stats[statKey] ?? 0;
      let maxVal = 999;
      
      const isHealthStat = statKey.match(/^(hp|health|vitality|жизнь|здоровье)$/i);
      
      if (isHealthStat) {
        maxVal = next.player.stats.maxHp || 100;
      }
      const nextVal = Math.max(0, Math.min(maxVal, currentVal + delta));
      next.player.stats[statKey] = nextVal;
      
      if (isHealthStat && nextVal === 0) {
        if (!next.player.statuses.includes("Без сознания / При смерти")) {
          next.player.statuses.push("Без сознания / При смерти");
        }
      }
    }
  }

  // 2. Player Statuses
  if (changes.playerStatusesAdded && changes.playerStatusesAdded.length > 0) {
    for (const st of changes.playerStatusesAdded) {
      next.player = addStatusToCharacter(next.player, st) as Player;
    }
  }
  if (changes.playerStatusesRemoved && changes.playerStatusesRemoved.length > 0) {
    for (const st of changes.playerStatusesRemoved) {
      next.player = removeStatusFromCharacter(next.player, st) as Player;
    }
  }

  // 3. Inventory Items Added
  if (changes.itemsAddedToInventory && changes.itemsAddedToInventory.length > 0) {
    for (const rawItem of changes.itemsAddedToInventory) {
      if (rawItem.id && rawItem.name) {
        const desc = (rawItem.description || "").trim();

        next.items[rawItem.id] = {
          id: rawItem.id,
          name: rawItem.name,
          description: desc,
          type: rawItem.type || "misc",
          equipSlot: rawItem.equipSlot,
          effects: rawItem.effects || {},
          ownerId: next.player.id,
          locationId: undefined
        };
      }
    }
  }

  // 4. Inventory Items Removed
  if (changes.itemsRemovedFromInventory && changes.itemsRemovedFromInventory.length > 0) {
    for (const itemId of changes.itemsRemovedFromInventory) {
      if (next.items[itemId]) {
        // If it was equipped, unequip it
        if (next.player.equipment) {
          for (const [slot, eqId] of Object.entries(next.player.equipment)) {
            if (eqId === itemId) {
              (next.player.equipment as any)[slot] = undefined;
            }
          }
        }
        delete next.items[itemId];
      }
    }
  }

  // 5. Equipment Changes
  if (changes.equipmentChanges) {
    if (!next.player.equipment) next.player.equipment = {};
    Object.assign(next.player.equipment, changes.equipmentChanges);
  }

  // 6. Discovered Locations (CRITICAL: Processed BEFORE Player Movement to guarantee destination exists)
  if (changes.discoveredLocations && changes.discoveredLocations.length > 0) {
    for (const loc of changes.discoveredLocations) {
      if (!next.locations[loc.id]) {
        next.locations[loc.id] = {
          ...loc,
          connections: Array.isArray(loc.connections) ? [...loc.connections] : [next.player.locationId],
          visited: true
        };
      } else {
        if (loc.name) next.locations[loc.id].name = loc.name;
        if (loc.description) next.locations[loc.id].description = loc.description;
        if (loc.weather) next.locations[loc.id].weather = loc.weather;
      }
      // Ensure bidirectional connection to current location
      const cur = next.locations[next.player.locationId];
      if (cur && !cur.connections.includes(loc.id)) {
        cur.connections.push(loc.id);
      }
      if (!next.locations[loc.id].connections.includes(next.player.locationId)) {
        next.locations[loc.id].connections.push(next.player.locationId);
      }
    }
  }

  // 6.5. Relational Narrative Location Transition Detection & Proposals
  const narrativeText = (rawChanges as any)?.narrative || "";
  const prevLocId = next.player.locationId;

  // Check if narrative explicitly forces relocation (guards escorting/dragging to prison/dungeon/cells/chains)
  const isNarrativeForced = narrativeText && /(?:ведут|конвоируют|тащат|бросают|заталкивают|в каземат|в темниц|в камеру|в застенок|в плен|связанного|закованного|под конвоем|в наручниках|на казнь)/i.test(narrativeText);
  const isForcedMovement = Boolean(changes.isForcedMove || isNarrativeForced);

  // A. If a structured proposedLocationTransition is provided
  if (changes.proposedLocationTransition) {
    const prop = changes.proposedLocationTransition;
    const targetLocId = prop.targetLocationId.trim();

    // Ensure target location exists in graph
    if (!next.locations[targetLocId]) {
      next.locations[targetLocId] = {
        id: targetLocId,
        name: prop.targetLocationName || "Новая локация",
        description: `Локация: ${prop.targetLocationName}.`,
        connections: prevLocId ? [prevLocId] : [],
        visited: Boolean(prop.isForced)
      };
      if (prevLocId && next.locations[prevLocId]) {
        if (!next.locations[prevLocId].connections.includes(targetLocId)) {
          next.locations[prevLocId].connections.push(targetLocId);
        }
      }
    }

    // Resolve accompanying character names if missing
    if (Array.isArray(prop.accompanyingCharacterIds) && (!prop.accompanyingCharacterNames || prop.accompanyingCharacterNames.length === 0)) {
      prop.accompanyingCharacterNames = prop.accompanyingCharacterIds
        .map(id => next.characters[id]?.name)
        .filter((n): n is string => typeof n === "string" && n.length > 0);
    }

    if (prop.isForced || isForcedMovement) {
      // INVOLUNTARY FORCED RELOCATION (Prison, abduction, teleportation): Instant move!
      next.player.locationId = targetLocId;
      next.locations[targetLocId].visited = true;
      next.pendingLocationProposal = null;

      // Transfer accompanying captors/guards/companions
      if (Array.isArray(prop.accompanyingCharacterIds)) {
        for (const cId of prop.accompanyingCharacterIds) {
          if (next.characters[cId]) {
            next.characters[cId].locationId = targetLocId;
          }
        }
      }
    } else {
      // VOLUNTARY INVITATION / PROPOSAL: Do NOT move player automatically!
      // Set pending proposal for player confirmation in UI
      next.pendingLocationProposal = {
        ...prop,
        isForced: false
      };
    }
  } else if (changes.movePlayerToLocationId) {
    // Direct movePlayerToLocationId requested without proposedLocationTransition
    const target = changes.movePlayerToLocationId.trim();
    if (target) {
      let resolvedTargetId = target;
      if (!next.locations[target]) {
        const matched = Object.values(next.locations).find(
          l => l.name.toLowerCase() === target.toLowerCase() || l.id.toLowerCase() === target.toLowerCase()
        );
        if (matched) {
          resolvedTargetId = matched.id;
        } else {
          // Auto-instantiate target location with bidirectional graph link
          const cleanName = target.startsWith("loc_") 
            ? target.replace(/^loc_/, "").replace(/_/g, " ") 
            : target;
          const capitalized = cleanName.charAt(0).toUpperCase() + cleanName.slice(1);
          next.locations[target] = {
            id: target,
            name: capitalized,
            description: `Локация: ${capitalized}.`,
            connections: prevLocId ? [prevLocId] : [],
            visited: isForcedMovement
          };
          if (prevLocId && next.locations[prevLocId]) {
            if (!next.locations[prevLocId].connections.includes(target)) {
              next.locations[prevLocId].connections.push(target);
            }
          }
        }
      }

      // Check if this was a voluntary NPC invitation that should trigger a confirmation dialog
      const isVoluntaryInvitation = !isForcedMovement && narrativeText && /(?:зовет|предлагает|пойдем|пройдем|следуй за мной|пойдем со мной|пройдемте|направьтесь|приглашает|указывает на путь)/i.test(narrativeText);

      if (isVoluntaryInvitation) {
        // Transform into voluntary proposal
        const targetName = next.locations[resolvedTargetId]?.name || "Новая локация";
        next.pendingLocationProposal = {
          id: `prop_trans_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          targetLocationId: resolvedTargetId,
          targetLocationName: targetName,
          proposalText: `Персонажи предлагают вам направиться в локацию: ${targetName}.`,
          accompanyingCharacterIds: changes.accompanyingCharacterIds || [],
          accompanyingCharacterNames: (changes.accompanyingCharacterIds || [])
            .map(id => next.characters[id]?.name)
            .filter((n): n is string => typeof n === "string"),
          isForced: false
        };
      } else {
        // Direct voluntary or forced move execution
        next.player.locationId = resolvedTargetId;
        next.locations[resolvedTargetId].visited = true;
        next.pendingLocationProposal = null;

        if (Array.isArray(changes.accompanyingCharacterIds)) {
          for (const cId of changes.accompanyingCharacterIds) {
            if (next.characters[cId]) {
              next.characters[cId].locationId = resolvedTargetId;
            }
          }
        }
      }
    }
  } else if (narrativeText) {
    // Narrative-only detection fallback
    const detectedTransition = detectLocationTransitionFromNarrative(
      narrativeText,
      next,
      prevLocId
    );
    if (detectedTransition) {
      let resolvedTargetId = detectedTransition.matchedId;
      if (!resolvedTargetId) {
        resolvedTargetId = `loc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        next.locations[resolvedTargetId] = {
          id: resolvedTargetId,
          name: detectedTransition.targetName,
          description: `Локация: ${detectedTransition.targetName}.`,
          connections: prevLocId ? [prevLocId] : [],
          visited: isForcedMovement
        };
        if (prevLocId && next.locations[prevLocId]) {
          if (!next.locations[prevLocId].connections.includes(resolvedTargetId)) {
            next.locations[prevLocId].connections.push(resolvedTargetId);
          }
        }
      }

      if (isForcedMovement) {
        next.player.locationId = resolvedTargetId;
        next.locations[resolvedTargetId].visited = true;
        next.pendingLocationProposal = null;
      } else {
        // Voluntary proposal from narrative
        next.pendingLocationProposal = {
          id: `prop_trans_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          targetLocationId: resolvedTargetId,
          targetLocationName: detectedTransition.targetName,
          proposalText: `Вам открывается возможность перейти в локацию: ${detectedTransition.targetName}.`,
          isForced: false
        };
      }
    }
  }

  // Relational guard: if player was forcibly moved/escorted by guards/captors, transfer escorting NPCs
  if (next.player.locationId !== prevLocId && isForcedMovement) {
    const escortingNpcs = Object.values(next.characters).filter(
      c => c && c.locationId === prevLocId && /страж|караул|конвой|гвардей|плен/i.test(c.name)
    );
    for (const escort of escortingNpcs) {
      escort.locationId = next.player.locationId;
    }
  }

  // 8. Location Changes (Applied directly to the current/new player location)
  if (changes.locationChanges) {
    const locId = next.player.locationId;
    const curLoc = next.locations[locId];
    if (curLoc) {
      if (changes.locationChanges.descriptionUpdate) {
        curLoc.description = changes.locationChanges.descriptionUpdate;
      }
      if (changes.locationChanges.charactersAdded) {
        for (const char of changes.locationChanges.charactersAdded) {
          char.locationId = locId;
          autoEquipCharacterFromAppearance(char, next.items);
          next.characters[char.id] = char;
        }
      }
      if (changes.locationChanges.charactersRemoved) {
        for (const cId of changes.locationChanges.charactersRemoved) {
          delete next.characters[cId];
        }
      }
      if (changes.locationChanges.itemsAdded) {
        for (const item of changes.locationChanges.itemsAdded) {
          item.locationId = locId;
          item.ownerId = undefined;
          if (!item.description) {
            item.description = "";
          }
          next.items[item.id] = item;
        }
      }
      if (changes.locationChanges.itemsRemoved) {
        for (const iId of changes.locationChanges.itemsRemoved) {
          delete next.items[iId];
        }
      }
    }
  }

  // 9. Automatic Dialogue and Scene Character Presence Sync
  const rawAny = rawChanges as any;
  detectAndMaterializeDialogueCharacters(
    rawAny.narrative || "",
    rawAny.narrativeBlocks,
    next,
    next.player.locationId
  );

  // 8. NPC Memory Updates
  if (changes.characterMemoryUpdates) {
    for (const update of changes.characterMemoryUpdates) {
      const npc = next.characters[update.characterId];
      if (npc) {
        npc.contextMemory = update.newMemory;
      }
    }
  }

  // 8.1 NPC Status Effect Updates
  if (changes.characterStatusUpdates) {
    for (const update of changes.characterStatusUpdates) {
      let npc = next.characters[update.characterId];
      if (npc) {
        if (update.statusesAdded) {
          for (const st of update.statusesAdded) {
            npc = addStatusToCharacter(npc, st);
          }
        }
        if (update.statusesRemoved) {
          for (const st of update.statusesRemoved) {
            npc = removeStatusFromCharacter(npc, st);
          }
        }
        next.characters[update.characterId] = npc;
      }
    }
  }

  // 8.5 NPC Property Updates (Names, Races, Descriptions, etc.)
  if (changes.characterPropertyUpdates) {
    for (const update of changes.characterPropertyUpdates) {
      const npc = next.characters[update.characterId];
      if (npc) {
        if (update.name) npc.name = update.name;
        if (update.race) {
          npc.race = update.race;
          npc.raceId = update.raceId || `race_${update.race.toLowerCase().replace(/[^a-z0-9а-яё]/gi, '_')}`;
        } else if (update.raceId) {
          npc.raceId = update.raceId;
        }
        if (update.subRaceId !== undefined) npc.subRaceId = update.subRaceId;
        if (update.patronDeityId !== undefined) npc.patronDeityId = update.patronDeityId;
        if (update.faction) {
          npc.faction = update.faction;
          npc.factionId = update.factionId || `faction_${update.faction.toLowerCase().replace(/[^a-z0-9а-яё]/gi, '_')}`;
        } else if (update.factionId) {
          npc.factionId = update.factionId;
        }
        if (update.description) npc.description = update.description;
        if (update.appearance) npc.appearance = update.appearance;
        if (update.personalityArchetype) npc.personalityArchetype = update.personalityArchetype;
        if (update.relationshipStatus) npc.relationshipStatus = update.relationshipStatus;
        if (update.aliases) npc.aliases = update.aliases;
        if (update.relationshipScales) npc.relationshipScales = update.relationshipScales;
        logger.info(`[ENGINE/NPC_PROPERTY] Updated NPC '${update.characterId}' attributes:`, update);
      }
    }
  }

  // 9. NPC Stats Changes
  if (Array.isArray(changes.npcStatsChanges)) {
    for (const update of changes.npcStatsChanges) {
      const npc = next.characters[update.npcId];
      if (npc) {
        const curHp = npc.stats.hp ?? 50;
        npc.stats.hp = Math.max(0, curHp + update.hpDelta);
        if (npc.stats.hp === 0) {
          npc.isAlive = false;
          if (!npc.statuses.includes("Погиб")) {
            npc.statuses.push("Погиб");
          }
        }
      }
    }
  }

  // 10. Faction Reputation Changes
  if (Array.isArray(changes.factionReputationChanges) && next.lore?.factions) {
    for (const update of changes.factionReputationChanges) {
      const faction = next.lore.factions[update.factionId];
      if (faction && typeof faction === "object") {
        faction.reputationWithPlayer = Math.max(-100, Math.min(100, (faction.reputationWithPlayer || 0) + update.reputationDelta));
      }
    }
  }

  // 12. Weather Updates
  if (changes.weatherChanges) {
    const locId = changes.weatherChanges.locationId || next.player.locationId;
    if (next.locations[locId]) {
      next.locations[locId].weather = changes.weatherChanges.weather;
      next.locations[locId].weatherEffect = changes.weatherChanges.weatherEffect;
    }
  }

  const worldDateStr = formatWorldDateString(next.worldDate || next.lore?.currentDate);

  // 13. New Quests Offered by NPCs / World Events (Status: "offered" awaiting player choice)
  if (changes.newQuestsOffered && changes.newQuestsOffered.length > 0) {
    if (!next.lore.quests) next.lore.quests = [];
    for (const rawOffer of changes.newQuestsOffered) {
      if (rawOffer && (rawOffer.title || rawOffer.id)) {
        reconcileQuestOffer(next, rawOffer, worldDateStr);
      }
    }
  }

  // 13.1 Quest Updates & Stage Progress
  if (changes.questUpdates && changes.questUpdates.length > 0) {
    if (!next.lore.quests) next.lore.quests = [];
    for (const qUp of changes.questUpdates) {
      if (qUp && (qUp.id || qUp.title)) {
        reconcileQuestProgress(next, qUp, worldDateStr);
      }
    }
  }

  // 14. Glossary Additions
  if (Array.isArray(changes.glossaryEntriesAdded)) {
    if (!next.lore.glossary) next.lore.glossary = {};
    for (const entry of changes.glossaryEntriesAdded) {
      next.lore.glossary[entry.term] = entry.definition;
    }
  }

  // 14.2 Deities Additions
  if (changes.deitiesAdded && changes.deitiesAdded.length > 0) {
    if (!next.lore.deities) next.lore.deities = [];
    for (const d of changes.deitiesAdded) {
      if (!next.lore.deities.find(existing => existing.id === d.id)) {
        next.lore.deities.push(d);
      }
    }
  }

  // 14.3 Factions Additions
  if (changes.factionsAdded && changes.factionsAdded.length > 0) {
    if (!next.lore.factions) next.lore.factions = {};
    for (const f of changes.factionsAdded) {
      if (!next.lore.factions[f.id]) {
        next.lore.factions[f.id] = f;
      }
    }
  }

  // 14.4 Races Additions
  if (changes.racesAdded && changes.racesAdded.length > 0) {
    if (!next.lore.races) next.lore.races = {};
    for (const r of changes.racesAdded) {
      if (!next.lore.races[r.id]) {
        next.lore.races[r.id] = r;
      }
    }
  }

  // 14.5 Timeline Events Additions
  if (changes.timelineEventsAdded && changes.timelineEventsAdded.length > 0) {
    if (!next.lore.timelineEvents) next.lore.timelineEvents = [];
    next.lore.timelineEvents.push(...changes.timelineEventsAdded);
  }

  // 14.6 NPC Relationships Additions
  if (changes.npcRelationshipsAdded && changes.npcRelationshipsAdded.length > 0) {
    if (!next.lore.npcRelationships) next.lore.npcRelationships = [];
    
    for (const newRel of changes.npcRelationshipsAdded) {
      const existingIdx = next.lore.npcRelationships.findIndex(
        r => (r.npc1Id === newRel.npc1Id && r.npc2Id === newRel.npc2Id) ||
             (r.npc1Id === newRel.npc2Id && r.npc2Id === newRel.npc1Id)
      );

      if (existingIdx !== -1) {
        next.lore.npcRelationships[existingIdx] = { ...next.lore.npcRelationships[existingIdx], ...newRel };
      } else {
        next.lore.npcRelationships.push(newRel);
      }
    }
  }

  // 14.7 Economic Mutations (Wallets, Shops, Currency Rates, Transactions, Macro Events)
  if (changes.walletChanges) {
    if (!next.player.wallet) next.player.wallet = {};
    for (const [currId, delta] of Object.entries(changes.walletChanges)) {
      next.player.wallet[currId] = Math.max(0, (next.player.wallet[currId] || 0) + delta);
    }
  }

  if (changes.npcWalletChanges) {
    for (const [npcId, walletDeltas] of Object.entries(changes.npcWalletChanges)) {
      const npc = next.characters[npcId];
      if (npc) {
        if (!npc.wallet) npc.wallet = {};
        for (const [currId, delta] of Object.entries(walletDeltas)) {
          npc.wallet[currId] = Math.max(0, (npc.wallet[currId] || 0) + delta);
        }
      }
    }
  }

  if (next.economy) {
    // Currency Rate Updates
    if (changes.currencyRateUpdates && changes.currencyRateUpdates.length > 0) {
      for (const update of changes.currencyRateUpdates) {
        const curr = next.economy.currencies[update.currencyId];
        if (curr) {
          curr.baseRate = update.newBaseRate;
          curr.rateHistory.push({
            timestamp: Date.now(),
            rate: update.newBaseRate,
            eventNote: update.eventNote || "Корректировка курса"
          });
        }
      }
    }

    // Shops Added
    if (changes.shopsAdded && changes.shopsAdded.length > 0) {
      for (const newShop of changes.shopsAdded) {
        next.economy.shops[newShop.id] = newShop;
        if (next.locations[newShop.locationId]) {
          const loc = next.locations[newShop.locationId];
          if (!loc.shopIds) loc.shopIds = [];
          if (!loc.shopIds.includes(newShop.id)) loc.shopIds.push(newShop.id);
        }
      }
    }

    // Shops Updated
    if (changes.shopsUpdated && changes.shopsUpdated.length > 0) {
      for (const sUp of changes.shopsUpdated) {
        const shop = next.economy.shops[sUp.id];
        if (shop) {
          if (sUp.merchantPurseChanges) {
            for (const [currId, delta] of Object.entries(sUp.merchantPurseChanges)) {
              shop.merchantPurse[currId] = Math.max(0, (shop.merchantPurse[currId] || 0) + delta);
            }
          }
          if (sUp.itemsAdded && sUp.itemsAdded.length > 0) {
            shop.inventory.push(...sUp.itemsAdded);
          }
          if (sUp.itemsRemoved && sUp.itemsRemoved.length > 0) {
            shop.inventory = shop.inventory.filter(i => !sUp.itemsRemoved!.includes(i.itemId));
          }
          if (sUp.haggleStatus) {
            shop.haggleStatus = sUp.haggleStatus;
          }
        }
      }
    }

    // Transactions Added
    if (changes.economicTransactionsAdded && changes.economicTransactionsAdded.length > 0) {
      next.economy.transactions.unshift(...changes.economicTransactionsAdded);
    }

    // Macroeconomic Events Added
    if (changes.macroeconomicEventsAdded && changes.macroeconomicEventsAdded.length > 0) {
      for (const macroEvent of changes.macroeconomicEventsAdded) {
        triggerMacroeconomicEvent(next, macroEvent);
      }
    }
  }

  // 15. Time Advance
  next.worldDate = advanceWorldTime(next.worldDate, changes.advanceHours || 1);
  if (next.lore) {
    next.lore.currentDate = next.worldDate;
  }

  return normalizeGameState(next)!;
}

/**
 * Pick up item from ground into inventory.
 */
export function pickupItem(state: GameState, itemId: string): GameState {
  const next: GameState = JSON.parse(JSON.stringify(state));
  const item = next.items[itemId];
  if (!item) {
    logger.error(`[ERROR in Action/PickupItem] Item '${itemId}' does not exist in items dictionary!`);
    return state;
  }
  if (item.locationId !== next.player.locationId) {
    logger.error(`[ERROR in Action/PickupItem] Item '${itemId}' (${item.name}) is at location '${item.locationId}', but player is at '${next.player.locationId}'!`);
    return state;
  }
  item.locationId = undefined;
  item.ownerId = next.player.id;
  logger.info(`Player picked up item: ${item.name}`);
  return normalizeGameState(next)!;
}

/**
 * Drop item from inventory onto current location ground.
 */
export function dropItem(state: GameState, itemId: string): GameState {
  const next: GameState = JSON.parse(JSON.stringify(state));
  const item = next.items[itemId];
  if (!item) {
    logger.error(`[ERROR in Action/DropItem] Item '${itemId}' does not exist!`);
    return state;
  }
  if (item.ownerId !== next.player.id) {
    logger.error(`[ERROR in Action/DropItem] Item '${itemId}' (${item.name}) is not owned by player (owner: '${item.ownerId}')!`);
    return state;
  }

  // Unequip if currently equipped
  if (next.player.equipment) {
    for (const [slot, eqId] of Object.entries(next.player.equipment)) {
      if (eqId === itemId) {
        (next.player.equipment as any)[slot] = undefined;
      }
    }
  }

  item.ownerId = undefined;
  item.locationId = next.player.locationId;
  logger.info(`Player dropped item: ${item.name}`);
  return normalizeGameState(next)!;
}

/**
 * Equip or unequip an item.
 */
export function toggleEquipItem(state: GameState, itemId: string, slot?: EquipSlot): GameState {
  return toggleEquipCharacterItem(state, "player", itemId, slot);
}

/**
 * Equip or unequip an item for a specific character (Player or NPC).
 */
export function toggleEquipCharacterItem(state: GameState, characterId: string, itemId: string, slot?: EquipSlot): GameState {
  const next: GameState = JSON.parse(JSON.stringify(state));
  const item = next.items[itemId];
  if (!item) {
    logger.error(`[ERROR in Action/ToggleEquipCharacter] Item '${itemId}' does not exist!`);
    return state;
  }

  const char = characterId === "player" || characterId === next.player.id ? next.player : next.characters[characterId];
  if (!char) {
    logger.error(`[ERROR in Action/ToggleEquipCharacter] Character '${characterId}' does not exist!`);
    return state;
  }

  if (!char.equipment) char.equipment = {};
  const targetSlot: EquipSlot = slot || item.equipSlot || (item.type === "weapon" ? "mainHand" : item.type === "armor" ? "chest" : "accessory");

  if (char.equipment[targetSlot] === itemId) {
    char.equipment[targetSlot] = undefined;
    item.isEquipped = false;
    logger.info(`Unequipped ${item.name} from ${char.name} slot ${targetSlot}`);
  } else {
    char.equipment[targetSlot] = itemId;
    item.ownerId = char.id;
    item.isEquipped = true;
    logger.info(`Equipped ${item.name} on ${char.name} in slot ${targetSlot}`);
  }

  return normalizeGameState(next)!;
}

/**
 * Creates a new item template/instance in relational items store and equips it on a character.
 */
export function createAndEquipItemOnCharacter(
  state: GameState, 
  characterId: string, 
  itemData: Partial<Item> & { name: string }
): GameState {
  const next: GameState = JSON.parse(JSON.stringify(state));
  const char = characterId === "player" || characterId === next.player.id ? next.player : next.characters[characterId];
  if (!char) return state;

  const itemId = itemData.id || `item_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const targetSlot: EquipSlot = itemData.equipSlot || itemData.slot || (itemData.type === "weapon" ? "mainHand" : itemData.type === "armor" ? "chest" : "accessory");

  const newItem: Item = {
    id: itemId,
    name: itemData.name,
    description: itemData.description || `Экипировка: ${itemData.name}`,
    type: itemData.type || "armor",
    equipSlot: targetSlot,
    slot: targetSlot,
    statModifiers: itemData.statModifiers || {},
    statusEffectsProvided: itemData.statusEffectsProvided || [],
    ownerId: char.id,
    isEquipped: true,
    value: itemData.value || 50
  };

  next.items[itemId] = newItem;
  if (!char.equipment) char.equipment = {};
  char.equipment[targetSlot] = itemId;

  logger.info(`Created and equipped item '${newItem.name}' on character '${char.name}' in slot '${targetSlot}'.`);
  return normalizeGameState(next)!;
}

/**
 * Toggle whether an NPC is a companion in the player's party.
 */
export function toggleCompanionRecruitment(state: GameState, npcId: string): GameState {
  const next: GameState = JSON.parse(JSON.stringify(state));
  const npc = next.characters[npcId];
  if (!npc) {
    logger.error(`[ERROR in Action/ToggleCompanion] Character '${npcId}' does not exist!`);
    return state;
  }

  const isCurrentlyCompanion = Boolean(npc.isCompanion);
  npc.isCompanion = !isCurrentlyCompanion;
  
  if (npc.isCompanion) {
    npc.locationId = next.player.locationId;
    npc.statuses = Array.from(new Set([...npc.statuses, "В отряде"]));
    logger.info(`NPC '${npc.name}' joined player party as companion.`);
  } else {
    npc.statuses = npc.statuses.filter(s => s !== "В отряде");
    logger.info(`NPC '${npc.name}' left player party.`);
  }

  return normalizeGameState(next)!;
}

/**
 * Simulates autonomous world tick: NPC movements between adjacent locations,
 * weather progression, and time passage.
 */
export function simulateWorldTick(state: GameState, hoursPassed = 1): GameState {
  const next: GameState = JSON.parse(JSON.stringify(state));

  // 1. Advance World Time
  next.worldDate = advanceWorldTime(next.worldDate, hoursPassed);

  // 2. Move companions along with player
  for (const char of Object.values(next.characters)) {
    if (char.isCompanion && char.isAlive !== false) {
      char.locationId = next.player.locationId;
    }
  }

  // 3. Autonomous non-companion NPC movements (15% chance per tick)
  const locationIds = Object.keys(next.locations);
  if (locationIds.length > 1) {
    for (const char of Object.values(next.characters)) {
      if (!char.isCompanion && char.isAlive !== false && Math.random() < 0.15) {
        const curLoc = next.locations[char.locationId];
        if (curLoc && curLoc.connections.length > 0) {
          const targetLocId = curLoc.connections[Math.floor(Math.random() * curLoc.connections.length)];
          if (next.locations[targetLocId]) {
            char.locationId = targetLocId;
            logger.info(`Autonomous movement: NPC '${char.name}' moved to '${next.locations[targetLocId].name}'`);
          }
        }
      }
    }
  }

  // 4. Weather progression per location (20% chance)
  const weatherCycles: Record<string, string[]> = {
    "Ясное небо": ["Переменная облачность", "Легкий бриз"],
    "Переменная облачность": ["Ясное небо", "Пасмурно", "Мелкий дождь"],
    "Пасмурно": ["Мелкий дождь", "Пепельный туман", "Гроза"],
    "Мелкий дождь": ["Гроза", "Пасмурно", "Ясное небо"],
    "Гроза": ["Пасмурно", "Проливной ливень"],
    "Пепельный туман": ["Легкий бриз", "Пасмурно"],
    "Дождь из пыльцы фей": ["Ясное небо", "Звездная дымка"]
  };

  for (const loc of Object.values(next.locations)) {
    if (Math.random() < 0.20 && loc.weather) {
      const options = weatherCycles[loc.weather] || ["Ясное небо", "Пасмурно"];
      const newWeather = options[Math.floor(Math.random() * options.length)];
      loc.weather = newWeather;
    }
  }

  return normalizeGameState(next)!;
}

/**
 * Respawns a new player character in an existing living world when the hero dies.
 */
export function respawnNewPlayerInWorld(
  state: GameState, 
  newHero: {
    name: string;
    race?: string;
    archetype?: string;
    appearance?: string;
    description?: string;
  }
): GameState {
  const next: GameState = JSON.parse(JSON.stringify(state));

  // Reset player identity while keeping locations, lore, NPCs, history intact
  next.player = {
    id: "player",
    name: newHero.name || "Новый Преемник",
    appearance: newHero.appearance || "Странник в дорожном плаще",
    description: newHero.description || `Новый герой, прибывший в ${next.lore.worldName || "этот мир"} после гибели предшественника.`,
    race: newHero.race || "Человек",
    archetype: newHero.archetype || "Авантюрист",
    stats: {
      hp: 100,
      maxHp: 100,
      stamina: 50,
      strength: 10,
      agility: 10,
      intelligence: 10
    },
    statuses: [],
    locationId: Object.keys(next.locations)[0] || "loc_start",
    contextMemory: `Я прибыл в этот мир недавно. Похоже, здесь происходили бурное события.`,
    equipment: {},
    isAlive: true
  };

  logger.info(`New hero '${next.player.name}' spawned in living world.`);
  return normalizeGameState(next)!;
}

/**
 * Move player to connected location.
 */
export function travelToLocation(state: GameState, targetLocId: string): GameState {
  if (!state.locations[targetLocId]) {
    logger.error(`[ERROR in Action/Travel] Target location '${targetLocId}' does not exist in locations map! Available: ${Object.keys(state.locations).join(", ")}`);
    return state;
  }
  const curLoc = state.locations[state.player.locationId];
  if (curLoc && !curLoc.connections.includes(targetLocId)) {
    logger.warn(`[WARN in Action/Travel] Moving to non-adjacent location '${targetLocId}' from '${state.player.locationId}'. Allowed via direct travel override.`);
  }

  let next: GameState = JSON.parse(JSON.stringify(state));
  next.player.locationId = targetLocId;
  next.locations[targetLocId].visited = true;

  // Simulate world tick on travel
  next = simulateWorldTick(next, 1);

  logger.info(`Player traveled to location ${targetLocId} (${next.locations[targetLocId].name})`);
  return normalizeGameState(next)!;
}

/**
 * Accepts a pending location transition proposal.
 * Moves the player and any accompanying companions into the destination location.
 */
export function acceptLocationProposalInState(state: GameState, proposalId?: string): GameState {
  const proposal = state.pendingLocationProposal;
  if (!proposal) {
    logger.warn("[WARN in Action/Transition] No pending location proposal to accept.");
    return state;
  }
  if (proposalId && proposal.id !== proposalId) {
    logger.warn(`[WARN in Action/Transition] Proposal ID mismatch: expected '${proposal.id}', got '${proposalId}'.`);
  }

  let next: GameState = JSON.parse(JSON.stringify(state));
  const targetId = proposal.targetLocationId;

  // Make sure location exists
  if (!next.locations[targetId]) {
    next.locations[targetId] = {
      id: targetId,
      name: proposal.targetLocationName,
      description: `Локация: ${proposal.targetLocationName}.`,
      connections: next.player.locationId ? [next.player.locationId] : [],
      visited: true
    };
  }

  const prevLocId = next.player.locationId;
  const prevLocName = next.locations[prevLocId]?.name || "предыдущей локации";
  const targetLocName = proposal.targetLocationName || next.locations[targetId]?.name || "Новая локация";

  // Move player
  next.player.locationId = targetId;
  next.locations[targetId].visited = true;

  // Move accompanying companions
  const movedCompanions: string[] = [];
  const movedCharactersSet = new Set<string>();

  if (Array.isArray(proposal.accompanyingCharacterIds)) {
    for (const cId of proposal.accompanyingCharacterIds) {
      if (next.characters[cId]) {
        next.characters[cId].locationId = targetId;
        movedCompanions.push(next.characters[cId].name);
        movedCharactersSet.add(cId);
      }
    }
  }

  // Handle Inviter / Guide NPC (who may be a stranger, guide, guard, or companion)
  let inviterName = proposal.inviterCharacterName || null;
  let isInviterStranger = Boolean(proposal.isStranger);

  if (proposal.inviterCharacterId && next.characters[proposal.inviterCharacterId]) {
    const inviterChar = next.characters[proposal.inviterCharacterId];
    inviterName = inviterChar.name;
    if (proposal.isStranger === undefined) {
      isInviterStranger = !inviterChar.isCompanion;
    }
    // Also move the inviter NPC to the destination location so they are present there
    inviterChar.locationId = targetId;
    movedCharactersSet.add(proposal.inviterCharacterId);
  }

  // Clear pending proposal
  next.pendingLocationProposal = null;

  // Format transition narrative message
  const companionsOnly = movedCompanions.filter(name => name !== inviterName);
  let travelMessage = "";

  if (inviterName && isInviterStranger) {
    if (companionsOnly.length > 0) {
      travelMessage = `🚶‍♂️ Вы согласились последовать за **${inviterName}** и направились в: **${targetLocName}** вместе со своими спутниками (**${companionsOnly.join(", ")}**).`;
    } else {
      travelMessage = `🚶‍♂️ Вы согласились последовать за **${inviterName}** и прибыли в: **${targetLocName}**.`;
    }
  } else if (movedCompanions.length > 0) {
    travelMessage = `🚶‍♂️ Вы отправились из «${prevLocName}» и направились в: **${targetLocName}** вместе с: **${movedCompanions.join(", ")}**.`;
  } else {
    travelMessage = `🚶‍♂️ Вы отправились из «${prevLocName}» и прибыли в: **${targetLocName}**.`;
  }

  const travelEntry: any = {
    id: `hist_trans_${Date.now()}`,
    role: "narrator",
    type: "system",
    speaker: "Перемещение",
    content: travelMessage,
    text: travelMessage,
    timestamp: Date.now(),
    locationName: targetLocName
  };
  next.history.push(travelEntry);

  // Tick world time slightly
  next = simulateWorldTick(next, 1);
  return normalizeGameState(next)!;
}

/**
 * Declines a pending location transition proposal.
 * Leaves the player at their current location and clears the proposal.
 */
export function declineLocationProposalInState(state: GameState, proposalId?: string): GameState {
  const proposal = state.pendingLocationProposal;
  if (!proposal) {
    return state;
  }
  if (proposalId && proposal.id !== proposalId) {
    logger.warn(`[WARN in Action/Transition] Proposal ID mismatch on decline.`);
  }

  const next: GameState = JSON.parse(JSON.stringify(state));
  const curLocName = next.locations[next.player.locationId]?.name || "текущей локации";
  const targetName = proposal.targetLocationName || "другую локацию";
  const inviterName = proposal.inviterCharacterName || (proposal.inviterCharacterId ? next.characters[proposal.inviterCharacterId]?.name : null);

  next.pendingLocationProposal = null;

  let declineMessage = "";
  if (inviterName) {
    declineMessage = `🛑 Вы решили не следовать за **${inviterName}** и остались в: «${curLocName}».`;
  } else {
    declineMessage = `🛑 Вы решили остаться в «${curLocName}» и повременить с переходом в «${targetName}».`;
  }

  const declineEntry: any = {
    id: `hist_trans_declined_${Date.now()}`,
    role: "narrator",
    type: "system",
    speaker: "Выбор пути",
    content: declineMessage,
    text: declineMessage,
    timestamp: Date.now(),
    locationName: curLocName
  };
  next.history.push(declineEntry);

  return normalizeGameState(next)!;
}

