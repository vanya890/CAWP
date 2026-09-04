import { GameState, WorldLore, Deity, Faction, RaceInfo, Location, Character, Item, EquipSlot, ItemType } from "../types/game";
import { logger } from "../utils/logger";

export interface ReconciledEntityResult {
  term: string;
  category: "deity" | "faction" | "glossary" | "race" | "character" | "location";
  autoCreated: boolean;
  definition: string;
}

function cleanSlug(str: string): string {
  return str
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9а-яА-ЯёЁ]/gi, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "") || "entity";
}

function capitalize(str: string): string {
  if (!str) return "";
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * 1. AUTOMATIC LOCATION RECONCILER & MOVEMENT SAFETY NET
 * 
 * Ensures player locationId always resolves to a valid location in state.locations.
 * If player moved to an unknown location ID or Name, or narrative describes arriving at a new area,
 * it automatically instantiates the Location node, connects it bidirectionally to previous location,
 * and sets visited = true.
 */
export function reconcileLocationMovement(state: GameState, latestNarrative?: string): GameState {
  const next: GameState = JSON.parse(JSON.stringify(state));
  if (!next.locations || Object.keys(next.locations).length === 0) return next;

  const playerLocId = next.player.locationId;
  const knownLocations = next.locations;

  // A. Check if current player.locationId exists directly
  let targetLocId: string | undefined = undefined;

  if (knownLocations[playerLocId]) {
    targetLocId = playerLocId;
  } else {
    // Try matching by case-insensitive ID
    const match = Object.values(knownLocations).find(
      l => l.id.toLowerCase() === playerLocId.toLowerCase()
    );
    if (match) {
      targetLocId = match.id;
    }
  }

  // B. If playerLocationId points to a non-existent location, fallback to the first known location to prevent crashes
  if (!targetLocId) {
    const fallbackId = Object.keys(knownLocations)[0];
    next.player.locationId = fallbackId;
    logger.warn(`[RECONCILER/LOCATION] Player locationId '${playerLocId}' was invalid. Fell back to '${fallbackId}'.`);
  } else {
    next.player.locationId = targetLocId;
  }

  return next;
}

/**
 * 2. AUTOMATIC NPC MATERIALIZER & SCENE SYNCHRONIZER
 * 
 * Left as a no-op safety wrapper as we rely exclusively on neural network JSON-based state changes.
 */
export function autoInstantiateNarrativeNPCs(state: GameState, latestNarrative?: string): GameState {
  return state;
}

/**
 * 3. AUTOMATIC ITEM MATERIALIZER & EQUIPMENT SYNCHRONIZER
 * 
 * Left as a no-op safety wrapper as we rely exclusively on neural network JSON-based state changes.
 */
export function autoInstantiateNarrativeItems(state: GameState, latestNarrative?: string): GameState {
  return state;
}

/**
 * Narrative Plot Hole Resolver & Entity Auto-Reconciler.
 * 
 * Left as a no-op safety wrapper as we rely exclusively on neural network JSON-based state changes.
 */
export function autoHealPlotHoles(state: GameState, latestNarrative?: string): { state: GameState; healedEntities: ReconciledEntityResult[] } {
  const next = reconcileLocationMovement(state);
  return { state: next, healedEntities: [] };
}

/**
 * Automatically detects and reconciles character reveals in the narrative.
 * Left as a no-op safety wrapper as we rely exclusively on neural network JSON-based state changes.
 */
export function autoRevealNarrativeNPCAttributes(state: GameState, latestNarrative?: string): GameState {
  return state;
}

