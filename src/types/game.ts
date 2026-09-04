export type ItemType = "weapon" | "armor" | "consumable" | "quest" | "tool" | "misc";
export type EquipSlot = "mainHand" | "offHand" | "head" | "chest" | "legs" | "accessory" | "cloak" | "feet";

export interface Item {
  id: string;
  name: string;
  description: string;
  type: ItemType;
  equipSlot?: EquipSlot;
  slot?: EquipSlot;
  statModifiers?: Record<string, number>; // Stat modifiers granted when equipped (e.g. { armor: 15, agility: -3 })
  statusEffectsProvided?: Array<StatusEffect | string>; // Status effects/restraints applied to wearer when worn (e.g. Bound hands for handcuffs, Gagged for gag, Blindfolded for blindfold)
  effects?: Record<string, number | string>;
  ownerId?: string; // Player ID or Character ID
  locationId?: string; // If placed on the ground in a location
  isEquipped?: boolean;
  quantity?: number;
  value?: number;
  lore?: string;
}

export interface Faction {
  id: string;
  name: string;
  description: string;
  isEnriched?: boolean;
  reputationWithPlayer: number; // -100 (hostile) to +100 (exalted)
  alignment?: string;
  influence?: string;
  allies?: string[];
  rivals?: string[];
  laws?: string[]; // Code of conduct, taboos, or explicit rules of this faction
  foundingEraId?: string; // Foreign Key to Era where faction was founded
  foundingYear?: number;
  foundingEraName?: string;
}

export interface RaceSubtype {
  name: string;
  description: string;
  traits?: string[];
}

export interface RaceInfo {
  id: string;
  name: string;
  description: string;
  traits: string[];
  physicalTraits?: string;
  culturalTraits?: string[]; // Distinct traditions, rituals, social norms
  subRaces?: RaceSubtype[]; // e.g. High Elves, Dark Elves, Wood Elves
  commonFactions?: string[];
  originEraId?: string; // Foreign Key to Era when race emerged
  originEraName?: string;
}

export type StatusCategory =
  | "sensory"      // Blindfolded, Deaf, Numb
  | "speech"       // Gagged, Muted, Silent, Slurred
  | "action"       // Bound hands, Paralyzed, Knocked down
  | "ailment"      // Poisoned, Severe Headache, Fever, Burning, Bleeding
  | "psychological"// Panicked, Charmed, Terrified, Confused, Enraged
  | "buff";        // Blessed, Hasted, Shielded

export interface StatusEffectRestrictions {
  canSee?: boolean;         // false if blindfolded -> NPC cannot observe visual cues
  canHear?: boolean;        // false if deafened -> NPC cannot hear speech
  canSpeak?: boolean;       // false if gagged/muted -> NPC speech mutated into muffled sounds
  canUseHands?: boolean;    // false if bound -> cannot attack or use items
  canMove?: boolean;        // false if paralyzed/bound
  speechMuffleType?: "gagged" | "slurred" | "groan" | "whisper";
  statModifiers?: Record<string, number>; // e.g. { hpPerTurn: -5, strength: -2 }
}

export interface StatusEffect {
  id: string; // e.g. "gagged", "blindfolded", "deafened", "poisoned", "bound_hands", "headache"
  name: string; // e.g. "Кляп во рту", "Завязанные глаза", "Заткнуты уши", "Отравление"
  category: StatusCategory;
  description: string; // Detail on effect
  icon?: string; // Emoji or Lucide icon key
  severity?: "minor" | "moderate" | "severe";
  durationTurns?: number; // Remaining turns (-1 for indefinite until removed)
  restrictions?: StatusEffectRestrictions;
}

export interface CharacterBackstory {
  chapter1_origins: string;
  chapter2_turningPoint: string;
  chapter3_currentMotives: string;
}

export interface Currency {
  id: string; // e.g. "curr_gold_crown", "curr_elven_dinar", "curr_dwarf_mark", "curr_credit"
  name: string; // e.g. "Имперская золотая крона", "Эльфийский лунный динар"
  code: string; // e.g. "CRN", "EDN", "DMK", "GP", "RUB"
  symbol: string; // e.g. "⛁", "ᛞ", "◈", "₽", "¤"
  description: string;
  issuingFactionId?: string; // Foreign Key to Lore Faction
  issuingFactionName?: string;
  baseRate: number; // Value relative to Reserve Standard Unit (RSU = 1.0). e.g. 1.0, 1.85, 0.45
  rateHistory: Array<{
    timestamp: number;
    rate: number;
    eventNote?: string;
    dateDisplay?: string;
  }>;
  isPrimary?: boolean; // Default world/realm currency
  denomination?: "gold" | "silver" | "copper" | "gem" | "paper" | "energy";
}

