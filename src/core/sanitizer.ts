import { ActionStateChanges, GameState, Location } from "../types/game";
import { logger } from "../utils/logger";
import { formatRaceDisplayName, sanitizeRace, sanitizeGender, sanitizeTitleOrName, repairEntityIdentity, deduplicateLocationNames, findMatchingExistingCharacter } from "./relational";

/**
 * Sanitizes numeric stat mutations to prevent AI hallucinated astronomical numbers (e.g. 5,000,000,000 HP).
 * Binds stat delta to realistic RPG boundaries and logs explicit errors when bounds are violated.
 */
export function sanitizeStatDelta(statKey: string, delta: number, currentVal = 100): number {
  if (typeof delta !== "number" || isNaN(delta)) {
    logger.error(`[ERROR in Action/Stats] Invalid stat delta for '${statKey}': received non-number (${delta})! Defaulted to 0.`);
    return 0;
  }
  
  // Guard against extreme AI hallucinations
  const maxReasonableDelta = 100; // Unified threshold instead of string checking
  
  const clampedDelta = Math.max(-maxReasonableDelta, Math.min(maxReasonableDelta, delta));
  if (clampedDelta !== delta) {
    logger.error(`[ERROR in Action/Stats] Stat delta for '${statKey}' exceeded safe threshold (${delta}). Clamped to ${clampedDelta}.`);
  }
  return clampedDelta;
}

/**
 * Validates and sanitizes raw state changes from the AI response before applying them to the game engine.
 * Logs structured [ERROR in Action/...] for any unexpected, malformed or invalid action instructions.
 */
