import Dexie, { Table } from 'dexie';
import { GameState, AIConfig, GameSaveMeta, Character, Item, Location, Faction, Quest, StatusEffect, Deity, DeityRelationship } from '../types/game';
import { ProjectTask, INITIAL_PROJECT_TASKS } from '../core/tasks';

export interface SavedGameRecord {
  id: string;
  name: string;
  savedAt: number;
  gameState: GameState;
  meta: GameSaveMeta;
}

export interface DBLocationRecord {
  id: string;
  name: string;
  parentLocationId?: string;
  factionId?: string;
  weather?: string;
  securityLevel?: string | number;
  description: string;
  connections: string[];
}

export interface DBCharacterRecord {
  id: string;
  name: string;
  locationId: string;
  factionId?: string;
  archetype?: string;
  isAlive: boolean;
  hp: number;
  maxHp: number;
  personality?: string;
  secretGoal?: string;
  statuses?: string[];
  statusEffects?: StatusEffect[];
  memory: string[];
  aliases?: Array<{
    name: string;
    isTitle: boolean;
    description?: string;
  }>;
  relationshipScales?: {
    trust: number;
    affection: number;
    respect: number;
    hostility: number;
  };
}

export interface DBItemRecord {
  id: string;
  name: string;
  locationId?: string;
  ownerId?: string;
  slot?: string;
  type: string;
  value?: number;
  description: string;
  statModifiers?: Record<string, number>;
  statusEffectsProvided?: Array<StatusEffect | string>;
  isEquipped?: boolean;
}

export interface DBFactionRecord {
  id: string;
  name: string;
  alignment?: string;
  description: string;
  reputationWithPlayer: number;
  foundingEraId?: string;
}

export interface DBEraRecord {
  id: string;
  name: string;
  order: number;
  startYear?: number;
  endYear?: number;
  description: string;
  theme?: string;
}

export interface DBGlossaryRecord {
  id: string;
  term: string;
  category?: string;
  definition: string;
}

export interface DBQuestRecord {
  id: string;
  title: string;
  status: "offered" | "active" | "completed" | "failed" | "declined";
  type?: "main" | "side";
  category?: string;
  currentStage?: number | string;
  giverId?: string;
  giverName?: string;
  locationId?: string;
  description: string;
  reward?: string;
  stagesCount?: number;
  objectivesCount?: number;
}

export interface DBDeityRecord {
  id: string;
  name: string;
  title: string;
  domain: string;
  domains?: string[];
  description: string;
  holySymbol?: string;
  symbol?: string;
  alignment: string;
  cultType?: string;
  sacredAnimals?: string[];
  sacredColors?: string[];
  commandments?: string[];
  taboos?: string[];
  placesOfWorship?: string[];
  blessings?: string[];
  curses?: string[];
  associatedArtifacts?: string[];
  relationships?: DeityRelationship[];
  alliedDeityIds?: string[];
  rivalDeityIds?: string[];
  followersFactionId?: string;
  followersFactionName?: string;
  patronLocationIds?: string[];
  originEraId?: string;
  originEraName?: string;
  originYear?: number;
}

export interface DBCurrencyRecord {
  id: string;
  name: string;
  code: string;
  symbol: string;
  baseRate: number;
  issuingFactionId?: string;
  description: string;
}

export interface DBShopRecord {
  id: string;
  name: string;
  type: string;
  locationId: string;
  ownerName: string;
  primaryCurrencyId: string;
  itemsCount: number;
}

export interface DBCommodityRecord {
  id: string;
  name: string;
  category: string;
  standardPriceRSU: number;
}

export interface DBTransactionRecord {
  id: string;
  timestamp: number;
  type: string;
  shopId?: string;
  characterId: string;
  amountPaid: number;
  amountReceived: number;
  note?: string;
}

export class RelationalGameDatabase extends Dexie {
  // Save slots and active state
  saves!: Table<SavedGameRecord, string>;
  activeGame!: Table<{ id: string; gameState: GameState }, string>;
  settings!: Table<{ id: string; config: AIConfig }, string>;
  tasks!: Table<ProjectTask, string>;

  // Normalized Relational Tables
  locations!: Table<DBLocationRecord, string>;
  characters!: Table<DBCharacterRecord, string>;
  items!: Table<DBItemRecord, string>;
  factions!: Table<DBFactionRecord, string>;
  eras!: Table<DBEraRecord, string>;
  glossary!: Table<DBGlossaryRecord, string>;
  quests!: Table<DBQuestRecord, string>;
  deities!: Table<DBDeityRecord, string>;
  currencies!: Table<DBCurrencyRecord, string>;
  shops!: Table<DBShopRecord, string>;
  commodities!: Table<DBCommodityRecord, string>;
  transactions!: Table<DBTransactionRecord, string>;