export type CommodityCategory = "food" | "lodging" | "gear" | "alchemy" | "transport" | "luxury" | "service";

export interface MarketCommodity {
  id: string; // e.g. "comm_ration", "comm_inn_stay", "comm_sword", "comm_healing_potion"
  name: string;
  category: CommodityCategory;
  standardPriceRSU: number; // Base standard price in Reserve Units (RSU)
  currentAveragePrice?: Record<string, number>; // Calculated price in each currency
  priceHistory: Array<{
    timestamp: number;
    priceRSU: number;
    reason?: string;
  }>;
  description: string;
}

export type ShopType = "blacksmith" | "apothecary" | "general" | "magic" | "tavern" | "bank" | "black_market";

export interface ShopInventoryItem {
  itemId: string;
  item: Item;
  priceInPrimaryCurrency: number;
  stockQuantity: number;
}

export interface Shop {
  id: string; // e.g. "shop_iron_anvil", "shop_herbal_leaf"
  name: string;
  type: ShopType;
  locationId: string; // Foreign Key to parent Location
  ownerCharacterId?: string; // Foreign Key to NPC Merchant
  ownerName: string;
  description: string;
  primaryCurrencyId: string; // Primary currency used for pricing
  acceptedCurrencyIds: string[]; // List of currencies this shop accepts
  haggleDifficulty: number; // D&D DC check for persuasion/bargaining (e.g. 12-16)
  haggleStatus?: {
    attempted: boolean;
    success: boolean;
    discountPercent: number; // e.g. 15 (means 15% discount on buy, +15% on sell)
    rollResult?: string;
  };
  merchantPurse: Record<string, number>; // Currency balances of the merchant e.g. { curr_gold_crown: 650 }
  inventory: ShopInventoryItem[];
  bankCommissionPercent?: number; // Commission percentage if shop handles currency exchange (e.g. 4.5%)
}

export interface EconomicTransaction {
  id: string;
  timestamp: number;
  type: "buy" | "sell" | "exchange" | "haggle_reward" | "quest_reward" | "service";
  shopId?: string;
  merchantName?: string;
  characterId: string;
  fromCurrencyId?: string;
  toCurrencyId?: string;
  amountPaid: number;
  amountReceived: number;
  feeAmount?: number;
  itemId?: string;
  itemName?: string;
  quantity?: number;
  locationId?: string;
  locationName?: string;
  note?: string;
}

export interface MacroeconomicEvent {
  id: string;
  title: string;
  description: string;
  trigger: "era_change" | "deity_manifest" | "faction_war" | "famine" | "trade_route_opened" | "custom";
  affectedCurrencyIds: string[];
  rateMultipliers: Record<string, number>;
  affectedCommodities?: Record<string, number>;
  timestamp: number;
  dateDisplay?: string;
}

export interface WorldEconomy {
  baseReserveUnitName: string; // e.g. "Стандартный золотой империал (RSU)"
  currencies: Record<string, Currency>;
  standardCommodities: Record<string, MarketCommodity>;
  shops: Record<string, Shop>;
  transactions: EconomicTransaction[];
  macroEvents: MacroeconomicEvent[];
  lastRecalculationTimestamp: number;
}