export function sanitizeStateChanges(changes: any, currentState: GameState): ActionStateChanges {
  if (!changes || typeof changes !== "object") {
    if (changes !== undefined && changes !== null) {
      logger.error(`[ERROR in Action/StateChanges] Expected object for stateChanges, received: ${typeof changes}`, changes);
    }
    return {};
  }

  const safe: ActionStateChanges = {};

  // 1. Player stat changes
  if (changes.playerStatsChanges && typeof changes.playerStatsChanges === "object") {
    safe.playerStatsChanges = {};
    for (const [key, val] of Object.entries(changes.playerStatsChanges)) {
      if (typeof val === "number") {
        safe.playerStatsChanges[key] = sanitizeStatDelta(key, val, currentState.player.stats[key] ?? 100);
      } else {
        logger.error(`[ERROR in Action/Stats] Value for stat '${key}' is not a number: ${val}`);
      }
    }
  }

  // 2. Statuses
  if (Array.isArray(changes.playerStatusesAdded)) {
    safe.playerStatusesAdded = changes.playerStatusesAdded
      .filter((s): s is string => {
        if (typeof s !== "string" || s.trim().length === 0) {
          logger.error(`[ERROR in Action/Statuses] Invalid status added: expected non-empty string, got: ${JSON.stringify(s)}`);
          return false;
        }
        return true;
      })
      .map(s => s.trim().slice(0, 50));
  }
  if (Array.isArray(changes.playerStatusesRemoved)) {
    safe.playerStatusesRemoved = changes.playerStatusesRemoved
      .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
      .map(s => s.trim());
  }

  // 3. Inventory items added
  if (Array.isArray(changes.itemsAddedToInventory)) {
    safe.itemsAddedToInventory = changes.itemsAddedToInventory
      .filter((item: any) => {
        if (!item || typeof item !== "object" || typeof item.name !== "string" || item.name.trim().length === 0) {
          logger.error(`[ERROR in Action/Inventory] Invalid item added to inventory: expected object with name, got:`, item);
          return false;
        }
        return true;
      })
      .map((item: any) => {
        const itemId = item.id || `item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const rawName = sanitizeTitleOrName(item.name, 5, 60, "Предмет");
        const { name: cleanName, description: cleanDesc } = repairEntityIdentity({
          id: itemId,
          name: rawName,
          description: item.description,
          type: "item",
          worldName: currentState.lore?.worldName,
          isRussian: true
        });

        return {
          id: itemId,
          name: cleanName,
          description: String(cleanDesc).slice(0, 400),
          type: ["weapon", "armor", "consumable", "quest", "tool", "misc"].includes(item.type) ? item.type : "misc",
          equipSlot: item.equipSlot,
          effects: typeof item.effects === "object" && item.effects ? item.effects : {},
          ownerId: currentState.player.id,
        };
      });
  }

  // 4. Inventory items removed
  if (Array.isArray(changes.itemsRemovedFromInventory)) {
    safe.itemsRemovedFromInventory = changes.itemsRemovedFromInventory
      .filter((id): id is string => {
        if (typeof id !== "string") {
          logger.error(`[ERROR in Action/Inventory] Invalid itemId in itemsRemovedFromInventory:`, id);
          return false;
        }
        if (!currentState.items[id] && !Object.values(currentState.items).some(i => i.id === id)) {
          logger.error(`[ERROR in Action/Inventory] Item '${id}' requested for removal not found in game state!`);
        }
        return true;
      });
  }

  // 5. Equipment changes
  if (changes.equipmentChanges && typeof changes.equipmentChanges === "object") {
    safe.equipmentChanges = { ...changes.equipmentChanges };
  }

  // 6. Location movement validation
  if (typeof changes.movePlayerToLocationId === "string") {
    const targetLocId = changes.movePlayerToLocationId.trim();
    if (targetLocId) {
      safe.movePlayerToLocationId = targetLocId;
    }
  }

  if (typeof changes.isForcedMove === "boolean") {
    safe.isForcedMove = changes.isForcedMove;
  }
  if (typeof changes.forcedMoveReason === "string") {
    safe.forcedMoveReason = changes.forcedMoveReason.slice(0, 300);
  }
  if (Array.isArray(changes.accompanyingCharacterIds)) {
    safe.accompanyingCharacterIds = changes.accompanyingCharacterIds
      .filter((id: any): id is string => typeof id === "string" && id.trim().length > 0);
  }

  // 6.1 Proposed Location Transition (Interactive proposals like quests)
  if (changes.proposedLocationTransition && typeof changes.proposedLocationTransition === "object") {
    const prop = changes.proposedLocationTransition as any;
    if (typeof prop.targetLocationId === "string" && prop.targetLocationId.trim().length > 0) {
      safe.proposedLocationTransition = {
        id: prop.id || `prop_trans_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        targetLocationId: prop.targetLocationId.trim(),
        targetLocationName: typeof prop.targetLocationName === "string" && prop.targetLocationName.trim()
          ? sanitizeTitleOrName(prop.targetLocationName.trim(), 5, 60, "Новая локация")
          : (currentState.locations[prop.targetLocationId.trim()]?.name || "Новая локация"),
        proposalText: typeof prop.proposalText === "string" && prop.proposalText.trim()
          ? prop.proposalText.trim()
          : "Вам предлагают отправиться в новую локацию.",
        accompanyingCharacterIds: Array.isArray(prop.accompanyingCharacterIds)
          ? prop.accompanyingCharacterIds.filter((id: any): id is string => typeof id === "string" && id.trim().length > 0)
          : undefined,
        accompanyingCharacterNames: Array.isArray(prop.accompanyingCharacterNames)
          ? prop.accompanyingCharacterNames.filter((n: any): n is string => typeof n === "string" && n.trim().length > 0).map(n => sanitizeTitleOrName(n, 4, 50))
          : undefined,
        isForced: Boolean(prop.isForced),
        forcedReason: typeof prop.forcedReason === "string" ? prop.forcedReason.slice(0, 300) : undefined
      };
    }
  }

  // 7. Location Changes (updates to current environment)
  if (changes.locationChanges && typeof changes.locationChanges === "object") {
    const locChanges: any = {};
    if (typeof changes.locationChanges.descriptionUpdate === "string") {
      locChanges.descriptionUpdate = changes.locationChanges.descriptionUpdate;
    }
    if (Array.isArray(changes.locationChanges.charactersAdded)) {
      const addedList: any[] = [];
      for (const c of changes.locationChanges.charactersAdded) {
        if (!c || typeof c !== "object" || typeof c.name !== "string") {
          logger.error(`[ERROR in Action/Characters] Invalid character added to location:`, c);
          continue;
        }

        // Check if character already exists in state via existence flag or relational resolver
        const matchedExisting = findMatchingExistingCharacter(currentState, c);
        if (c.exists === true || matchedExisting) {
          const resolvedId = matchedExisting ? matchedExisting.id : (c.existingCharacterId || c.id);
          logger.info(`[SANITIZER/NPC_DEDUPLICATION] Recognized existing character '${c.name}' -> ID: '${resolvedId}'. Preventing duplicate spawn.`);
          
          // Ensure memory update is registered if AI gave new context memory
          if (c.contextMemory && resolvedId) {
            if (!changes.characterMemoryUpdates) changes.characterMemoryUpdates = [];
            changes.characterMemoryUpdates.push({
              characterId: resolvedId,
              newMemory: String(c.contextMemory).slice(0, 1000)
            });
          }
          // Do not spawn duplicate entry in charactersAdded
          continue;
        }

        const charId = c.id || `char_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const rawName = sanitizeTitleOrName(c.name, 4, 50, "Персонаж");
        const { name: cleanName, description: cleanDesc } = repairEntityIdentity({
          id: charId,
          name: rawName,
          description: c.description,
          type: "character",
          worldName: currentState.lore?.worldName,
          isRussian: true
        });

        const { cleanRace, extractedNarrative } = sanitizeRace(c.race);
        const { cleanGender, extractedArchetype } = sanitizeGender(c.gender);
        let finalCharDesc = String(cleanDesc || "").slice(0, 800);
        if (extractedNarrative && !finalCharDesc.includes(extractedNarrative)) {
          finalCharDesc = finalCharDesc ? `${finalCharDesc}\n${extractedNarrative}` : extractedNarrative;
        }
        if (extractedArchetype && !finalCharDesc.includes(extractedArchetype)) {
          finalCharDesc = finalCharDesc ? `${finalCharDesc}\n${extractedArchetype}` : extractedArchetype;
        }

        addedList.push({
          id: charId,
          name: cleanName,
          description: finalCharDesc,
          backstory: typeof c.backstory === "object" ? {
            chapter1_origins: String(c.backstory.chapter1_origins || "").slice(0, 1500),
            chapter2_turningPoint: String(c.backstory.chapter2_turningPoint || "").slice(0, 1500),
            chapter3_currentMotives: String(c.backstory.chapter3_currentMotives || "").slice(0, 1500),
          } : undefined,
          personalityNuances: String(c.personalityNuances || "").slice(0, 600),
          secretAgenda: String(c.secretAgenda || "").slice(0, 600),
          visualQuirks: String(c.visualQuirks || "").slice(0, 600),
          plotRelevance: String(c.plotRelevance || "").slice(0, 600),
          currentAgenda: String(c.currentAgenda || "").slice(0, 600),
          race: cleanRace,
          gender: cleanGender,
          bodyType: String(c.bodyType || "Атлетическое"),
          eyeColor: String(c.eyeColor || ""),
          hairColor: String(c.hairColor || ""),
          hairLength: String(c.hairLength || ""),
          clothing: String(c.clothing || ""),
          faction: c.faction,
          stats: c.stats || { hp: 50 },
          statuses: Array.isArray(c.statuses) ? c.statuses.map((s: any) => sanitizeTitleOrName(s, 3, 40)) : [],
          contextMemory: String(c.contextMemory || ""),
          locationId: currentState.player.locationId,
          isAlive: true,
          aliases: Array.isArray(c.aliases) 
            ? c.aliases.map((a: any) => ({
                name: sanitizeTitleOrName(String(a.name || ""), 4, 50),
                isTitle: !!a.isTitle,
                description: a.description ? String(a.description).slice(0, 200) : undefined
              }))
            : [],
          relationshipScales: c.relationshipScales ? {
            trust: typeof c.relationshipScales.trust === "number" ? c.relationshipScales.trust : 0,
            affection: typeof c.relationshipScales.affection === "number" ? c.relationshipScales.affection : 0,
            respect: typeof c.relationshipScales.respect === "number" ? c.relationshipScales.respect : 0,
            hostility: typeof c.relationshipScales.hostility === "number" ? c.relationshipScales.hostility : 0,
          } : { trust: 0, affection: 0, respect: 0, hostility: 0 }
        });
      }
      locChanges.charactersAdded = addedList;
    }
    if (Array.isArray(changes.locationChanges.charactersRemoved)) {
      locChanges.charactersRemoved = changes.locationChanges.charactersRemoved
        .filter((id: any): id is string => typeof id === "string");
    }
    if (Array.isArray(changes.locationChanges.itemsAdded)) {
      locChanges.itemsAdded = changes.locationChanges.itemsAdded
        .filter((i: any) => {
          if (!i || typeof i !== "object" || typeof i.name !== "string") {
            logger.error(`[ERROR in Action/LocationItems] Invalid ground item added:`, i);
            return false;
          }
          return true;
        })
        .map((i: any) => {
          const itemId = i.id || `item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          const rawName = sanitizeTitleOrName(i.name, 5, 60, "Предмет");
          const { name: cleanName, description: cleanDesc } = repairEntityIdentity({
            id: itemId,
            name: rawName,
            description: i.description,
            type: "item",
            worldName: currentState.lore?.worldName,
            isRussian: true
          });

          return {
            id: itemId,
            name: cleanName,
            description: String(cleanDesc).slice(0, 400),
            type: i.type || "misc",
            effects: i.effects || {},
            locationId: currentState.player.locationId
          };
        });
    }
    if (Array.isArray(changes.locationChanges.itemsRemoved)) {
      locChanges.itemsRemoved = changes.locationChanges.itemsRemoved
        .filter((id: any): id is string => typeof id === "string");
    }
    safe.locationChanges = locChanges;
  }

  // 8. NPC Memory updates
  if (Array.isArray(changes.characterMemoryUpdates)) {
    safe.characterMemoryUpdates = changes.characterMemoryUpdates
      .filter((u: any) => {
        if (!u || typeof u.characterId !== "string" || typeof u.newMemory !== "string") {
          logger.error(`[ERROR in Action/Memory] Malformed memory update entry:`, u);
          return false;
        }
        if (!currentState.characters[u.characterId]) {
          logger.error(`[ERROR in Action/Memory] Character memory update targets non-existent NPC ID: '${u.characterId}'!`);
        }
        return true;
      })
      .map((u: any) => ({
        characterId: u.characterId,
        newMemory: String(u.newMemory).slice(0, 1000)
      }));
  }

  // 8.1 NPC Status Updates
  if (Array.isArray(changes.characterStatusUpdates)) {
    safe.characterStatusUpdates = changes.characterStatusUpdates
      .filter((u: any) => {
        if (!u || typeof u.characterId !== "string") {
          logger.error(`[ERROR in Action/NPCStatuses] Malformed character status update entry:`, u);
          return false;
        }
        return true;
      })
      .map((u: any) => ({
        characterId: u.characterId,
        statusesAdded: Array.isArray(u.statusesAdded) 
          ? u.statusesAdded.filter((s: any): s is string => typeof s === "string" && s.trim().length > 0) 
          : undefined,
        statusesRemoved: Array.isArray(u.statusesRemoved) 
          ? u.statusesRemoved.filter((s: any): s is string => typeof s === "string" && s.trim().length > 0) 
          : undefined,
      }));
  }

  // 8.5 NPC Property Updates
  if (Array.isArray(changes.characterPropertyUpdates)) {
    safe.characterPropertyUpdates = changes.characterPropertyUpdates
      .filter((u: any) => {
        if (!u || typeof u.characterId !== "string") {
          logger.error(`[ERROR in Action/NPCProps] Malformed NPC property update entry:`, u);
          return false;
        }
        if (!currentState.characters[u.characterId]) {
          logger.error(`[ERROR in Action/NPCProps] Character property update targets non-existent NPC ID: '${u.characterId}'!`);
        }
        return true;
      })
      .map((u: any) => {
        const { cleanRace, extractedNarrative } = u.race ? sanitizeRace(u.race) : { cleanRace: undefined, extractedNarrative: undefined };
        let charDesc = u.description ? String(u.description).slice(0, 600) : undefined;
        if (extractedNarrative) {
          charDesc = charDesc ? `${charDesc}\n${extractedNarrative}` : extractedNarrative;
        }
        return {
          characterId: u.characterId,
          name: u.name ? String(u.name).slice(0, 80) : undefined,
          race: cleanRace,
          description: charDesc,
          appearance: u.appearance ? String(u.appearance).slice(0, 600) : undefined,
          personalityArchetype: u.personalityArchetype ? String(u.personalityArchetype).slice(0, 100) : undefined,
          personalityNuances: u.personalityNuances ? String(u.personalityNuances).slice(0, 600) : undefined,
          secretAgenda: u.secretAgenda ? String(u.secretAgenda).slice(0, 600) : undefined,
          visualQuirks: u.visualQuirks ? String(u.visualQuirks).slice(0, 600) : undefined,
          plotRelevance: u.plotRelevance ? String(u.plotRelevance).slice(0, 600) : undefined,
          currentAgenda: u.currentAgenda ? String(u.currentAgenda).slice(0, 600) : undefined,
          relationshipStatus: u.relationshipStatus ? String(u.relationshipStatus).slice(0, 50) : undefined,
          aliases: Array.isArray(u.aliases)
            ? u.aliases.map((a: any) => ({
                name: String(a.name || "").slice(0, 60),
                isTitle: !!a.isTitle,
                description: a.description ? String(a.description).slice(0, 200) : undefined
              }))
            : undefined,
          relationshipScales: u.relationshipScales ? {
            trust: typeof u.relationshipScales.trust === "number" ? u.relationshipScales.trust : 0,
            affection: typeof u.relationshipScales.affection === "number" ? u.relationshipScales.affection : 0,
            respect: typeof u.relationshipScales.respect === "number" ? u.relationshipScales.respect : 0,
            hostility: typeof u.relationshipScales.hostility === "number" ? u.relationshipScales.hostility : 0,
          } : undefined
        };
      });
  }

  // 9. NPC Stats changes
  if (Array.isArray(changes.npcStatsChanges)) {
    safe.npcStatsChanges = changes.npcStatsChanges
      .filter((update: any) => typeof update.npcId === "string" && typeof update.hpDelta === "number")
      .map((update: any) => ({
        npcId: update.npcId,
        hpDelta: update.hpDelta
      }));
  }

  // 10. Faction Reputation
  if (Array.isArray(changes.factionReputationChanges)) {
    safe.factionReputationChanges = changes.factionReputationChanges
      .filter((u: any) => typeof u.factionId === "string" && typeof u.reputationDelta === "number")
      .map((u: any) => ({
        factionId: u.factionId,
        reputationDelta: Math.max(-50, Math.min(50, u.reputationDelta))
      }));
  }

  // 11. Time Advance
  if (typeof changes.advanceHours === "number") {
    if (changes.advanceHours <= 0 || isNaN(changes.advanceHours)) {
      logger.error(`[ERROR in Action/Time] Invalid advanceHours value: ${changes.advanceHours}. Must be positive number.`);
    } else {
      safe.advanceHours = Math.min(24, Math.max(1, Math.round(changes.advanceHours)));
    }
  }

  // 12. Discovered Locations
  if (Array.isArray(changes.discoveredLocations)) {
    const existingLocations = currentState.locations || {};
    const existingNames = new Set(Object.values(existingLocations).map(l => (l?.name || "").toLowerCase()));

    safe.discoveredLocations = changes.discoveredLocations
      .filter((loc: any) => {
        if (!loc || typeof loc !== "object" || typeof loc.id !== "string" || typeof loc.name !== "string") {
          logger.error(`[ERROR in Action/Discovery] Invalid discovered location entry:`, loc);
          return false;
        }
        return true;
      })
      .map((loc: any) => {
        const locId = String(loc.id).slice(0, 50);
        let rawName = sanitizeTitleOrName(loc.name, 5, 60, "Новая локация");
        
        // Enforce uniqueness against existing locations
        if (existingNames.has(rawName.toLowerCase()) && !existingLocations[locId]) {
          const suffix = loc.atmosphere ? `: ${sanitizeTitleOrName(loc.atmosphere, 3, 25)}` : " (Сектор)";
          rawName = sanitizeTitleOrName(`${rawName}${suffix}`, 6, 65, rawName);
        }
        existingNames.add(rawName.toLowerCase());

        const { name: cleanName, description: cleanDesc } = repairEntityIdentity({
          id: locId,
          name: rawName,
          description: loc.description,
          type: "location",
          worldName: currentState.lore?.worldName,
          isRussian: true
        });

        return {
          id: locId,
          name: cleanName,
          description: String(cleanDesc).slice(0, 1500),
          preHistory: String(loc.preHistory || "").slice(0, 800),
          architecture: String(loc.architecture || "").slice(0, 600),
          designDetails: String(loc.designDetails || "").slice(0, 600),
          atmosphere: loc.atmosphere ? sanitizeTitleOrName(loc.atmosphere, 5, 60) : undefined,
          pointsOfInterest: Array.isArray(loc.pointsOfInterest) ? loc.pointsOfInterest.map((p: any) => sanitizeTitleOrName(p, 6, 70)) : undefined,
          weather: loc.weather ? sanitizeTitleOrName(loc.weather, 4, 50) : undefined,
          connections: Array.isArray(loc.connections) ? loc.connections.map((c: any) => String(c)) : [currentState.player.locationId],
          visited: true
        };
      });
  }

  // 13. Weather changes
  if (changes.weatherChanges && typeof changes.weatherChanges === "object") {
    if (typeof changes.weatherChanges.weather === "string") {
      safe.weatherChanges = {
        locationId: changes.weatherChanges.locationId || currentState.player.locationId,
        weather: sanitizeTitleOrName(changes.weatherChanges.weather, 4, 50),
        weatherEffect: changes.weatherChanges.weatherEffect ? String(changes.weatherChanges.weatherEffect).slice(0, 200) : undefined
      };
    } else {
      logger.error(`[ERROR in Action/Weather] weatherChanges object is missing 'weather' string!`, changes.weatherChanges);
    }
  }

  // 14. New Quests Offered
  if (Array.isArray(changes.newQuestsOffered)) {
    safe.newQuestsOffered = changes.newQuestsOffered
      .filter((q: any) => {
        if (!q || typeof q !== "object" || (!q.id && !q.title)) {
          logger.error(`[ERROR in Action/Quests] Invalid new quest offer entry:`, q);
          return false;
        }
        return true;
      })
      .map((q: any) => {
        const questId = String(q.id || q.title).slice(0, 60);
        const rawTitle = sanitizeTitleOrName(q.title || "Новое поручение", 7, 70, "Новое поручение");
        const { name: cleanTitle, description: cleanDesc } = repairEntityIdentity({
          id: questId,
          name: rawTitle,
          description: q.description,
          type: "quest",
          worldName: currentState.lore?.worldName,
          isRussian: true
        });

        return {
          id: questId,
          title: cleanTitle,
          description: String(cleanDesc).slice(0, 800),
          type: q.type === "main" ? "main" : "side",
          category: ["main", "faction", "side", "bounty", "misc", "daedric"].includes(q.category) ? q.category : "side",
          status: "offered",
          currentStage: typeof q.currentStage === "number" ? q.currentStage : 10,
          stages: Array.isArray(q.stages) ? q.stages : undefined,
          objectives: Array.isArray(q.objectives) ? q.objectives : undefined,
          giverId: q.giverId ? String(q.giverId).slice(0, 60) : undefined,
          giverName: q.giverName ? sanitizeTitleOrName(q.giverName, 4, 50) : undefined,
          locationId: q.locationId ? String(q.locationId).slice(0, 60) : undefined,
          targetLocationId: q.targetLocationId ? String(q.targetLocationId).slice(0, 60) : undefined,
          targetNpcId: q.targetNpcId ? String(q.targetNpcId).slice(0, 60) : undefined,
          targetItemId: q.targetItemId ? String(q.targetItemId).slice(0, 60) : undefined,
          reward: q.reward ? String(q.reward).slice(0, 200) : undefined,
          rewards: typeof q.rewards === "object" ? q.rewards : undefined
        };
      });
  }

  // 14.1 Quest updates & stage progress
  if (Array.isArray(changes.questUpdates)) {
    safe.questUpdates = changes.questUpdates
      .filter((q: any) => {
        if (!q || typeof q !== "object" || (!q.id && !q.title)) {
          logger.error(`[ERROR in Action/Quests] Invalid quest update entry:`, q);
          return false;
        }
        return true;
      })
      .map((q: any) => ({
        id: String(q.id || q.title).slice(0, 60),
        title: q.title ? sanitizeTitleOrName(q.title, 7, 70) : undefined,
        description: q.description ? String(q.description).slice(0, 800) : undefined,
        type: q.type === "main" ? "main" : "side",
        category: ["main", "faction", "side", "bounty", "misc", "daedric"].includes(q.category) ? q.category : undefined,
        status: ["offered", "active", "completed", "failed", "declined"].includes(q.status) ? q.status : undefined,
        currentStage: typeof q.currentStage === "number" ? q.currentStage : undefined,
        newJournalEntry: q.newJournalEntry ? String(q.newJournalEntry).slice(0, 1000) : undefined,
        completedObjectiveIds: Array.isArray(q.completedObjectiveIds) ? q.completedObjectiveIds.map(String) : undefined,
        newObjectives: Array.isArray(q.newObjectives) ? q.newObjectives : undefined,
        reward: q.reward ? String(q.reward).slice(0, 200) : undefined,
        rewards: typeof q.rewards === "object" ? q.rewards : undefined
      }));
  }

  // 15. Glossary additions
  if (Array.isArray(changes.glossaryEntriesAdded)) {
    safe.glossaryEntriesAdded = changes.glossaryEntriesAdded
      .filter((e: any) => typeof e.term === "string" && typeof e.definition === "string")
      .map((e: any) => ({
        term: sanitizeTitleOrName(e.term, 4, 50),
        definition: String(e.definition).slice(0, 400)
      }));
  }

  return safe;
}
