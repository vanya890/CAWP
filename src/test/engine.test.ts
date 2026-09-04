import { describe, it, expect } from "vitest";
import { 
  normalizeGameState, 
  applyStateChangesToGame, 
  pickupItem, 
  dropItem, 
  toggleEquipItem, 
  travelToLocation,
  toggleCompanionRecruitment,
  respawnNewPlayerInWorld
} from "../core/engine";
import { validateAndEnforceWorldLore, validateLocationsAndPlayer } from "../core/validator";
import { autoHealPlotHoles } from "../core/reconciler";
import { sanitizeStatDelta, sanitizeStateChanges } from "../core/sanitizer";
import { rollD20, parseActionRolls } from "../core/dnd";
import { retrieveRAGContext, formatRAGContextForPrompt } from "../core/rag";
import { globalTaskManager, INITIAL_PROJECT_TASKS } from "../core/tasks";
import { formatRaceDisplayName, resolveRace } from "../core/relational";
import { GameState } from "../types/game";

const createMockGameState = (): GameState => ({
  player: {
    id: "player",
    name: "Элиас",
    appearance: "Высокий воин в плаще",
    description: "Наемник",
    stats: { hp: 100, maxHp: 100, stamina: 50, strength: 14 },
    statuses: ["Полный сил"],
    locationId: "loc_tavern",
    contextMemory: "Ищу зацепки",
    equipment: {}
  },
  locations: {
    loc_tavern: {
      id: "loc_tavern",
      name: "Таверна 'Пьяный Грифон'",
      description: "Шумный зал с камином.",
      connections: ["loc_square"]
    },
    loc_square: {
      id: "loc_square",
      name: "Рыночная Площадь",
      description: "Торговые ряды и фонтан.",
      connections: ["loc_tavern"]
    }
  },
  characters: {
    npc_bartender: {
      id: "npc_bartender",
      name: "Грим",
      description: "Усатый трактирщик",
      stats: { hp: 60 },
      statuses: [],
      contextMemory: "Подозрительно смотрит",
      locationId: "loc_tavern"
    }
  },
  items: {
    item_sword: {
      id: "item_sword",
      name: "Стальной меч",
      description: "Острый клинок",
      type: "weapon",
      equipSlot: "mainHand",
      ownerId: "player"
    },
    item_mug: {
      id: "item_mug",
      name: "Кружка эля",
      description: "Пенный напиток",
      type: "consumable",
      locationId: "loc_tavern"
    }
  },
  lore: {
    id: "lore_main",
    history: "История королевства",
    preHistory: "Эра драконов",
    lore: "Законы магии",
    factions: {
      "city_guard": {
        id: "city_guard",
        name: "Городская Стража",
        description: "Охрана правопорядка",
        reputationWithPlayer: 0
      }
    },
    characterRelations: "Трактирщик платит дань страже"
  },
  worldContext: "Начало приключения в Весперии",
  history: []
});