export interface Character {
  id: string;
  name: string;
  description: string;
  isEnriched?: boolean;
  backstory?: CharacterBackstory; // Detailed multi-chapter personal backstory
  personalityNuances?: string;
  secretAgenda?: string;
  shortTermGoal?: string; // Immediate desires driving their current actions
  longTermGoal?: string;  // Lifetime ambition or end-game objective
  secrets?: string[]; // Things they are actively hiding
  visualQuirks?: string;
  plotRelevance?: string;
  currentAgenda?: string;
  race?: string; // Display name or slug
  raceId?: string; // Foreign Key to Lore Race (e.g. 'race_elf', 'race_human')
  subRaceId?: string; // Foreign Key to sub-race if any
  patronDeityId?: string; // Foreign Key to worshipped Deity (e.g. 'deity_solaris')
  appearance?: string;
  booruTags?: string; // e.g. "1girl, blonde hair, blue eyes, steel armor, confident"
  personalityArchetype?: string; // e.g. "Цундэрэ", "Кудэрэ", "Мудрый наставник", "Коварный торговец"
  archetype?: string;
  personality?: string;
  dialogueStyle?: string; // Distinctive speech pattern
  secretGoals?: string; // Hidden motivation
  secretGoal?: string;
  gender?: string; // Gender/Sex e.g., "Мужской", "Женский"
  bodyType?: string; // Body shape/figure e.g., "Атлетическое", "Хрупкое", "Плотное"
  eyeColor?: string; // Eye color e.g., "Янтарно-золотые", "Стальные серые"
  hairColor?: string; // Hair color e.g., "Пепельно-белые", "Иссиня-черные"
  hairLength?: string; // Hair length e.g., "Длинные до пояса", "Короткий ежик"
  clothing?: string; // Clothes e.g., "Кожаный колет, пыльные походные сапоги"
  memory?: string[];
  faction?: string; // Faction ID or Name
  factionId?: string;
  stats: Record<string, number>; // e.g. { hp: 100, maxHp: 100, stamina: 50, strength: 12, agility: 14, ... }
  statuses: string[]; // e.g. ["Настороже", "Благословение", "Ранен"]
  statusEffects?: StatusEffect[]; // Structured status effects with behavioral restrictions
  contextMemory: string; // Personal NPC memory of previous interactions with player
  locationId: string;
  dialogueHooks?: string[];
  equipment?: Equipment;
  isAlive?: boolean;
  isCompanion?: boolean;
  relationshipLevel?: number; // e.g. -100 to 100
  relationshipStatus?: string; // e.g. "Союзник", "Друг", "Враг", "Нейтрал", "Напарник"
  aliases?: Array<{
    name: string;
    isTitle: boolean;
    description?: string;
  }>;
  exists?: boolean;
  existingCharacterId?: string;
  relationshipScales?: {
    trust: number;       // Доверие: -100 to 100
    affection: number;   // Симпатия/Романтика/Любовь: -100 to 100
    respect: number;     // Уважение: -100 to 100
    hostility: number;   // Враждебность: -100 to 100
  };
  wallet?: Record<string, number>; // Currency ID -> balance (e.g. { curr_gold_crown: 150, curr_elven_dinar: 20 })
  primaryCurrencyId?: string;
  occupation?: string;
  role?: string;
  shopLocationId?: string; // Foreign Key to establishment Location if running a store/building
  isStreetVendor?: boolean; // True if selling items directly on street without an establishment building
}

export interface Equipment {
  mainHand?: string; // Item ID
  offHand?: string;  // Item ID
  head?: string;     // Item ID
  chest?: string;    // Item ID
  legs?: string;     // Item ID
  accessory?: string;// Item ID
  cloak?: string;    // Item ID (Плащ / Накидка)
  feet?: string;     // Item ID (Обувь / Сапоги)
}

export interface Player extends Character {
  appearance: string;
  booruTags?: string;
  equipment?: Equipment;
}

export interface Location {
  id: string;
  name: string;
  description: string;
  isEnriched?: boolean;
  preHistory?: string;
  architecture?: string; // Architectural style and predominant materials
  designDetails?: string; // Specific design choices, sensory details or spooky features
  atmosphere?: string; // Dominant sensory and psychological tone
  weather?: string; // e.g. "Ясное небо", "Пепельная буря", "Дождь из пыльцы фей"
  weatherEffect?: string;
  laws?: string[]; // e.g. ["Запрещено ношение открытого оружия", "Магия крови карается казнью"]
  pointsOfInterest?: string[]; // Specific shops, monuments, hidden alleys
  factionId?: string; // Which faction controls this place
  dominantRaceId?: string; // Foreign Key to dominant Race in this territory
  patronDeityId?: string; // Foreign Key to patron deity or temple god of this location
  parentLocationId?: string; // Sub-location support (city -> tavern -> cellar)
  connections: string[]; // Connected location IDs
  coordinates?: { x: number; y: number }; // For node-based mini-map visualization
  visited?: boolean;
  dangerLevel?: string;
  securityLevel?: string;
  shopIds?: string[]; // IDs of shops, banks, and merchant stalls in this location
  isCommercialEstablishment?: boolean; // True if this location is a building (forge, herbal shop, bank, tavern)
  establishmentType?: "blacksmith" | "alchemy_herbal" | "bank" | "tavern_inn" | "shop_general" | "temple" | "workshop" | "street_stall" | "other";
  ownerCharacterId?: string; // Foreign Key to owner NPC
}