  constructor() {
    super('QSPRelationalDatabase_v2');
    this.version(5).stores({
      saves: 'id, savedAt, name',
      activeGame: 'id',
      settings: 'id',
      tasks: 'id, category, priority, status',
      locations: 'id, name, parentLocationId, factionId',
      characters: 'id, name, locationId, factionId, archetype',
      items: 'id, name, locationId, ownerId, slot, type',
      factions: 'id, name, alignment, foundingEraId',
      eras: 'id, name, order, startYear',
      glossary: 'id, term, category',
      quests: 'id, status, giverId, locationId',
      deities: 'id, name, domain, alignment, followersFactionId, originEraId',
      currencies: 'id, name, code, issuingFactionId, baseRate',
      shops: 'id, name, type, locationId, primaryCurrencyId',
      commodities: 'id, name, category, standardPriceRSU',
      transactions: 'id, timestamp, type, shopId, characterId'
    });
  }
}

export const db = new RelationalGameDatabase();

/**
 * Synchronizes a GameState snapshot into normalized relational IndexedDB tables
 */
export async function syncGameStateToRelationalDB(state: GameState): Promise<void> {
  try {
    // 1. Sync Locations
    const locRecords: DBLocationRecord[] = Object.values(state.locations || {}).map(loc => ({
      id: loc.id,
      name: loc.name,
      parentLocationId: loc.parentLocationId,
      factionId: loc.factionId,
      weather: loc.weather,
      securityLevel: loc.securityLevel,
      description: loc.description,
      connections: loc.connections || []
    }));
    await db.locations.clear();
    if (locRecords.length > 0) {
      await db.locations.bulkPut(locRecords);
    }

    // 2. Sync Characters
    const charRecords: DBCharacterRecord[] = Object.values(state.characters || {}).map(c => ({
      id: c.id,
      name: c.name,
      locationId: c.locationId,
      factionId: c.factionId,
      archetype: c.archetype,
      isAlive: c.isAlive !== false,
      hp: c.stats?.hp ?? 100,
      maxHp: c.stats?.maxHp ?? 100,
      personality: c.personality,
      secretGoal: c.secretGoal,
      statuses: c.statuses || [],
      statusEffects: c.statusEffects || [],
      memory: c.memory || [],
      aliases: c.aliases,
      relationshipScales: c.relationshipScales
    }));
    await db.characters.clear();
    if (charRecords.length > 0) {
      await db.characters.bulkPut(charRecords);
    }

    // 3. Sync Items
    const itemRecords: DBItemRecord[] = Object.values(state.items || {}).map(i => ({
      id: i.id,
      name: i.name,
      locationId: i.locationId,
      ownerId: i.ownerId,
      slot: i.equipSlot || i.slot,
      type: i.type,
      value: i.value,
      description: i.description,
      statModifiers: i.statModifiers,
      statusEffectsProvided: i.statusEffectsProvided,
      isEquipped: i.isEquipped
    }));
    await db.items.clear();
    if (itemRecords.length > 0) {
      await db.items.bulkPut(itemRecords);
    }

    // 4. Sync Factions, Eras & Glossary
    if (state.lore?.factions) {
      const factionRecords: DBFactionRecord[] = Object.entries(state.lore.factions).map(([k, v]) => ({
        id: k,
        name: typeof v === "string" ? k : v.name,
        alignment: typeof v === "string" ? "neutral" : v.alignment,
        description: typeof v === "string" ? v : v.description,
        reputationWithPlayer: typeof v === "string" ? 0 : v.reputationWithPlayer,
        foundingEraId: typeof v === "object" ? v.foundingEraId : undefined
      }));
      await db.factions.clear();
      if (factionRecords.length > 0) {
        await db.factions.bulkPut(factionRecords);
      }
    }

    if (state.lore?.eras && Array.isArray(state.lore.eras)) {
      const eraRecords: DBEraRecord[] = state.lore.eras.map(e => ({
        id: e.id,
        name: e.name,
        order: e.order,
        startYear: e.startYear,
        endYear: e.endYear,
        description: e.description,
        theme: e.theme
      }));
      await db.eras.clear();
      if (eraRecords.length > 0) {
        await db.eras.bulkPut(eraRecords);
      }
    }

    if (state.lore?.glossary) {
      const glossaryRecords: DBGlossaryRecord[] = Object.entries(state.lore.glossary).map(([term, def]) => ({
        id: term.toLowerCase(),
        term,
        definition: def
      }));
      await db.glossary.clear();
      if (glossaryRecords.length > 0) {
        await db.glossary.bulkPut(glossaryRecords);
      }
    }

    if (state.lore?.quests) {
      const questRecords: DBQuestRecord[] = state.lore.quests.map(q => ({
        id: q.id,
        title: q.title,
        status: q.status,
        type: q.type,
        category: q.category,
        currentStage: q.currentStage,
        giverId: q.giverId,
        giverName: q.giverName,
        locationId: q.locationId,
        description: q.description,
        reward: q.reward,
        stagesCount: Array.isArray(q.stages) ? q.stages.length : 0,
        objectivesCount: Array.isArray(q.objectives) ? q.objectives.length : 0
      }));
      await db.quests.clear();
      if (questRecords.length > 0) {
        await db.quests.bulkPut(questRecords);
      }
    }

    // 5. Sync Pantheons / Deities
    if (state.lore?.deities && Array.isArray(state.lore.deities)) {
      const deityRecords: DBDeityRecord[] = state.lore.deities.map(d => ({
        id: d.id,
        name: d.name,
        title: d.title,
        domain: d.domain,
        domains: d.domains,
        description: d.description,
        holySymbol: d.holySymbol || d.symbol,
        symbol: d.symbol || d.holySymbol,
        alignment: d.alignment,
        cultType: d.cultType,
        sacredAnimals: d.sacredAnimals,
        sacredColors: d.sacredColors,
        commandments: d.commandments,
        taboos: d.taboos,
        placesOfWorship: d.placesOfWorship,
        blessings: d.blessings,
        curses: d.curses,
        associatedArtifacts: d.associatedArtifacts,
        relationships: d.relationships,
        alliedDeityIds: d.alliedDeityIds,
        rivalDeityIds: d.rivalDeityIds,
        followersFactionId: d.followersFactionId,
        followersFactionName: d.followersFactionName,
        patronLocationIds: d.patronLocationIds,
        originEraId: d.originEraId,
        originEraName: d.originEraName,
        originYear: d.originYear
      }));
      await db.deities.clear();
      if (deityRecords.length > 0) {
        await db.deities.bulkPut(deityRecords);
      }
    }

    // 6. Sync Economy (Currencies, Shops, Commodities, Transactions)
    if (state.economy) {
      // Currencies
      const currRecords: DBCurrencyRecord[] = Object.values(state.economy.currencies || {}).map(c => ({
        id: c.id,
        name: c.name,
        code: c.code,
        symbol: c.symbol,
        baseRate: c.baseRate,
        issuingFactionId: c.issuingFactionId,
        description: c.description
      }));
      await db.currencies.clear();
      if (currRecords.length > 0) {
        await db.currencies.bulkPut(currRecords);
      }

      // Shops
      const shopRecords: DBShopRecord[] = Object.values(state.economy.shops || {}).map(s => ({
        id: s.id,
        name: s.name,
        type: s.type,
        locationId: s.locationId,
        ownerName: s.ownerName,
        primaryCurrencyId: s.primaryCurrencyId,
        itemsCount: s.inventory?.length || 0
      }));
      await db.shops.clear();
      if (shopRecords.length > 0) {
        await db.shops.bulkPut(shopRecords);
      }

      // Commodities
      const commRecords: DBCommodityRecord[] = Object.values(state.economy.standardCommodities || {}).map(c => ({
        id: c.id,
        name: c.name,
        category: c.category,
        standardPriceRSU: c.standardPriceRSU
      }));
      await db.commodities.clear();
      if (commRecords.length > 0) {
        await db.commodities.bulkPut(commRecords);
      }

      // Transactions
      const txRecords: DBTransactionRecord[] = (state.economy.transactions || []).slice(0, 100).map(t => ({
        id: t.id,
        timestamp: t.timestamp,
        type: t.type,
        shopId: t.shopId,
        characterId: t.characterId,
        amountPaid: t.amountPaid,
        amountReceived: t.amountReceived,
        note: t.note
      }));
      await db.transactions.clear();
      if (txRecords.length > 0) {
        await db.transactions.bulkPut(txRecords);
      }
    }
  } catch (err) {
    console.error("Error syncing state to relational DB:", err);
  }
}

