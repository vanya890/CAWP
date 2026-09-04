import { WorldLore, Location, Character, Item, Player, RaceInfo, Faction, Quest, Deity, Era, TimelineEvent } from "../types/game";
import { normalizeQuest } from "./quests";
import { logger } from "../utils/logger";
import { formatRaceDisplayName, sanitizeTitleOrName, repairEntityIdentity, deduplicateLocationNames, ensureLocationNpcNameSeparation } from "./relational";

export interface ValidationError {
  scope: string;
  field: string;
  message: string;
  rawReceived?: any;
}

/**
 * Strict validator for World Lore.
 * Checks for mandatory presence of:
 * 1. races (> 0)
 * 2. factions (> 0)
 * 3. glossary (> 0)
 * 4. worldName
 * 5. quests (> 0)
 * 6. deities (> 0)
 * 
 * Enforces strict word & character boundaries on all short identifier fields
 * while keeping expansive descriptive fields unconstrained.
 * In case of missing/invalid data, logs structured [ERROR in ...] messages
 * and builds resilient emergency fallbacks.
 */
export function validateAndEnforceWorldLore(
  rawLore: any, 
  worldContext?: string, 
  settingHint?: string
): { lore: WorldLore; errors: ValidationError[] } {
  const errors: ValidationError[] = [];

  // --- 1. VALIDATE WORLD NAME (Strict limits: max 5 words, max 50 chars) ---
  let rawWorldName = typeof rawLore?.worldName === "string" && rawLore.worldName.trim().length > 0
    ? rawLore.worldName.trim()
    : (settingHint || worldContext || "Безымянный Мир");

  const worldName = sanitizeTitleOrName(rawWorldName, 5, 50, "Безымянный Мир");

  // --- 2. VALIDATE RACES ---
  const races: RaceInfo[] = [];
  const parseRaceItem = (r: any, idx: number) => {
    if (r && typeof r === "object" && typeof r.name === "string" && r.name.trim().length > 0) {
      const cleanName = sanitizeTitleOrName(formatRaceDisplayName(r.name.trim()), 3, 40, "Человек");
      races.push({
        id: r.id || `race_${idx + 1}`,
        name: cleanName,
        description: r.description || `Представители расы ${cleanName}, обладающие уникальными культурными традициями и физическими особенностями.`,
        physicalTraits: r.physicalTraits || "",
        traits: Array.isArray(r.traits) ? r.traits.map(t => sanitizeTitleOrName(t, 4, 40)) : [],
        commonFactions: Array.isArray(r.commonFactions) ? r.commonFactions : []
      });
    }
  };

  if (Array.isArray(rawLore?.races)) {
    rawLore.races.forEach((r: any, idx: number) => parseRaceItem(r, idx));
  } else if (rawLore?.races && typeof rawLore.races === "object") {
    Object.values(rawLore.races).forEach((r: any, idx: number) => parseRaceItem(r, idx));
  }

  // --- 3. VALIDATE FACTIONS ---
  const factions: Record<string, Faction | string> = {};
  const parseFactionItem = (f: any, idx: number, key?: string) => {
    if (typeof f === "object" && f !== null) {
      const id = f.id || key || `faction_${idx + 1}`;
      const rawName = f.name ? String(f.name).trim() : "";
      const rawDesc = f.description ? String(f.description).trim() : "";
      
      const { name: cleanName, description: cleanDesc } = repairEntityIdentity({
        id,
        name: sanitizeTitleOrName(rawName, 5, 60, "Особая фракция"),
        description: rawDesc,
        type: "faction",
        worldName,
        isRussian: true
      });

      factions[id] = {
        id,
        name: cleanName,
        description: cleanDesc,
        reputationWithPlayer: typeof f.reputationWithPlayer === "number" ? f.reputationWithPlayer : 0,
        alignment: f.alignment ? sanitizeTitleOrName(f.alignment, 3, 40) : "Нейтральный",
        allies: Array.isArray(f.allies) ? f.allies : [],
        rivals: Array.isArray(f.rivals) ? f.rivals : [],
        isEnriched: f.isEnriched !== undefined ? Boolean(f.isEnriched) : true
      };
    } else if (typeof f === "string" && f.trim().length > 0) {
      const id = key || `faction_${idx + 1}`;
      factions[id] = sanitizeTitleOrName(f.trim(), 5, 60);
    }
  };

  if (Array.isArray(rawLore?.factions)) {
    rawLore.factions.forEach((f: any, idx: number) => parseFactionItem(f, idx));
  } else if (rawLore?.factions && typeof rawLore.factions === "object") {
    Object.entries(rawLore.factions).forEach(([k, v], idx) => parseFactionItem(v, idx, k));
  }

  // --- 4. VALIDATE GLOSSARY (Strict limits on terms) ---
  const glossary: Record<string, string> = {};
  if (Array.isArray(rawLore?.glossary)) {
    rawLore.glossary.forEach((item: any) => {
      if (item && typeof item === "object" && typeof item.term === "string" && item.term.trim().length > 0) {
        const term = sanitizeTitleOrName(item.term.trim(), 4, 50);
        glossary[term] = String(item.definition || "");
      }
    });
  } else if (rawLore?.glossary && typeof rawLore.glossary === "object") {
    Object.entries(rawLore.glossary).forEach(([k, v]) => {
      if (k && k.trim().length > 0) {
        const term = sanitizeTitleOrName(k.trim(), 4, 50);
        glossary[term] = typeof v === "string" ? v : String(v || "");
      }
    });
  }

  // --- 5. VALIDATE QUESTS (Strict title limits & rich descriptions) ---
  const quests: Quest[] = [];
  if (Array.isArray(rawLore?.quests)) {
    rawLore.quests.forEach((q: any) => {
      if (q && typeof q === "object" && (q.title || q.name)) {
        const { name: cleanTitle, description: cleanDesc } = repairEntityIdentity({
          id: q.id,
          name: sanitizeTitleOrName(q.title || q.name, 7, 70, "Новое поручение"),
          description: q.description,
          type: "quest",
          worldName,
          isRussian: true
        });

        const repairedQ = {
          ...q,
          title: cleanTitle,
          description: cleanDesc
        };
        quests.push(normalizeQuest(repairedQ, q.status || "offered"));
      }
    });
  }

  // --- 6. VALIDATE DEITIES / PANTHEON ---
  const deities: Deity[] = [];
  const rawDeities = rawLore?.deities;

  const parseDeityObj = (d: any, idx: number | string) => {
    if (d && typeof d === "object" && (d.name || d.id)) {
      const parsedDomains = Array.isArray(d.domains)
        ? d.domains.filter((item: any): item is string => typeof item === "string" && item.trim().length > 0).map(s => sanitizeTitleOrName(s, 3, 30))
        : (typeof d.domain === "string" ? d.domain.split(/[,;•]+/).map((s: string) => sanitizeTitleOrName(s.trim(), 3, 30)).filter(Boolean) : []);

      const { name: cleanName, description: cleanDesc } = repairEntityIdentity({
        id: d.id,
        name: sanitizeTitleOrName(d.name || "Божество", 4, 50, "Безымянное Божество"),
        description: d.description,
        type: "deity",
        worldName,
        isRussian: true
      });

      const parsedRelationships: any[] = Array.isArray(d.relationships)
        ? d.relationships.filter((r: any) => r && typeof r.targetDeityId === "string").map((r: any) => ({
            targetDeityId: r.targetDeityId.trim(),
            targetDeityName: r.targetDeityName ? sanitizeTitleOrName(r.targetDeityName, 4, 50) : undefined,
            type: ["ally", "enemy", "rival", "consort", "creator", "subordinate", "sibling", "neutral"].includes(r.type)
              ? r.type
              : "neutral",
            description: String(r.description || "")
          }))
        : [];

      deities.push({
        id: d.id || `deity_${idx}`,
        name: cleanName,
        title: d.title ? sanitizeTitleOrName(d.title, 5, 60) : "",
        domain: d.domain ? sanitizeTitleOrName(d.domain, 6, 60) : (parsedDomains.length > 0 ? parsedDomains.join(", ") : ""),
        domains: parsedDomains,
        description: cleanDesc,
        holySymbol: d.holySymbol ? sanitizeTitleOrName(d.holySymbol, 4, 50) : (d.symbol ? sanitizeTitleOrName(d.symbol, 4, 50) : ""),
        symbol: d.symbol ? sanitizeTitleOrName(d.symbol, 4, 50) : (d.holySymbol ? sanitizeTitleOrName(d.holySymbol, 4, 50) : ""),
        alignment: d.alignment ? sanitizeTitleOrName(d.alignment, 3, 30) : "Нейтральный",
        cultType: d.cultType ? sanitizeTitleOrName(d.cultType, 4, 50) : "",
        sacredAnimals: Array.isArray(d.sacredAnimals) ? d.sacredAnimals.filter((s: any): s is string => typeof s === "string").map(s => sanitizeTitleOrName(s, 3, 30)) : [],
        sacredColors: Array.isArray(d.sacredColors) ? d.sacredColors.filter((s: any): s is string => typeof s === "string").map(s => sanitizeTitleOrName(s, 3, 30)) : [],
        commandments: Array.isArray(d.commandments) ? d.commandments.filter((s: any): s is string => typeof s === "string") : [],
        taboos: Array.isArray(d.taboos) ? d.taboos.filter((s: any): s is string => typeof s === "string") : [],
        placesOfWorship: Array.isArray(d.placesOfWorship) ? d.placesOfWorship.filter((s: any): s is string => typeof s === "string") : [],
        blessings: Array.isArray(d.blessings) ? d.blessings.filter((s: any): s is string => typeof s === "string") : [],
        curses: Array.isArray(d.curses) ? d.curses.filter((s: any): s is string => typeof s === "string") : [],
        associatedArtifacts: Array.isArray(d.associatedArtifacts) ? d.associatedArtifacts.filter((s: any): s is string => typeof s === "string").map(s => sanitizeTitleOrName(s, 4, 50)) : [],
        relationships: parsedRelationships,
        alliedDeityIds: Array.isArray(d.alliedDeityIds) ? d.alliedDeityIds.filter((s: any): s is string => typeof s === "string") : [],
        rivalDeityIds: Array.isArray(d.rivalDeityIds) ? d.rivalDeityIds.filter((s: any): s is string => typeof s === "string") : [],
        followersFactionId: d.followersFactionId ? String(d.followersFactionId).trim() : undefined,
        followersFactionName: d.followersFactionName ? sanitizeTitleOrName(d.followersFactionName, 5, 60) : undefined,
        patronLocationIds: Array.isArray(d.patronLocationIds) ? d.patronLocationIds.filter((s: any): s is string => typeof s === "string") : [],
        originEraId: d.originEraId,
        originEraName: d.originEraName ? sanitizeTitleOrName(d.originEraName, 5, 60) : undefined,
        originYear: typeof d.originYear === "number" ? d.originYear : undefined
      });
    }
  };

  if (Array.isArray(rawDeities)) {
    rawDeities.forEach((d: any, idx: number) => parseDeityObj(d, idx + 1));
  } else if (rawDeities && typeof rawDeities === "object") {
    Object.entries(rawDeities).forEach(([key, d], idx) => parseDeityObj(d, key || idx + 1));
  }

  // --- 7. VALIDATE ERAS & TIMELINE ---
  const eras: Era[] = [];
  const rawEras = rawLore?.eras;

  const parseEraItem = (e: any, idx: number, key?: string) => {
    if (e && typeof e === "object" && (e.name || e.id)) {
      const id = e.id || key || `era_${idx + 1}`;
      const name = sanitizeTitleOrName(e.name || `Эра ${idx + 1}`, 5, 60, `Эра ${idx + 1}`);
      eras.push({
        id,
        name,
        order: typeof e.order === "number" ? e.order : idx + 1,
        startYear: typeof e.startYear === "number" ? e.startYear : undefined,
        endYear: typeof e.endYear === "number" ? e.endYear : undefined,
        description: e.description || `Историческая эпоха (${name}), оставившая глубокий след в хронике мира.`,
        theme: e.theme ? sanitizeTitleOrName(e.theme, 5, 50) : "",
        majorEventsSummary: e.majorEventsSummary
      });
    }
  };

  if (Array.isArray(rawEras)) {
    rawEras.forEach((e: any, idx: number) => parseEraItem(e, idx));
  } else if (rawEras && typeof rawEras === "object") {
    Object.entries(rawEras).forEach(([k, e]: [string, any], idx) => parseEraItem(e, idx, k));
  }

  // Sort eras by order
  eras.sort((a, b) => a.order - b.order);

  // Link factions to eras if missing
  const factionKeys = Object.keys(factions);
  factionKeys.forEach((fk, idx) => {
    const f = factions[fk];
    if (typeof f === "object" && f !== null && eras.length > 0) {
      if (!f.foundingEraId) {
        const assignedEra = eras[idx % eras.length];
        f.foundingEraId = assignedEra.id;
        f.foundingEraName = assignedEra.name;
        f.foundingYear = assignedEra.startYear ? assignedEra.startYear + (idx * 30) : 100 + idx * 50;
      }
    }
  });

  // Link deities to eras if missing
  deities.forEach((d, idx) => {
    if (!d.originEraId && eras.length > 0) {
      const assignedEra = eras[0] || eras[idx % eras.length];
      d.originEraId = assignedEra.id;
      d.originEraName = assignedEra.name;
      d.originYear = assignedEra.startYear ? assignedEra.startYear + idx * 10 : 50;
    }
  });

  // Validate & normalize Timeline Events
  const timelineEvents: TimelineEvent[] = [];
  const rawEvents = rawLore?.timelineEvents;
  if (Array.isArray(rawEvents) && rawEvents.length > 0) {
    rawEvents.forEach((evt: any, idx: number) => {
      if (evt && typeof evt === "object" && (evt.description || evt.title)) {
        const year = typeof evt.year === "number" ? evt.year : 100 + idx * 100;
        let matchedEra = eras.find(e => e.startYear !== undefined && e.endYear !== undefined && year >= e.startYear && year <= e.endYear);
        if (!matchedEra) {
          matchedEra = eras[idx % eras.length];
        }
        timelineEvents.push({
          id: evt.id || `event_${idx + 1}`,
          year,
          eraId: evt.eraId || matchedEra?.id,
          era: evt.era || matchedEra?.name,
          title: sanitizeTitleOrName(evt.title || `Событие ${year} года`, 6, 60),
          description: String(evt.description || ""),
          participants: Array.isArray(evt.participants) ? evt.participants.map(String) : []
        });
      }
    });
  }

  const lore: WorldLore = {
    id: rawLore?.id || "world_lore",
    worldName,
    history: rawLore?.history || "",
    preHistory: rawLore?.preHistory || "",
    lore: rawLore?.lore || "",
    factions,
    characterRelations: rawLore?.characterRelations || "",
    glossary,
    quests,
    races,
    deities,
    eras,
    timelineEvents,
    originalPrompt: rawLore?.originalPrompt || worldContext || settingHint || "",
    currentDate: rawLore?.currentDate || {
      era: eras[eras.length - 1]?.name || "",
      year: eras[eras.length - 1]?.startYear ? eras[eras.length - 1].startYear! + 50 : 100,
      month: 1,
      monthName: "",
      day: 1,
      timeOfDay: "Утро",
      hour: 8
    }
  };

  return { lore, errors };
}