export interface WorldDate {
  era: string; // e.g. "Эра Драконов"
  year: number;
  monthName: string;
  day: number;
  timeOfDay: "Рассвет" | "День" | "Закат" | "Ночь" | "Глубокая полночь";
  hour: number;
}

export interface QuestStage {
  stageId: number | string; // e.g. 10, 20, 30... (Skyrim stage numbers) or string identifiers
  journalEntry: string; // The chronicle log text recorded in player's journal at this stage
  objective?: string; // Target objective description active at this stage
  isCompleted?: boolean;
  dateRecorded?: string; // In-game world date when this stage was reached
}

export interface QuestObjective {
  id: string;
  text: string;
  isCompleted: boolean;
  isOptional?: boolean;
  targetLocationId?: string;
  targetNpcId?: string;
  targetItemId?: string;
}

export interface QuestReward {
  gold?: number;
  xp?: number;
  items?: string[];
  reputation?: Record<string, number>;
  description?: string;
}

export interface Quest {
  id: string;
  title: string;
  description: string;
  type: "main" | "side";
  category?: "main" | "faction" | "side" | "bounty" | "misc" | "daedric";
  status: "offered" | "active" | "completed" | "failed" | "declined";
  currentStage: number | string; // Current stage index/id
  stages: QuestStage[]; // Ordered history of stages reached and journal logs
  objectives: QuestObjective[]; // Sub-objectives with completion flags
  giverName?: string;
  giverId?: string;
  locationId?: string;
  targetLocationId?: string;
  targetNpcId?: string; // Foreign Key to target character
  targetItemId?: string; // Foreign Key to target item or artifact
  factionId?: string; // Foreign Key to related faction
  reward?: string; // Human summary
  rewards?: QuestReward; // Structured reward data
  offeredAtDate?: string;
  acceptedAtDate?: string;
  completedAtDate?: string;
}

export interface DeityRelationship {
  targetDeityId: string;
  targetDeityName?: string;
  type: "ally" | "enemy" | "rival" | "consort" | "creator" | "subordinate" | "sibling" | "neutral";
  description: string;
}

export interface Deity {
  id: string;
  name: string;
  title: string; // e.g. "Бог Звездной Бездны"
  domain: string; // e.g. "Время, Тьма, Магия"
  domains?: string[]; // Detailed array of spheres of influence
  description: string;
  holySymbol?: string; // Sacred relic, mark, or talisman
  symbol?: string; // Legacy fallback
  alignment?: string; // e.g. "Законно-добрый", "Хаотично-нейтральный"
  cultType?: string; // e.g. "Имперская теократия", "Тайный эзотерический орден", "Шаманизм"
  sacredAnimals?: string[]; // Sacred beasts, totems or avatars
  sacredColors?: string[]; // Cultic and ceremonial colors
  commandments?: string[]; // Divine laws, dogmas or commandments
  taboos?: string[]; // Forbidden sins, sacrileges and taboos
  placesOfWorship?: string[]; // Shrines, ziggurats, groves, cathedral styles
  blessings?: string[]; // Favors and blessings bestowed upon devout worshippers
  curses?: string[]; // Retributions and curses upon blasphemers and apostates
  associatedArtifacts?: string[]; // Sacred divine relics known in history
  relationships?: DeityRelationship[]; // Structured web of divine relationships
  rivalDeityIds?: string[]; // Legacy compatibility: enemies in the pantheon
  alliedDeityIds?: string[]; // Legacy compatibility: allies in the pantheon
  followersFactionId?: string;
  followersFactionName?: string;
  patronLocationIds?: string[]; // Locations / cities dedicated to this deity
  originEraId?: string; // Foreign Key to Era of origin/birth
  originYear?: number;
  originEraName?: string;
}

export interface LocationTransitionProposal {
  id?: string;
  targetLocationId: string;
  targetLocationName?: string;
  proposalText?: string;
  reason?: string;
  inviterCharacterId?: string;
  inviterCharacterName?: string;
  inviterRole?: "companion" | "guide" | "stranger" | "merchant" | "scout" | "guard" | "captor" | "other";
  isStranger?: boolean; // True if this NPC is a stranger or non-companion proposing to lead the way
  accompanyingCharacterIds?: string[];
  accompanyingCharacterNames?: string[];
  isForced?: boolean; // True only for involuntary forced movements (arrest, prison, abduction, teleport)
  forcedReason?: string;
}