/**
 * Save game slot in IndexedDB
 */
export async function saveGameToSlot(slotId: string, slotName: string, state: GameState): Promise<GameSaveMeta> {
  const curLoc = state.locations[state.player.locationId];
  const meta: GameSaveMeta = {
    id: slotId,
    name: slotName,
    savedAt: Date.now(),
    locationName: curLoc?.name || "Неизвестная локация",
    playerName: state.player.name || "Герой",
    playerHp: state.player.stats.hp ?? 100,
  };

  const record: SavedGameRecord = {
    id: slotId,
    name: slotName,
    savedAt: Date.now(),
    gameState: state,
    meta
  };

  await db.saves.put(record);
  await syncGameStateToRelationalDB(state);
  return meta;
}

export async function loadGameFromSlot(slotId: string): Promise<GameState | null> {
  const record = await db.saves.get(slotId);
  return record ? record.gameState : null;
}

export async function getAllSaveSlots(): Promise<SavedGameRecord[]> {
  return await db.saves.orderBy('savedAt').reverse().toArray();
}

export async function deleteSaveSlot(slotId: string): Promise<void> {
  await db.saves.delete(slotId);
}

// Initialise tasks table if empty
export async function ensureTasksInitialized(): Promise<void> {
  const count = await db.tasks.count();
  if (count === 0) {
    await db.tasks.bulkPut(INITIAL_PROJECT_TASKS);
  }
}
