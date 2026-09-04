import { describe, it, expect } from "vitest";
import { 
  generateCurrenciesForWorld, 
  generateInitialShops, 
  performHaggleCheck, 
  executeBuyItem, 
  executeSellItem, 
  executeCurrencyExchange,
  calculateItemPrice,
  getPlayerTotalNetWorthRSU
} from "../core/economy";
import { buildRelationalGraph } from "../core/relational";
import { GameState, Currency, Shop, Character } from "../types/game";

describe("Dynamic World Economy & NPC Merchant System", () => {
  const mockState: GameState = {
    player: {
      id: "player-1",
      name: "Альдрин",
      archetype: "Маг",
      race: "Человек",
      locationId: "loc-1",
      wallet: {
        "curr_gold": 100,
        "curr_silver": 50
      },
      stats: {
        strength: 10,
        dexterity: 12,
        constitution: 10,
        intelligence: 16,
        wisdom: 14,
        charisma: 16
      }
    } as any,
    locations: {
      "loc-1": {
        id: "loc-1",
        name: "Вольный Город Эльдерон",
        description: "Оживленный торговый перекресток королевства.",
        type: "city",
        tags: []
      } as any
    },
    characters: {
      "char-merchant-1": {
        id: "char-merchant-1",
        name: "Бран Торговец",
        archetype: "Купец",
        locationId: "loc-1",
        relationshipStatus: "Нейтральный",
        relationshipScales: { trust: 50, respect: 50, hostility: 0 },
        dialogueQuirks: ["Любит считать каждую монету"]
      } as any
    },
    items: {},
    lore: {
      factions: [
        {
          id: "faction-crown",
          name: "Королевская Торговая Гильдия",
          influence: 80,
          wealth: 95
        }
      ],
      races: [
        {
          id: "race-elves",
          name: "Высшие Эльфы",
          description: "Древний народ мастеров"
        }
      ]
    } as any,
    economy: {
      baseReserveUnitName: "RSU",
      currencies: {},
      standardCommodities: {},
      shops: {},
      transactions: [],
      macroEvents: []
    },
    history: []
  } as any;

  it("dynamically generates currencies linked to factions and races", () => {
    const currencies = generateCurrenciesForWorld(mockState);
    expect(Object.keys(currencies).length).toBeGreaterThanOrEqual(2);

    const factionCurrencies = Object.values(currencies).filter(c => c.issuingFactionId === "faction-crown");
    expect(factionCurrencies.length).toBeGreaterThan(0);
    expect(factionCurrencies[0].issuingFactionName).toBe("Королевская Торговая Гильдия");
  });

  it("links currencies to factions in the relational graph", () => {
    const currencies = generateCurrenciesForWorld(mockState);
    const stateWithCurrencies: GameState = {
      ...mockState,
      economy: {
        ...mockState.economy,
        currencies
      }
    };

    const graph = buildRelationalGraph(stateWithCurrencies);
    const currencyNodes = Object.values(graph.nodes).filter(n => n.type === "currency");
    expect(currencyNodes.length).toBeGreaterThan(0);

    const currencyEdges = graph.edges.filter(e => e.label.includes("эмитент") || e.label.includes("валюта") || e.label.includes("Валюта"));
    expect(currencyEdges.length).toBeGreaterThan(0);
  });

  it("generates initial shops with living NPC character owners", () => {
    const currencies = generateCurrenciesForWorld(mockState);
    const shops = generateInitialShops(mockState, currencies);

    expect(Object.keys(shops).length).toBeGreaterThanOrEqual(2);
    expect(Object.keys(mockState.characters).length).toBeGreaterThanOrEqual(2);

    Object.values(shops).forEach(shop => {
      expect(shop.ownerCharacterId).toBeDefined();
      expect(shop.ownerName).toBeDefined();
      expect(shop.merchantPurse).toBeDefined();
    });
  });

  it("performs haggling with NPC dialogue, relationship updates, and roll evaluation", () => {
    const currencies = generateCurrenciesForWorld(mockState);
    const currId = Object.keys(currencies)[0];

    const stateWithShop: GameState = {
      ...mockState,
      economy: {
        ...mockState.economy,
        currencies,
        shops: {
          "shop-1": {
            id: "shop-1",
            name: "Лавка Брана",
            description: "Торговая лавка Брана",
            locationId: "loc-1",
            type: "general",
            ownerCharacterId: "char-merchant-1",
            ownerName: "Бран Торговец",
            primaryCurrencyId: currId,
            acceptedCurrencyIds: [currId],
            merchantPurse: { [currId]: 200 },
            haggleDifficulty: 10,
            inventory: []
          } as unknown as Shop
        }
      }
    };

    const result = performHaggleCheck(
      stateWithShop,
      "shop-1",
      "persuasion",
      "«Уважаемый Бран, я регулярно покупаю у вас припасы для экспедиций!»"
    );

    expect(result.nextState).toBeDefined();
    expect(result.narrative).toBeDefined();
    expect(result.npcDialogue).toBeDefined();

    const updatedShop = result.nextState.economy.shops["shop-1"];
    expect(updatedShop.haggleStatus?.attempted).toBe(true);

    const updatedOwner = result.nextState.characters["char-merchant-1"];
    expect(updatedOwner.relationshipScales).toBeDefined();
  });

  it("executes currency exchange with bank commission", () => {
    const currencies: Record<string, Currency> = {
      "curr_a": { id: "curr_a", name: "Золотой", symbol: "З", code: "GLD", baseRate: 1.0, isPrimary: true, description: "", rateHistory: [] },
      "curr_b": { id: "curr_b", name: "Серебряный", symbol: "С", code: "SLV", baseRate: 0.1, isPrimary: false, description: "", rateHistory: [] }
    };

    const stateWithBank: GameState = {
      ...mockState,
      player: {
        ...mockState.player,
        wallet: {
          "curr_a": 10,
          "curr_b": 0
        }
      },
      economy: {
        ...mockState.economy,
        currencies,
        shops: {
          "bank-1": {
            id: "bank-1",
            name: "Банкирский Дом",
            description: "Главный банк города",
            locationId: "loc-1",
            type: "bank",
            ownerName: "Банкир",
            primaryCurrencyId: "curr_a",
            acceptedCurrencyIds: ["curr_a", "curr_b"],
            merchantPurse: { "curr_a": 100, "curr_b": 1000 },
            bankCommissionPercent: 5,
            haggleDifficulty: 15,
            inventory: []
          } as unknown as Shop
        },
        transactions: []
      }
    };

    const result = executeCurrencyExchange(stateWithBank, "bank-1", "curr_a", "curr_b", 5);
    expect(result.success).toBe(true);

    const nextPlayer = result.nextState.player;
    expect(nextPlayer.wallet["curr_a"]).toBe(5);
    expect(nextPlayer.wallet["curr_b"]).toBeGreaterThan(40);
    expect(result.nextState.economy.transactions.length).toBe(1);
  });
});