export interface Era {
  id: string; // e.g. "era_first_age", "era_dragon_dawn"
  name: string; // e.g. "Первая Эра: Заря Перворожденных"
  order: number; // Chronological order (1, 2, 3...)
  startYear?: number;
  endYear?: number; // Omitted if current ongoing era
  description: string;
  majorEventsSummary?: string;
  theme?: string;
  icon?: string;
}

export interface TimelineEvent {
  id?: string;
  year: number;
  eraId?: string; // Foreign Key to Era
  era?: string;
  title?: string;
  description: string;
  participants: string[]; // Character, Faction, or Deity IDs
  locationId?: string; // Where the historical event occurred
}

export interface NPCRelationship {
  npc1Id: string;
  npc2Id: string;
  relationship: string;
  trustScore: number;
}

export interface WorldLore {
  id: string;
  worldName?: string;
  history: string;
  preHistory: string;
  lore: string;
  factions: Record<string, Faction | string>; // Map of factions or descriptions
  characterRelations: string; // Web of alliances, betrayals, rivalries
  glossary?: Record<string, string>; // Dictionary of world-specific terms & artifacts
  quests?: Quest[];
  races?: Record<string, RaceInfo> | RaceInfo[];
  deities?: Deity[]; // Pantheon of gods and primordial entities
  eras?: Era[]; // Chronological Eras / Epochs of the world
  timelineEvents?: TimelineEvent[]; // Dynamic evolution of world history
  npcRelationships?: NPCRelationship[]; // Graph of NPC interactions
  currentDate?: WorldDate;
  originalPrompt?: string;
  specialMechanics?: string;
  worldDangers?: string;
  commonKnowledge?: string;
  publicPreferences?: string;
  roleplayAudit?: boolean;
  economy?: WorldEconomy;
}

export interface HistoryStateBadge {
  type: "hp_loss" | "hp_gain" | "stamina_loss" | "stamina_gain" | "mana_loss" | "mana_gain" | "gold_gain" | "gold_loss" | "status_gain" | "status_loss" | "item_gain" | "item_loss" | "location_move" | "quest_offered" | "quest_completed" | "quest_failed";
  label: string;
  sublabel?: string;
  diff?: string | number;
}

export interface HistoryEntry {
  id?: number;
  role: "system" | "player" | "narrator" | "character";
  speakerName?: string;
  content: string;
  narrativeBlocks?: NarrativeBlock[];
  callToAction?: string;
  characterId?: string;
  timestamp: number;
  hiddenRolls?: string[];
  locationName?: string;
  stateBadges?: HistoryStateBadge[];
  npcAutonomousActions?: Array<{
    npcId: string;
    actionTaken: string;
    outcome: string;
  }>;
  rawAiResponse?: any;
  unusedFields?: string[];
}

export type Difficulty = "easy" | "normal" | "hard";

export interface AIConfig {
  provider: "gemini" | "custom";
  model: string;
  customEndpoint?: string;
  customApiKey?: string;
  language: "ru" | "en";
  ageRating?: "6+" | "16+" | "21+";
  nsfwMode?: boolean;
  showHiddenRolls: boolean;
  difficulty: Difficulty;
}

export interface GameSaveMeta {
  id: string;
  name: string;
  savedAt: number;
  locationName: string;
  playerName: string;
  playerHp: number;
  playTimeMinutes?: number;
}

export interface GameState {
  player: Player;
  locations: Record<string, Location>;
  characters: Record<string, Character>;
  items: Record<string, Item>;
  lore: WorldLore;
  worldContext: string;
  history: HistoryEntry[];
  worldDate?: WorldDate;
  economy?: WorldEconomy;
  pendingLocationProposal?: LocationTransitionProposal | null;
  isGameOver?: boolean;
  gameOverReason?: string;
}

export interface NarrativeBlock {
  type: "narrator" | "dialogue" | "action";
  text: string;
  speakerId?: string;
  speakerName?: string;
}