describe("Core Engine & Anti-Hallucination Sanitizer", () => {
  it("normalizes and protects game state with complete fallbacks", () => {
    const raw = { player: { name: "Test" } };
    const normalized = normalizeGameState(raw);
    expect(normalized).not.toBeNull();
    expect(normalized?.player.name).toBe("Test");
    expect(normalized?.player.stats.hp).toBe(100);
    expect(Object.keys(normalized?.locations || {}).length).toBeGreaterThan(0);
  });

  it("clamps extreme AI hallucinated stats (e.g. 5,000,000 HP)", () => {
    const clamped = sanitizeStatDelta("hp", 5000000);
    expect(clamped).toBe(100);

    const clampedNegative = sanitizeStatDelta("hp", -999999);
    expect(clampedNegative).toBe(-100);
  });

  it("applies delta stat changes safely without exceeding max boundaries", () => {
    const state = createMockGameState();
    const updated = applyStateChangesToGame(state, {
      playerStatsChanges: { hp: -30 }
    });
    expect(updated.player.stats.hp).toBe(70);
  });

  it("handles player inventory pickup and drop correctly", () => {
    const state = createMockGameState();
    
    // Pick up mug from tavern floor
    const pickedUp = pickupItem(state, "item_mug");
    expect(pickedUp.items["item_mug"].ownerId).toBe("player");
    expect(pickedUp.items["item_mug"].locationId).toBeUndefined();

    // Drop sword onto tavern floor
    const dropped = dropItem(pickedUp, "item_sword");
    expect(dropped.items["item_sword"].ownerId).toBeUndefined();
    expect(dropped.items["item_sword"].locationId).toBe("loc_tavern");
  });

  it("handles equipment toggle correctly", () => {
    const state = createMockGameState();
    
    // Equip sword to mainHand
    const equipped = toggleEquipItem(state, "item_sword");
    expect(equipped.player.equipment?.mainHand).toBe("item_sword");

    // Toggle again to unequip
    const unequipped = toggleEquipItem(equipped, "item_sword");
    expect(unequipped.player.equipment?.mainHand).toBeUndefined();
  });

  it("handles travel between locations", () => {
    const state = createMockGameState();
    const traveled = travelToLocation(state, "loc_square");
    expect(traveled.player.locationId).toBe("loc_square");
    expect(traveled.locations["loc_square"].visited).toBe(true);
  });

  it("updates NPC memory correctly through action changes", () => {
    const state = createMockGameState();
    const updated = applyStateChangesToGame(state, {
      characterMemoryUpdates: [
        { characterId: "npc_bartender", newMemory: "Игрок угостил Грима выпивкой и спросил о контрабандистах." }
      ]
    });
    expect(updated.characters["npc_bartender"].contextMemory).toBe("Игрок угостил Грима выпивкой и спросил о контрабандистах.");
  });

  it("executes D&D D20 dice checks with success thresholds", () => {
    const roll = rollD20("Скрытность", 3, 12);
    expect(roll.dice).toBe("1d20");
    expect(roll.naturalRoll).toBeGreaterThanOrEqual(1);
    expect(roll.naturalRoll).toBeLessThanOrEqual(20);
    expect(roll.total).toBe(roll.naturalRoll + 3);
    expect(roll.formattedString).toContain("🎲 D20 на Скрытность");
  });

  it("parses action rolls on combat or stealth triggers", () => {
    const attackRolls = parseActionRolls("Я атакую мечом стражника", true);
    expect(attackRolls.length).toBe(1);
    expect(attackRolls[0]).toContain("Атаку / Бой");

    const peacefulRolls = parseActionRolls("Я просто смотрю в окно", true);
    expect(peacefulRolls.length).toBe(0);
  });

  it("retrieves relevant RAG context chunks based on semantic similarity", () => {
    const state = createMockGameState();
    state.characters["npc_bartender"].memory = [
      "Грим тайно помогает беженцам из пепельного квартала",
      "Грим боится капитана стражи"
    ];
    state.characters["npc_bartender"].secretGoal = "Накопить золота и сбежать из Весперии";

    const chunks = retrieveRAGContext({
      query: "Грим, расскажи мне о капитане стражи и беженцах",
      characterId: "npc_bartender",
      state,
      topK: 3
    });

    expect(chunks.length).toBeGreaterThan(0);
    expect(chunks.some(c => c.content.includes("капитана стражи"))).toBe(true);

    const formatted = formatRAGContextForPrompt(chunks);
    expect(formatted).toContain("ВЫБОРКА RAG");
    expect(formatted).toContain("Score:");
  });

  it("manages and tracks tasks correctly via TaskManager", () => {
    const all = globalTaskManager.getAllTasks();
    expect(all.length).toBeGreaterThan(0);

    const progress = globalTaskManager.getProgress();
    expect(progress.total).toBe(INITIAL_PROJECT_TASKS.length);
    expect(progress.percent).toBeGreaterThan(0);

    const updated = globalTaskManager.updateTaskStatus("task-01-relational-db", "completed", "Проверено тестами");
    expect(updated?.status).toBe("completed");
    expect(updated?.completionNote).toBe("Проверено тестами");
  });

  it("stores and preserves races, factions and multiple quests in world lore", () => {
    const state = createMockGameState();
    state.lore.worldName = "Весперия";
    state.lore.races = [
      {
        id: "race_elf",
        name: "Лунные Эльфы",
        description: "Древний народ с серебряными волосами.",
        traits: ["Ночное зрение", "Устойчивость к магии"],
        physicalTraits: "Серебряные волосы, заостренные уши"
      }
    ];
    state.lore.quests = [
      {
        id: "q1",
        title: "Тайна Пепельной Чумы",
        description: "Найти источник заражения в катакомбах.",
        type: "main",
        status: "active",
        category: "main",
        currentStage: 10,
        stages: [{ stageId: 10, journalEntry: "Я спустился в катакомбы для расследования." }],
        objectives: [{ id: "obj_1", text: "Осмотреть катакомбы", isCompleted: false }],
        reward: "500 золотых и кольцо защиты"
      },
      {
        id: "q2",
        title: "Долг трактирщика",
        description: "Помочь Гриму расплатиться с наемниками.",
        type: "side",
        status: "active",
        category: "side",
        currentStage: 10,
        stages: [{ stageId: 10, journalEntry: "Грим просит о помощи с наемниками." }],
        objectives: [{ id: "obj_1", text: "Поговорить с главарем наемников", isCompleted: false }],
        reward: "Бесплатный ночлег и зелье исцеления"
      }
    ];

    expect(state.lore.worldName).toBe("Весперия");
    expect(Array.isArray(state.lore.races)).toBe(true);
    expect(state.lore.races?.length).toBe(1);
    expect(state.lore.quests.length).toBe(2);
    expect(state.lore.quests[0].type).toBe("main");
    expect(state.lore.quests[1].type).toBe("side");
  });

  it("normalizes raw AI state with array factions, array glossary, and races", () => {
    const rawInput: any = {
      player: {
        id: "player",
        name: "Герой",
        appearance: "Воин",
        description: "Опытный боец",
        stats: { hp: 100 },
        statuses: ["Готов"],
        locationId: "loc_1"
      },
      locations: {
        loc_1: {
          id: "loc_1",
          name: "Стартовый Город",
          description: "Каменные стены и шум улиц.",
          connections: []
        }
      },
      characters: {},
      items: {},
      lore: {
        id: "lore_test",
        worldName: "Элидиум",
        history: "Хроника времен",
        preHistory: "Древние мифы",
        lore: "Законы мира",
        characterRelations: "Сеть интриг",
        factions: [
          {
            id: "faction_guard",
            name: "Городская Стража",
            description: "Охрана порядка",
            alignment: "Законный",
            reputationWithPlayer: 10
          }
        ],
        glossary: [
          {
            term: "Астральный Кристалл",
            definition: "Редкий накопитель чистой энергии"
          }
        ],
        races: [
          {
            id: "race_human",
            name: "Люди",
            description: "Основное население королевства",
            physicalTraits: "Разнообразный рост и цвет глаз",
            traits: ["Адаптивность"]
          }
        ],
        quests: [
          {
            id: "q_start",
            title: "Первый шаг",
            description: "Поговорить со старейшиной",
            type: "main",
            status: "active"
          }
        ]
      },
      worldContext: "Начало пути"
    };

    const normalized = normalizeGameState(rawInput);
    expect(normalized).toBeDefined();
    expect(normalized?.lore.worldName).toBe("Элидиум");
    expect(normalized?.lore.factions["faction_guard"]).toBeDefined();
    expect((normalized?.lore.factions["faction_guard"] as any).name).toBe("Городская Стража");
    expect(normalized?.lore.glossary?.["Астральный Кристалл"]).toBe("Редкий накопитель чистой энергии");
    expect(normalized?.lore.races?.length).toBe(1);
    expect((normalized?.lore.races as any)?.[0].name).toBe("Люди");
    expect(normalized?.lore.quests?.length).toBe(1);
  });

  it("preserves empty lists without injecting static fallbacks when missing", () => {
    const emptyLoreInput = {
      worldName: "",
      races: [],
      factions: {},
      glossary: []
    };

    const { lore } = validateAndEnforceWorldLore(emptyLoreInput);

    // Static fallbacks must NOT be injected
    expect(lore.races.length).toBe(0);
    expect(Object.keys(lore.factions).length).toBe(0);
    expect(Object.keys(lore.glossary).length).toBe(0);
    expect(lore.deities.length).toBe(0);
  });

  it("handles deities as dictionary objects or arrays in validateAndEnforceWorldLore", () => {
    const dictLoreInput = {
      worldName: "Пантеон Край",
      deities: {
        d1: { name: "Анубис", title: "Страж Душ", domain: "Смерть" }
      }
    };

    const { lore } = validateAndEnforceWorldLore(dictLoreInput);
    expect(lore.deities.length).toBe(1);
    expect(lore.deities[0].name).toBe("Анубис");
  });

  it("autoHealPlotHoles does NOT fabricate fake stubs or entities from text", () => {
    const mockState = createMockGameState();
    mockState.lore.history = "Нужно «очистить» старый алтарь и принести «Сердце Бездны».";

    const { state, healedEntities } = autoHealPlotHoles(mockState);
    expect(healedEntities).toEqual([]);
    expect(state.lore?.glossary?.["Сердце Бездны"]).toBeUndefined();
  });

  it("recruits NPC as companion and moves companion together during player travel", () => {
    const state = createMockGameState();
    const partyState = toggleCompanionRecruitment(state, "npc_bartender");
    expect(partyState.characters["npc_bartender"].isCompanion).toBe(true);
    expect(partyState.characters["npc_bartender"].statuses).toContain("В отряде");

    const traveled = travelToLocation(partyState, "loc_square");
    expect(traveled.player.locationId).toBe("loc_square");
    expect(traveled.characters["npc_bartender"].locationId).toBe("loc_square");
  });

  it("respawns a new hero in the existing living world upon player death", () => {
    const state = createMockGameState();
    state.player.stats.hp = 0;
    state.player.isAlive = false;

    const respawned = respawnNewPlayerInWorld(state, {
      name: "Лириана",
      race: "Эльф",
      archetype: "Следпыт",
      description: "Новый герой, пришедший по следам Элиаса."
    });

    expect(respawned.player.name).toBe("Лириана");
    expect(respawned.player.race).toBe("Эльф");
    expect(respawned.player.stats.hp).toBe(100);
    expect(respawned.player.isAlive).toBe(true);
    // Preserves existing world lore, locations, and characters
    expect(respawned.locations["loc_tavern"]).toBeDefined();
    expect(respawned.characters["npc_bartender"]).toBeDefined();
  });

  it("does NOT automatically materialize NPC in relational database when introduced in narrative text", () => {
    const state = createMockGameState();
    state.history = [{
      role: "narrator",
      content: "Из тумана перед вами материализуется Истощенный Жрец, держащий странный посох.",
      timestamp: Date.now(),
      locationName: "Таверна «Пьяный Дракон»"
    }];

    const healed = normalizeGameState(state);
    expect(healed).not.toBeNull();
    const characters = Object.values(healed!.characters);
    const priest = characters.find(c => c.name.toLowerCase().includes("жрец"));

    // Ensure NO characters are automatically materialized out of thin air from narrative strings
    expect(priest).toBeUndefined();
  });

  it("does NOT automatically materialize item into inventory when mentioned in narrative text", () => {
    const state = createMockGameState();
    state.history = [{
      role: "narrator",
      content: "Вы находите и надеваете Перстень Бездны на указательный палец.",
      timestamp: Date.now(),
      locationName: "Таверна «Пьяный Дракон»"
    }];

    const healed = normalizeGameState(state);
    expect(healed).not.toBeNull();
    const items = Object.values(healed!.items).filter(i => i.ownerId === healed!.player.id);
    const ring = items.find(i => i.name.toLowerCase().includes("перстень"));

    // Ensure NO items are automatically materialized out of thin air from narrative strings
    expect(ring).toBeUndefined();
  });

  it("discovers a new location node and moves player safely when provided with discoveredLocations in state changes", () => {
    const state = createMockGameState();
    const updated = applyStateChangesToGame(state, {
      movePlayerToLocationId: "loc_sunken_grotto",
      discoveredLocations: [{
        id: "loc_sunken_grotto",
        name: "Затонувший Грот",
        description: "Глубокий грот, заполненный светящейся соленой водой и кристаллами.",
        preHistory: "Старая пещера, затопленная в эпоху Сдвига.",
        architecture: "Природная пещера.",
        designDetails: "Влажные стены и капающая вода.",
        atmosphere: "Таинственный полумрак и шум прибоя",
        pointsOfInterest: ["Светящийся алтарь", "Кристальная заводь"],
        weather: "Влажный воздух",
        connections: ["loc_tavern"]
      }]
    });

    expect(updated.player.locationId).toBe("loc_sunken_grotto");
    const newLoc = updated.locations["loc_sunken_grotto"];
    expect(newLoc).toBeDefined();
    expect(newLoc.name).toBe("Затонувший Грот");
    expect(newLoc.atmosphere).toBe("Таинственный полумрак и шум прибоя");
    expect(newLoc.pointsOfInterest).toContain("Светящийся алтарь");
    expect(newLoc.visited).toBe(true);

    // Connected to previous location
    expect(newLoc.connections).toContain("loc_tavern");
  });

  it("formats technical and localized race identifiers into human-readable Russian race names", () => {
    expect(formatRaceDisplayName("race_human")).toBe("Человек");
    expect(formatRaceDisplayName("dark_elf")).toBe("Темный эльф");
    expect(formatRaceDisplayName("high-elf")).toBe("Высший эльф");
    expect(formatRaceDisplayName("dwarf")).toBe("Дворф");
    expect(formatRaceDisplayName("orc")).toBe("Орк");
    expect(formatRaceDisplayName("tiefling")).toBe("Тифлинг");
    expect(formatRaceDisplayName("dragonborn")).toBe("Драконид");
    expect(formatRaceDisplayName("cyborg")).toBe("Киборг");

    const state = createMockGameState();
    state.lore = {
      id: "world_lore",
      worldName: "Фэнтези Мир",
      history: "",
      preHistory: "",
      lore: "",
      factions: {},
      characterRelations: "",
      glossary: {},
      quests: [],
      races: [
        { id: "race_elves", name: "Эльфы", description: "Древний народ лесов.", traits: ["Долгожители", "Магия леса"] }
      ],
      deities: []
    };

    const resolved = resolveRace(state, "elves");
    expect(resolved).not.toBeNull();
    expect(resolved!.id).toBe("race_elves");
    expect(resolved!.name).toBe("Эльфы");
  });

  it("validates and heals generic or broken start location IDs gracefully", () => {
    const brokenLocations: Record<string, any> = {
      loc_tavern: {
        id: "loc_tavern",
        name: "Таверна",
        description: "Шумное место.",
        connections: []
      }
    };
    const player: any = {
      id: "player",
      name: "Герой",
      locationId: "p1"
    };

    const result = validateLocationsAndPlayer(brokenLocations, player);
    expect(result.safeStartLocId).toBeDefined();
    expect(brokenLocations[result.safeStartLocId]).toBeDefined();
    expect(brokenLocations[result.safeStartLocId].name).toBe("Тайная тропа");
    expect(brokenLocations[result.safeStartLocId].atmosphere).toBeDefined();
  });

});

