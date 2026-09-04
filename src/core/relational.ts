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
      name: match.name
    };
  }

  // Fallback canonical ID
  const fallbackId = normalizeEntityId(raceOrId, "race");
  return {
    id: fallbackId,
    name: raceOrId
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
    const node: RelationalNode = {
      id: loc.id,
      type: "location",
      name: loc.name || loc.id,
      categoryLabel: "Локация",
      description: `
${loc.description || "Описание отсутствует."}

${loc.preHistory ? `### История места и его возникновение\n${loc.preHistory}\n` : ""}
${loc.architecture ? `### Архитектура и материалы\n${loc.architecture}\n` : ""}
${loc.designDetails ? `### Дизайнерские детали и тайны\n${loc.designDetails}\n` : ""}
${loc.pointsOfInterest && loc.pointsOfInterest.length > 0 ? `### Точки Интереса\n${loc.pointsOfInterest.map(p => `- ${p}`).join("\n")}\n` : ""}
`.trim(),
      attributes: {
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
      description: item.description || "Предмет в игре.",
      attributes: {
        "Тип": item.type || "misc",
        "Слот": item.equipSlot || "—",
        "Ценность": `${item.value || 0} монет`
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