export interface ActionStateChanges {
  playerStatsChanges?: Record<string, number>;
  playerStatusesAdded?: string[];
  playerStatusesRemoved?: string[];
  itemsAddedToInventory?: Partial<Item>[];
  itemsRemovedFromInventory?: string[]; // Item IDs
  equipmentChanges?: Partial<Equipment>;
  movePlayerToLocationId?: string;
  isForcedMove?: boolean;
  forcedMoveReason?: string;
  accompanyingCharacterIds?: string[];
  proposedLocationTransition?: LocationTransitionProposal;
  locationChanges?: {
    descriptionUpdate?: string;
    charactersAdded?: Character[];
    charactersRemoved?: string[]; // Character IDs
    itemsAdded?: Item[];
    itemsRemoved?: string[]; // Item IDs
  };
  characterMemoryUpdates?: Array<{
    characterId: string;
    newMemory: string;
  }>;
  characterStatusUpdates?: Array<{
    characterId: string;
    statusesAdded?: string[];
    statusesRemoved?: string[];
  }>;
  characterPropertyUpdates?: Array<{
    characterId: string;
    name?: string;
    race?: string;
    raceId?: string;
    subRaceId?: string;
    patronDeityId?: string;
    faction?: string;
    factionId?: string;
    description?: string;
    appearance?: string;
    personalityArchetype?: string;
    relationshipStatus?: string;
    currentAgenda?: string;
    aliases?: Array<{ name: string; isTitle: boolean; description?: string }>;
    relationshipScales?: { trust: number; affection: number; respect: number; hostility: number };
  }>;
  npcStatsChanges?: Array<{ npcId: string, hpDelta: number }>;
  factionReputationChanges?: Array<{ factionId: string, reputationDelta: number }>;
  discoveredLocations?: Location[];
  weatherChanges?: {
    locationId?: string;
    weather: string;
    weatherEffect?: string;
  };
  newQuestsOffered?: Quest[]; // Newly proposed or offered quests waiting for player acceptance
  questUpdates?: Array<{
    id: string;
    title?: string;
    description?: string;
    type?: "main" | "side";
    category?: "main" | "faction" | "side" | "bounty" | "misc" | "daedric";
    status?: "offered" | "active" | "completed" | "failed" | "declined";
    currentStage?: number | string;
    newJournalEntry?: string; // New narrative chronicle text for the current/new stage
    completedObjectiveIds?: string[]; // Objective IDs that were satisfied
    newObjectives?: QuestObjective[];
    reward?: string;
    rewards?: QuestReward;
  }>;
  glossaryEntriesAdded?: Array<{ term: string, definition: string }>;
  deitiesAdded?: Deity[];
  npcAutonomousActions?: Array<{
    npcId: string;
    actionTaken: string;
    outcome: string;
  }>;
  factionsAdded?: Faction[];
  racesAdded?: RaceInfo[];
  timelineEventsAdded?: Array<{
    year: number;
    description: string;
    participants: string[];
  }>;
  npcRelationshipsAdded?: Array<{
    npc1Id: string;
    npc2Id: string;
    relationship: string;
    trustScore: number;
  }>;
  walletChanges?: Record<string, number>; // Currency ID -> delta for player wallet (e.g. { curr_gold_crown: -20, curr_silver: 5 })
  npcWalletChanges?: Record<string, Record<string, number>>; // NPC ID -> { currencyId: delta }
  currencyRateUpdates?: Array<{
    currencyId: string;
    newBaseRate: number;
    eventNote?: string;
  }>;
  shopsAdded?: Shop[];
  shopsUpdated?: Array<{
    id: string;
    merchantPurseChanges?: Record<string, number>;
    itemsAdded?: ShopInventoryItem[];
    itemsRemoved?: string[]; // Item IDs
    haggleStatus?: {
      attempted: boolean;
      success: boolean;
      discountPercent: number;
      rollResult?: string;
    };
  }>;
  economicTransactionsAdded?: EconomicTransaction[];
  macroeconomicEventsAdded?: MacroeconomicEvent[];
  advanceHours?: number;
}

export interface ActionResult {
  narrative: string;
  narrativeBlocks?: NarrativeBlock[];
  callToAction?: string;
  roleplayAudit?: boolean;
  isGameOver?: boolean;
  gameOverReason?: string;
  hiddenRolls?: string[];
  requestedSkillChecks?: Array<{ skill: string; dc: number; reason?: string }>;
  stateChanges?: ActionStateChanges;
  suggestedActions?: string[];
  _unusedFields?: string[];
  _modelMeta?: any;
}