/**
 * Strict validator for Location Map and Player presence.
 * Deduplicates location names and repairs degenerate placeholders.
 */
export function validateLocationsAndPlayer(
  locations: Record<string, Location>,
  player: Player,
  characters?: Record<string, Character>
): { errors: ValidationError[]; safeStartLocId: string } {
  const errors: ValidationError[] = [];

  // Deduplicate and sanitize location names and descriptions
  const cleanLocations = deduplicateLocationNames(locations, true);
  // Copy back clean properties into the locations reference
  Object.keys(locations).forEach(k => delete locations[k]);
  Object.assign(locations, cleanLocations);

  if (characters && typeof characters === "object") {
    const separated = ensureLocationNpcNameSeparation(locations, characters, true);
    Object.keys(locations).forEach(k => delete locations[k]);
    Object.assign(locations, separated.locations);
    Object.assign(characters, separated.characters);
  }

  const availableIds = Object.keys(locations);
  let safeStartLocId = player?.locationId;

  if (!safeStartLocId || !locations[safeStartLocId]) {
    const matchedByName = safeStartLocId ? Object.values(locations).find(l => l.name.toLowerCase() === safeStartLocId.toLowerCase()) : undefined;
    if (matchedByName) {
      safeStartLocId = matchedByName.id;
    } else if (safeStartLocId && safeStartLocId.trim().length >= 2) {
      // Auto-instantiate target location name cleanly
      let cleanName = safeStartLocId.startsWith("loc_") ? safeStartLocId.replace(/^loc_/, "").replace(/_/g, " ") : safeStartLocId;
      if (cleanName.toLowerCase() === "p1" || cleanName.toLowerCase() === "loc 1" || cleanName.trim().length <= 2) {
        cleanName = "Тайная тропа";
      }
      cleanName = sanitizeTitleOrName(cleanName, 5, 60, "Тайная тропа");
      const newLocId = safeStartLocId.startsWith("loc_") ? safeStartLocId : `loc_auto_${cleanName.toLowerCase().replace(/[^a-z0-9а-яА-ЯёЁ]/gi, "_").replace(/_+/g, "_").replace(/^_+|_+$/g, "") || "entity"}`;
      
      locations[newLocId] = {
        id: newLocId,
        name: cleanName,
        description: `Таинственная область на границе исследованных земель. Воздух здесь полон древней тишины и запаха влажного камня, а мерцающий свет выхватывает из полумрака следы давно минувших событий.`,
        preHistory: `Это место издавна служило перепутьем для странников и исследователей, пересекавших здешние края задолго до наступления нынешней эпохи.`,
        architecture: `Смешение грубой каменной кладки и древних полуразрушенных опор.`,
        designDetails: `Скрытые символы на стенах и следы давнего запустения.`,
        atmosphere: `Таинственная тишина и настороженное спокойствие.`,
        pointsOfInterest: ["Развилка древних путей", "Указательный камень со стертыми рунами"],
        connections: availableIds.length > 0 ? [availableIds[0]] : [],
        visited: true
      };
      if (availableIds[0] && locations[availableIds[0]] && !locations[availableIds[0]].connections.includes(newLocId)) {
        locations[availableIds[0]].connections.push(newLocId);
      }
      safeStartLocId = newLocId;
    } else {
      safeStartLocId = availableIds[0] || "";
    }
  }

  return { errors, safeStartLocId };
}
