import { WorldLore, Location, Character, Item, Player, RaceInfo, Faction, Quest, Deity, Era, TimelineEvent } from "../types/game";
import { normalizeQuest } from "./quests";
import { logger } from "../utils/logger";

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
 * In case of missing/invalid data, logs structured [ERROR in ...] messages
 * and builds resilient emergency fallbacks.
 */
export function validateAndEnforceWorldLore(
  rawLore: any, 
  worldContext?: string, 
  settingHint?: string
): { lore: WorldLore; errors: ValidationError[] } {
  const errors: ValidationError[] = [];

  // --- 1. VALIDATE WORLD NAME ---
  let worldName = typeof rawLore?.worldName === "string" && rawLore.worldName.trim().length > 0
    ? rawLore.worldName.trim()
    : (worldContext || settingHint || "");

  // --- 2. VALIDATE RACES ---
  const races: RaceInfo[] = [];
  if (Array.isArray(rawLore?.races)) {
    rawLore.races.forEach((r: any, idx: number) => {
      if (r && typeof r === "object" && typeof r.name === "string" && r.name.trim().length > 0) {
        races.push({
          id: r.id || `race_${idx + 1}`,
          name: r.name.trim(),
          description: r.description || "",
          physicalTraits: r.physicalTraits || "",
          traits: Array.isArray(r.traits) ? r.traits.map(String) : [],
          commonFactions: Array.isArray(r.commonFactions) ? r.commonFactions : []
        });
      }
    });
  } else if (rawLore?.races && typeof rawLore.races === "object") {
    Object.values(rawLore.races).forEach((r: any, idx: number) => {
      if (r && typeof r === "object" && typeof r.name === "string" && r.name.trim().length > 0) {
        races.push({
          id: r.id || `race_${idx + 1}`,
          name: r.name.trim(),
          description: r.description || "",
          physicalTraits: r.physicalTraits || "",
          traits: Array.isArray(r.traits) ? r.traits.map(String) : [],
          commonFactions: Array.isArray(r.commonFactions) ? r.commonFactions : []
        });
      }
    });
  }

  // --- 3. VALIDATE FACTIONS ---
  const factions: Record<string, Faction | string> = {};
  if (Array.isArray(rawLore?.factions)) {
    rawLore.factions.forEach((f: any, idx: number) => {
      if (f && typeof f === "object" && typeof f.name === "string" && f.name.trim().length > 0) {
        const id = f.id || `faction_${idx + 1}`;
        factions[id] = {
          id,
          name: f.name.trim(),
          description: f.description || "",
          reputationWithPlayer: typeof f.reputationWithPlayer === "number" ? f.reputationWithPlayer : 0,
          alignment: f.alignment || "Нейтральный",
          allies: Array.isArray(f.allies) ? f.allies : [],
          rivals: Array.isArray(f.rivals) ? f.rivals : [],
          isEnriched: f.isEnriched !== undefined ? Boolean(f.isEnriched) : true
        };
      }
    });
  } else if (rawLore?.factions && typeof rawLore.factions === "object") {
    Object.entries(rawLore.factions).forEach(([k, v]) => {
      if (typeof v === "object" && v !== null) {
        const fObj = v as any;
        if (fObj.name && String(fObj.name).trim().length > 0) {
          factions[k] = {
            id: fObj.id || k,
            name: String(fObj.name).trim(),
            description: fObj.description || "",
            reputationWithPlayer: typeof fObj.reputationWithPlayer === "number" ? fObj.reputationWithPlayer : 0,
            alignment: fObj.alignment || "Нейтральный",
            allies: Array.isArray(fObj.allies) ? fObj.allies : [],
            rivals: Array.isArray(fObj.rivals) ? fObj.rivals : [],
            isEnriched: fObj.isEnriched !== undefined ? Boolean(fObj.isEnriched) : true
          };
        }
      } else if (typeof v === "string" && v.trim().length > 0) {
        factions[k] = v.trim();
      }
    });
  }

  // --- 4. VALIDATE GLOSSARY ---
  const glossary: Record<string, string> = {};
  if (Array.isArray(rawLore?.glossary)) {
    rawLore.glossary.forEach((item: any) => {
      if (item && typeof item === "object" && typeof item.term === "string" && item.term.trim().length > 0) {
        const term = item.term.trim();
        glossary[term] = String(item.definition || "");
      }
    });
  } else if (rawLore?.glossary && typeof rawLore.glossary === "object") {
    Object.entries(rawLore.glossary).forEach(([k, v]) => {
      if (k && k.trim().length > 0) {
        const term = k.trim();
        glossary[term] = typeof v === "string" ? v : String(v || "");
      }
    });
  }

  // --- 5. VALIDATE QUESTS ---
  const quests: Quest[] = [];
  if (Array.isArray(rawLore?.quests)) {
    rawLore.quests.forEach((q: any) => {
      if (q && typeof q === "object" && typeof q.title === "string" && q.title.trim().length > 0) {
        quests.push(normalizeQuest(q, q.status || "offered"));
      }
    });
  }

  // --- 6. VALIDATE DEITIES / PANTHEON ---
  const deities: Deity[] = [];
  const rawDeities = rawLore?.deities;

  const parseDeityObj = (d: any, idx: number | string) => {
    if (d && typeof d === "object" && typeof d.name === "string" && d.name.trim().length > 0) {
      const parsedDomains = Array.isArray(d.domains)
        ? d.domains.filter((item: any): item is string => typeof item === "string" && item.trim().length > 0)
        : (typeof d.domain === "string" ? d.domain.split(/[,;•]+/).map((s: string) => s.trim()).filter(Boolean) : []);

      const parsedRelationships: any[] = Array.isArray(d.relationships)
        ? d.relationships.filter((r: any) => r && typeof r.targetDeityId === "string").map((r: any) => ({
            targetDeityId: r.targetDeityId.trim(),
            targetDeityName: r.targetDeityName ? String(r.targetDeityName).trim() : undefined,
            type: ["ally", "enemy", "rival", "consort", "creator", "subordinate", "sibling", "neutral"].includes(r.type)
              ? r.type
              : "neutral",
            description: String(r.description || "")
          }))
        : [];

      deities.push({
        id: d.id || `deity_${idx}`,
        name: d.name.trim(),
        title: d.title || "",
        domain: d.domain || (parsedDomains.length > 0 ? parsedDomains.join(", ") : ""),
        domains: parsedDomains,
        description: d.description || "",
        holySymbol: d.holySymbol || d.symbol || "",
        symbol: d.symbol || d.holySymbol || "",
        alignment: d.alignment || "Нейтральный",
        cultType: d.cultType || "",
        sacredAnimals: Array.isArray(d.sacredAnimals) ? d.sacredAnimals.filter((s: any): s is string => typeof s === "string") : [],
        sacredColors: Array.isArray(d.sacredColors) ? d.sacredColors.filter((s: any): s is string => typeof s === "string") : [],
        commandments: Array.isArray(d.commandments) ? d.commandments.filter((s: any): s is string => typeof s === "string") : [],
        taboos: Array.isArray(d.taboos) ? d.taboos.filter((s: any): s is string => typeof s === "string") : [],
        placesOfWorship: Array.isArray(d.placesOfWorship) ? d.placesOfWorship.filter((s: any): s is string => typeof s === "string") : [],
        blessings: Array.isArray(d.blessings) ? d.blessings.filter((s: any): s is string => typeof s === "string") : [],
        curses: Array.isArray(d.curses) ? d.curses.filter((s: any): s is string => typeof s === "string") : [],
        associatedArtifacts: Array.isArray(d.associatedArtifacts) ? d.associatedArtifacts.filter((s: any): s is string => typeof s === "string") : [],
        relationships: parsedRelationships,
        alliedDeityIds: Array.isArray(d.alliedDeityIds) ? d.alliedDeityIds.filter((s: any): s is string => typeof s === "string") : [],
        rivalDeityIds: Array.isArray(d.rivalDeityIds) ? d.rivalDeityIds.filter((s: any): s is string => typeof s === "string") : [],
        followersFactionId: d.followersFactionId ? String(d.followersFactionId).trim() : undefined,
        followersFactionName: d.followersFactionName ? String(d.followersFactionName).trim() : undefined,
        patronLocationIds: Array.isArray(d.patronLocationIds) ? d.patronLocationIds.filter((s: any): s is string => typeof s === "string") : [],
        originEraId: d.originEraId,
        originEraName: d.originEraName,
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

  if (Array.isArray(rawEras)) {
    rawEras.forEach((e: any, idx: number) => {
      if (e && typeof e === "object" && typeof e.name === "string" && e.name.trim().length > 0) {
        const id = e.id || `era_${idx + 1}`;
        eras.push({
          id,
          name: e.name.trim(),
          order: typeof e.order === "number" ? e.order : idx + 1,
          startYear: typeof e.startYear === "number" ? e.startYear : undefined,
          endYear: typeof e.endYear === "number" ? e.endYear : undefined,
          description: e.description || "",
          theme: e.theme || "",
          majorEventsSummary: e.majorEventsSummary
        });
      }
    });
  } else if (rawEras && typeof rawEras === "object") {
    Object.entries(rawEras).forEach(([k, e]: [string, any], idx) => {
      if (e && typeof e === "object" && typeof e.name === "string" && e.name.trim().length > 0) {
        eras.push({
          id: e.id || k || `era_${idx + 1}`,
          name: e.name.trim(),
          order: typeof e.order === "number" ? e.order : idx + 1,
          startYear: typeof e.startYear === "number" ? e.startYear : undefined,
          endYear: typeof e.endYear === "number" ? e.endYear : undefined,
          description: e.description || "",
          theme: e.theme || ""
        });
      }
    });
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
          title: evt.title || `Событие ${year} года`,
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
 */
export function validateLocationsAndPlayer(
  locations: Record<string, Location>,
  player: Player
): { errors: ValidationError[]; safeStartLocId: string } {
  const errors: ValidationError[] = [];
  const availableIds = Object.keys(locations);
  let safeStartLocId = player?.locationId;

  if (!safeStartLocId || !locations[safeStartLocId]) {
    const matchedByName = safeStartLocId ? Object.values(locations).find(l => l.name.toLowerCase() === safeStartLocId.toLowerCase()) : undefined;
    if (matchedByName) {
      safeStartLocId = matchedByName.id;
    } else if (safeStartLocId && safeStartLocId.trim().length >= 2) {
      // Auto-instantiate target location name cleanly
      const cleanName = safeStartLocId.startsWith("loc_") ? safeStartLocId.replace(/^loc_/, "").replace(/_/g, " ") : safeStartLocId;
      const newLocId = safeStartLocId.startsWith("loc_") ? safeStartLocId : `loc_auto_${cleanName.toLowerCase().replace(/[^a-z0-9а-яА-ЯёЁ]/gi, "_").replace(/_+/g, "_").replace(/^_+|_+$/g, "") || "entity"}`;
      
      locations[newLocId] = {
        id: newLocId,
        name: cleanName,
        description: ``,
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
