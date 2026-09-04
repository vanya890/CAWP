import { 
  GameState, 
  WorldEconomy, 
  Currency, 
  MarketCommodity, 
  Shop, 
  ShopInventoryItem, 
  EconomicTransaction, 
  MacroeconomicEvent, 
  Item,
  Player,
  Character,
  Location
} from "../types/game";

/**
 * Standard Reserve Standard Unit (RSU) definition.
 * 1.0 RSU represents the baseline standard value of 1 pure standard gold weight.
 */

export const DEFAULT_COMMODITIES: Array<Omit<MarketCommodity, "currentAveragePrice">> = [
  {
    id: "comm_ration",
    name: "Походный суточный рацион",
    category: "food",
    standardPriceRSU: 2,
    priceHistory: [{ timestamp: Date.now() - 86400000 * 3, priceRSU: 2, reason: "Стандартная стабильная цена" }],
    description: "Сытный сухой паёк из вяленого мяса, сухарей, сухофруктов и чистой воды."
  },
  {
    id: "comm_inn_stay",
    name: "Ночлег в таверне с теплым ужином",
    category: "lodging",
    standardPriceRSU: 5,
    priceHistory: [{ timestamp: Date.now() - 86400000 * 3, priceRSU: 5, reason: "Обычная плата за комнату и очаг" }],
    description: "Чистая кровать в городской таверне, миска горячей похлёбки и кружка эля."
  },
  {
    id: "comm_healing_potion",
    name: "Малое целебное зелье",
    category: "alchemy",
    standardPriceRSU: 15,
    priceHistory: [{ timestamp: Date.now() - 86400000 * 3, priceRSU: 15, reason: "Алхимическая гильдия" }],
    description: "Флакон с рубиновым настоем трав, затягивающий свежие раны и ожоги."
  },
  {
    id: "comm_iron_sword",
    name: "Стальной меч добротной ковки",
    category: "gear",
    standardPriceRSU: 25,
    priceHistory: [{ timestamp: Date.now() - 86400000 * 3, priceRSU: 25, reason: "Стандартный кузнечный ценник" }],
    description: "Сбалансированный длинный клинок из закалённой углеродистой стали с кожаной рукоятью."
  },
  {
    id: "comm_travel_cloak",
    name: "Плотный дорожный плащ",
    category: "gear",
    standardPriceRSU: 8,
    priceHistory: [{ timestamp: Date.now() - 86400000 * 3, priceRSU: 8, reason: "Ремесленный ряд" }],
    description: "Вощёный шерстяной плащ с капюшоном, защищающий от дождя, ветра и дорожной пыли."
  },
  {
    id: "comm_horse_mount",
    name: "Верховая выносливая лошадь",
    category: "transport",
    standardPriceRSU: 120,
    priceHistory: [{ timestamp: Date.now() - 86400000 * 3, priceRSU: 120, reason: "Конный двор" }],
    description: "Обученный верховой скакун с прочным седлом, уздечкой и походными перемётными сумами."
  },
  {
    id: "comm_knight_plate",
    name: "Полный латный рыцарский доспех",
    category: "gear",
    standardPriceRSU: 350,
    priceHistory: [{ timestamp: Date.now() - 86400000 * 3, priceRSU: 350, reason: "Оружейная гильдия мастеров" }],
    description: "Тяжелый комплект чеканных стальных лат с поддоспешником, наплечниками и шлемом."
  },
  {
    id: "comm_magic_scroll",
    name: "Свиток защитного магического барьера",
    category: "luxury",
    standardPriceRSU: 60,
    priceHistory: [{ timestamp: Date.now() - 86400000 * 3, priceRSU: 60, reason: "Гильдия чародеев" }],
    description: "Пергамент с древними защитными рунами, создающий кратковременный кинетический щит."
  },
  {
    id: "comm_fine_wine",
    name: "Бутылка марочного эльфийского вина",
    category: "luxury",
    standardPriceRSU: 30,
    priceHistory: [{ timestamp: Date.now() - 86400000 * 3, priceRSU: 30, reason: "Импортный караван" }],
    description: "Изысканное сладковатое вино многолетней выдержки из виноградников Солнечной Долины."
  }
];

/**
 * Generates thematic currencies based strictly on world lore, actual factions, races, and setting context.
 * Strict rule: Currencies are ONLY generated for factions and races that actually exist in the game state.
 */
export function generateCurrenciesForWorld(state: GameState): Record<string, Currency> {
  const currencies: Record<string, Currency> = {};
  const promptLower = (state.lore?.originalPrompt || state.worldContext || "").toLowerCase();
  const factionsList = Object.values(state.lore?.factions || {});
  const racesList = Array.isArray(state.lore?.races) 
    ? state.lore.races 
    : Object.values(state.lore?.races || {});
  const now = Date.now();

  const isSciFi = promptLower.includes("кибер") || promptLower.includes("космос") || promptLower.includes("sci-fi") || promptLower.includes("будущ") || promptLower.includes("планет") || promptLower.includes("галактик");
  const isPostApoc = promptLower.includes("постапок") || promptLower.includes("радиац") || promptLower.includes("пустош") || promptLower.includes("fallout") || promptLower.includes("сталкер");
  const isModern = promptLower.includes("современ") || promptLower.includes("городск") || promptLower.includes("детектив") || promptLower.includes("рубл") || promptLower.includes("доллар");

  // Helper to get sanitized code from faction name
  const makeCode = (name: string, fallback: string): string => {
    const letters = name.replace(/[^a-zA-Zа-яА-Я0-9]/g, "").toUpperCase();
    if (letters.length >= 3) return letters.substring(0, 3);
    return fallback;
  };

  if (isSciFi) {
    // Sci-Fi Set
    const mainFaction = factionsList[0];
    const secondFaction = factionsList[1];

    currencies["curr_credit"] = {
      id: "curr_credit",
      name: "Галактический Кредит",
      code: "CRD",
      symbol: "⯐",
      description: "Универсальная цифровая валюта Центрального Консорциума, обеспеченная квантовой энергией.",
      baseRate: 1.0,
      isPrimary: true,
      denomination: "energy",
      issuingFactionId: typeof mainFaction === "object" ? mainFaction?.id : undefined,
      issuingFactionName: typeof mainFaction === "object" ? mainFaction?.name : "Центральный Консорциум",
      rateHistory: [
        { timestamp: now - 86400000 * 4, rate: 1.0, eventNote: "Стабильный курс Центрального Банка" }
      ]
    };

    if (secondFaction && typeof secondFaction === "object") {
      const code = makeCode(secondFaction.name, "CORP");
      const cId = `curr_${secondFaction.id || "corp"}`;
      currencies[cId] = {
        id: cId,
        name: `Вексель фракции «${secondFaction.name}»`,
        code,
        symbol: "§",
        description: `Официальная корпоративная расчётная единица фракции ${secondFaction.name}.`,
        baseRate: 1.45,
        denomination: "paper",
        issuingFactionId: secondFaction.id,
        issuingFactionName: secondFaction.name,
        rateHistory: [
          { timestamp: now - 86400000 * 4, rate: 1.35, eventNote: "Квартальный финансовый отчёт" },
          { timestamp: now, rate: 1.45, eventNote: "Увеличение промышленных активов" }
        ]
      };
    }

    currencies["curr_nano_bit"] = {
      id: "curr_nano_bit",
      name: "Нано-Чип",
      code: "NCHIP",
      symbol: "⟠",
      description: "Материальные физические чипы памяти, используемые на чёрных рынках и в теневых секторах.",
      baseRate: 0.25,
      denomination: "copper",
      rateHistory: [
        { timestamp: now - 86400000 * 4, rate: 0.25, eventNote: "Оборот внешнего кольца" }
      ]
    };
  } else if (isPostApoc) {
    // Post-Apocalyptic Set
    currencies["curr_caps"] = {
      id: "curr_caps",
      name: "Бутылочная крышка",
      code: "CAP",
      symbol: "⛁",
      description: "Стандартная разменная единица пустошей, защищённая от лёгкой подделки довоенным штампом.",
      baseRate: 0.5,
      isPrimary: true,
      denomination: "copper",
      rateHistory: [
        { timestamp: now - 86400000 * 4, rate: 0.5, eventNote: "Стабильный курс караванщиков" }
      ]
    };

    const mainFaction = factionsList[0];
    if (mainFaction && typeof mainFaction === "object") {
      const cId = `curr_${mainFaction.id}`;
      currencies[cId] = {
        id: cId,
        name: `Жетон фракции «${mainFaction.name}»`,
        code: makeCode(mainFaction.name, "TKN"),
        symbol: "💧",
        description: `Специальная расчётная валюта организации ${mainFaction.name}, обеспеченная чистыми ресурсами.`,
        baseRate: 2.0,
        denomination: "gem",
        issuingFactionId: mainFaction.id,
        issuingFactionName: mainFaction.name,
        rateHistory: [
          { timestamp: now - 86400000 * 4, rate: 1.8, eventNote: "Контроль над источниками ресурсов" },
          { timestamp: now, rate: 2.0, eventNote: "Дефицит очищенных припасов" }
        ]
      };
    }

    currencies["curr_prewar_dollar"] = {
      id: "curr_prewar_dollar",
      name: "Довоенные банкноты",
      code: "PBUX",
      symbol: "$",
      description: "Редкие неповрежденные бумажные купюры Старого Мира, ценимые коллекционерами и торговцами реликвиями.",
      baseRate: 4.5,
      denomination: "paper",
      rateHistory: [
        { timestamp: now - 86400000 * 4, rate: 4.5, eventNote: "Антикварный рынок" }
      ]
    };
  } else if (isModern) {
    // Modern Real-world style
    currencies["curr_ruble"] = {
      id: "curr_ruble",
      name: "Рубль",
      code: "RUB",
      symbol: "₽",
      description: "Официальная государственная валюта, выпускаемая Центральным Банком.",
      baseRate: 1.0,
      isPrimary: true,
      denomination: "paper",
      rateHistory: [
        { timestamp: now - 86400000 * 4, rate: 1.0, eventNote: "Базовая учётная ставка" }
      ]
    };
    currencies["curr_dollar"] = {
      id: "curr_dollar",
      name: "Доллар",
      code: "USD",
      symbol: "$",
      description: "Международная резервная валюта зарубежных банков.",
      baseRate: 1.8,
      denomination: "paper",
      rateHistory: [
        { timestamp: now - 86400000 * 4, rate: 1.75, eventNote: "Торги валютной биржи" },
        { timestamp: now, rate: 1.80, eventNote: "Колебание импортного спроса" }
      ]
    };
    currencies["curr_euro"] = {
      id: "curr_euro",
      name: "Евро",
      code: "EUR",
      symbol: "€",
      description: "Европейская валюта межнационального торгового союза.",
      baseRate: 2.0,
      denomination: "paper",
      rateHistory: [
        { timestamp: now - 86400000 * 4, rate: 1.95, eventNote: "Банковская ставка" },
        { timestamp: now, rate: 2.0, eventNote: "Рост торгового оборота" }
      ]
    };
  } else {
    // Dynamic Fantasy World: Currencies generated strictly for existing factions
    let isPrimaryAssigned = false;

    // 1. Generate currencies for existing factions that issue money
    factionsList.forEach((fVal, idx) => {
      if (!fVal || typeof fVal !== "object") return;
      const fName = fVal.name;
      const fId = fVal.id || `faction_${idx}`;
      const fDesc = (fVal.description || "").toLowerCase();

      // Skip wild beasts / mindless monsters that do not issue currency
      if (/(?:дикие звери|нежить|монстры|чудовища|культ безумия|рой)/i.test(fName + " " + fDesc)) {
        return;
      }

      const cId = `curr_${fId}`;
      const isFirst = !isPrimaryAssigned;
      const code = makeCode(fName, `FC${idx + 1}`);

      // Pick thematic symbols and names
      let currencyName = `Золотая крона (${fName})`;
      let symbol = "⛁";
      let baseRate = 1.0;

      if (/(?:орден|храм|инквизиц|паладин|церков|жрец)/i.test(fName + " " + fDesc)) {
        currencyName = `Священный серебряный талер (${fName})`;
        symbol = "✝";
        baseRate = 1.35;
      } else if (/(?:гильди|торгов|купец|лига|банк)/i.test(fName + " " + fDesc)) {
        currencyName = `Торговый золотой дукат (${fName})`;
        symbol = "◈";
        baseRate = 1.85;
      } else if (/(?:королевств|импери|княжеств|держав|трон|династи)/i.test(fName + " " + fDesc)) {
        currencyName = `Имперский золотой соверен (${fName})`;
        symbol = "👑";
        baseRate = 1.5;
      } else if (/(?:север|клан|дружин|воин|варвар)/i.test(fName + " " + fDesc)) {
        currencyName = `Северная кованая марка (${fName})`;
        symbol = "ᚲ";
        baseRate = 1.15;
      } else if (/(?:маг|академи|чародей|башня|эзотерик)/i.test(fName + " " + fDesc)) {
        currencyName = `Астральный кристалл-шард (${fName})`;
        symbol = "✦";
        baseRate = 2.4;
      }

      currencies[cId] = {
        id: cId,
        name: currencyName,
        code,
        symbol,
        description: `Официальная валюта фракции «${fName}». Чеканится под строгим контролем казны фракции.`,
        baseRate: isFirst ? 1.0 : baseRate,
        isPrimary: isFirst,
        denomination: "gold",
        issuingFactionId: fId,
        issuingFactionName: fName,
        rateHistory: [
          { timestamp: now - 86400000 * 5, rate: isFirst ? 1.0 : Math.round((baseRate - 0.1) * 100) / 100, eventNote: "Учреждение монетного двора" },
          { timestamp: now, rate: isFirst ? 1.0 : baseRate, eventNote: "Текущий курс на бирже" }
        ]
      };

      if (isFirst) isPrimaryAssigned = true;
    });

    // 2. If no factions existed or only one, guarantee a universal Imperial Crown
    if (Object.keys(currencies).length === 0) {
      currencies["curr_imperial_gold"] = {
        id: "curr_imperial_gold",
        name: "Имперская золотая крона",
        code: "CRN",
        symbol: "⛁",
        description: "Тяжелая золотая монета с чеканным гербом. Общепринятый эталон расчетов.",
        baseRate: 1.0,
        isPrimary: true,
        denomination: "gold",
        issuingFactionName: "Имперский Монетный Двор",
        rateHistory: [
          { timestamp: now - 86400000 * 4, rate: 1.0, eventNote: "Официальный королевский указ" }
        ]
      };
      isPrimaryAssigned = true;
    }

    // 3. Add Common Copper Penny for small everyday transactions
    currencies["curr_copper_penny"] = {
      id: "curr_copper_penny",
      name: "Медный грош простолюдинов",
      code: "PEN",
      symbol: "¤",
      description: "Разменная медная монета для покупки хлеба, выпивки в тавернах и уплаты мелких пошлин.",
      baseRate: 0.1,
      denomination: "copper",
      rateHistory: [
        { timestamp: now - 86400000 * 4, rate: 0.1, eventNote: "Бытовой повседневный расчёт" }
      ]
    };
  }

  return currencies;
}

/**
 * Initializes and calculates standard commodity basket with multi-currency pricing.
 */
export function initializeCommodities(currencies: Record<string, Currency>): Record<string, MarketCommodity> {
  const result: Record<string, MarketCommodity> = {};

  for (const template of DEFAULT_COMMODITIES) {
    const currentAveragePrice: Record<string, number> = {};
    
    for (const [currId, curr] of Object.entries(currencies)) {
      // Commodity Price = Base RSU / Currency Base Rate
      // (If a currency has high baseRate e.g. 2.0 RSU, it takes FEWER coins to buy the commodity)
      const coinCost = Math.max(1, Math.round((template.standardPriceRSU / (curr.baseRate || 1.0)) * 10) / 10);
      currentAveragePrice[currId] = coinCost;
    }

    result[template.id] = {
      ...template,
      currentAveragePrice
    };
  }

  return result;
}

/**
 * Generates initial shops and banks for world locations and guarantees living NPC characters.
 */
export function generateInitialShops(state: GameState, currencies: Record<string, Currency>): Record<string, Shop> {
  const shops: Record<string, Shop> = {};
  const locationsList = Object.values(state.locations || {});
  const charactersList = Object.values(state.characters || {});
  const primaryCurrId = Object.keys(currencies).find(k => currencies[k].isPrimary) || Object.keys(currencies)[0] || "curr_imperial_gold";
  const allCurrIds = Object.keys(currencies);

  if (locationsList.length === 0) return shops;

  // 1. Blacksmith / Weapon Shop
  const townLoc = locationsList[0];
  let smithNpc = charactersList.find(c => !c.isCompanion && c.locationId === townLoc.id && /кузнец|smith|оружейник|мастер/i.test(c.name + " " + (c.description || "")));
  
  if (!smithNpc) {
    const smithId = `char_smith_${townLoc.id}`;
    smithNpc = {
      id: smithId,
      name: "Кузнец Торвальд",
      description: "Крепкий широкоплечий мастер с огрубевшими от горна руками и цепким взглядом. Знает цену доброму железу.",
      personalityArchetype: "Суровый мастер-ремесленник",
      archetype: "Кузнец",
      dialogueStyle: "Немногословный, прямолинейный, уважает силу и честное слово.",
      personality: "Честный, строгий к качеству стали, терпеть не может пустозвонов.",
      stats: { hp: 120, maxHp: 120, strength: 16, endurance: 15, charisma: 10, agility: 11, intelligence: 12 },
      statuses: ["Здоров"],
      contextMemory: "Встречает путников звоном молота и придирчиво оценивает их экипировку.",
      locationId: townLoc.id,
      relationshipLevel: 0,
      relationshipStatus: "Нейтральный",
      relationshipScales: { trust: 10, affection: 0, respect: 20, hostility: 0 },
      wallet: { [primaryCurrId]: 350 }
    };
    state.characters[smithId] = smithNpc;
  }

  const smithShopId = `shop_blacksmith_${townLoc.id}`;
  shops[smithShopId] = {
    id: smithShopId,
    name: "Кузнечная лавка «Стальное Горнило»",
    type: "blacksmith",
    locationId: townLoc.id,
    ownerCharacterId: smithNpc.id,
    ownerName: smithNpc.name,
    description: "В воздухе стоит терпкий запах раскалённого железа и древесного угля. На стенах висят мечи, кольчуги и щиты добротной ковки.",
    primaryCurrencyId: primaryCurrId,
    acceptedCurrencyIds: allCurrIds,
    haggleDifficulty: 13,
    merchantPurse: {
      [primaryCurrId]: 350,
      ...(allCurrIds[1] ? { [allCurrIds[1]]: 40 } : {})
    },
    inventory: [
      {
        itemId: "item_sword_iron",
        item: {
          id: "item_sword_iron",
          name: "Закаленный стальной меч",
          type: "weapon",
          equipSlot: "mainHand",
          statModifiers: { attack: 14, strength: 1 },
          description: "Длинный клинок с гравировкой кузнечного клейма. Острый и надежный.",
          value: 25
        },
        priceInPrimaryCurrency: 25,
        stockQuantity: 3
      },
      {
        itemId: "item_chainmail_hauberk",
        item: {
          id: "item_chainmail_hauberk",
          name: "Кольчужный хауберк",
          type: "armor",
          equipSlot: "chest",
          statModifiers: { armor: 16, agility: -1 },
          description: "Плотное плетение из двойных стальных колец с подшитой кожаной подкладкой.",
          value: 65
        },
        priceInPrimaryCurrency: 65,
        stockQuantity: 2
      },
      {
        itemId: "item_steel_shield",
        item: {
          id: "item_steel_shield",
          name: "Круглый кованый щит",
          type: "armor",
          equipSlot: "offHand",
          statModifiers: { armor: 10, block: 25 },
          description: "Обитый железом щит с прочной центральной умбоной.",
          value: 20
        },
        priceInPrimaryCurrency: 20,
        stockQuantity: 4
      }
    ]
  };

  // 2. Apothecary / Herbalist / General Wares
  const secondLoc = locationsList[1] || townLoc;
  let herbalNpc = charactersList.find(c => !c.isCompanion && c.locationId === secondLoc.id && /травниц|аптека|алхимик|лекар/i.test(c.name + " " + (c.description || "")));

  if (!herbalNpc) {
    const herbalId = `char_apothecary_${secondLoc.id}`;
    herbalNpc = {
      id: herbalId,
      name: "Травница Элеонора",
      description: "Внимательная травница в расшитом фартуке с пучками сушёной полыни и вереска на поясе. Прекрасно разбирается в ядах и противоядиях.",
      personalityArchetype: "Мудрая знахарка",
      archetype: "Алхимик",
      dialogueStyle: "Мягкий, вкрадчивый голос с ароматом мяты и лаванды.",
      personality: "Сострадательная, но расчетливая в цене редких трав.",
      stats: { hp: 90, maxHp: 90, intelligence: 15, wisdom: 16, charisma: 14, strength: 8, endurance: 10 },
      statuses: ["Здорова"],
      contextMemory: "Перебирает сухие травы и готова предложить целебные настои раненым путникам.",
      locationId: secondLoc.id,
      relationshipLevel: 0,
      relationshipStatus: "Нейтральный",
      relationshipScales: { trust: 15, affection: 5, respect: 15, hostility: 0 },
      wallet: { [primaryCurrId]: 220 }
    };
    state.characters[herbalId] = herbalNpc;
  }

  const herbalShopId = `shop_apothecary_${secondLoc.id}`;
  shops[herbalShopId] = {
    id: herbalShopId,
    name: "Травяная лавка и аптека «Зелёный Лист»",
    type: "apothecary",
    locationId: secondLoc.id,
    ownerCharacterId: herbalNpc.id,
    ownerName: herbalNpc.name,
    description: "Уютная лавка, пропахшая сушёной лавандой, можжевельником и целебными настойками во флаконах из цветного стекла.",
    primaryCurrencyId: primaryCurrId,
    acceptedCurrencyIds: allCurrIds,
    haggleDifficulty: 12,
    merchantPurse: {
      [primaryCurrId]: 220
    },
    inventory: [
      {
        itemId: "item_potion_healing",
        item: {
          id: "item_potion_healing",
          name: "Малое целебное зелье",
          type: "consumable",
          effects: { hp: 35 },
          description: "Восстанавливает 35 единиц здоровья при употреблении.",
          value: 15
        },
        priceInPrimaryCurrency: 15,
        stockQuantity: 6
      },
      {
        itemId: "item_ration_pack",
        item: {
          id: "item_ration_pack",
          name: "Пакет походных припасов",
          type: "consumable",
          effects: { stamina: 30 },
          description: "Сытная пища для дальних странствий.",
          value: 3
        },
        priceInPrimaryCurrency: 3,
        stockQuantity: 10
      },
      {
        itemId: "item_herbal_antidote",
        item: {
          id: "item_herbal_antidote",
          name: "Травяной антидот",
          type: "consumable",
          description: "Нейтрализует яды змей, пауков и испорченной пищи.",
          value: 18
        },
        priceInPrimaryCurrency: 18,
        stockQuantity: 4
      }
    ]
  };

  // 3. Bank / Money Changer House
  let bankerNpc = charactersList.find(c => !c.isCompanion && /банк|менял|казначей|банкир/i.test(c.name + " " + (c.description || "")));
  if (!bankerNpc) {
    const bankId = `char_banker_${townLoc.id}`;
    bankerNpc = {
      id: bankId,
      name: "Главный меняла Альбрехт",
      description: "Педантичный финансист в бархатном камзоле с золотой цепочкой и моноклем. Знает точные курсы всех монет королевства.",
      personalityArchetype: "Педантичный банкир",
      archetype: "Финансист",
      dialogueStyle: "Деловой, учтивый, оперирует процентами и векселями.",
      personality: "Пунктуальный, неподкупный, уважает точные расчеты.",
      stats: { hp: 85, maxHp: 85, intelligence: 17, charisma: 13, wisdom: 15, strength: 7, endurance: 9 },
      statuses: ["Здоров"],
      contextMemory: "Сверяет бухгалтерские гроссбухи и взвешивает монеты на латунных весах.",
      locationId: townLoc.id,
      relationshipLevel: 0,
      relationshipStatus: "Нейтральный",
      relationshipScales: { trust: 20, affection: 0, respect: 10, hostility: 0 },
      wallet: { [primaryCurrId]: 1500 }
    };
    state.characters[bankId] = bankerNpc;
  }

  const bankShopId = `shop_bank_${townLoc.id}`;
  shops[bankShopId] = {
    id: bankShopId,
    name: "Банкирский дом и меняльная контора «Золотой Вексель»",
    type: "bank",
    locationId: townLoc.id,
    ownerCharacterId: bankerNpc.id,
    ownerName: bankerNpc.name,
    description: "Охраняемое каменное здание с коваными решётками, точнейшими весами для взвешивания монет и книгами учёта курсов валют.",
    primaryCurrencyId: primaryCurrId,
    acceptedCurrencyIds: allCurrIds,
    haggleDifficulty: 16,
    bankCommissionPercent: 4.0, // 4% standard commission
    merchantPurse: {
      [primaryCurrId]: 1500,
      ...(allCurrIds[1] ? { [allCurrIds[1]]: 500 } : {}),
      ...(allCurrIds[2] ? { [allCurrIds[2]]: 300 } : {})
    },
    inventory: [
      {
        itemId: "item_banker_promissory_note",
        item: {
          id: "item_banker_promissory_note",
          name: "Именной депозитный вексель на 100 крон",
          type: "misc",
          description: "Официальная ценная бумага Банка, удостоверяющая вклад на 100 золотых крон.",
          value: 100
        },
        priceInPrimaryCurrency: 100,
        stockQuantity: 5
      }
    ]
  };

  // Ensure locations have shopIds array registered
  if (!townLoc.shopIds) townLoc.shopIds = [];
  if (!townLoc.shopIds.includes(smithShopId)) townLoc.shopIds.push(smithShopId);
  if (!townLoc.shopIds.includes(bankShopId)) townLoc.shopIds.push(bankShopId);

  if (!secondLoc.shopIds) secondLoc.shopIds = [];
  if (!secondLoc.shopIds.includes(herbalShopId)) secondLoc.shopIds.push(herbalShopId);

  return shops;
}

/**
 * Ensures a complete, relational economic ecosystem exists in the GameState.
 * If missing, algorithmically initializes currencies, benchmark commodities, shops, purses, and links.
 */
export function ensureWorldEconomy(state: GameState): GameState {
  if (!state) return state;

  const next: GameState = JSON.parse(JSON.stringify(state));

  // If economy already populated and valid, ensure backward compatibility fields
  if (next.economy && Object.keys(next.economy.currencies || {}).length > 0) {
    // Ensure commodities exist
    if (!next.economy.standardCommodities || Object.keys(next.economy.standardCommodities).length === 0) {
      next.economy.standardCommodities = initializeCommodities(next.economy.currencies);
    }
    // Ensure player has a wallet
    if (!next.player.wallet || Object.keys(next.player.wallet).length === 0) {
      const primaryKey = Object.keys(next.economy.currencies).find(k => next.economy!.currencies[k].isPrimary) || Object.keys(next.economy.currencies)[0];
      next.player.wallet = { [primaryKey]: 50 };
    }
    return next;
  }

  // Generate fresh economy
  const currencies = generateCurrenciesForWorld(next);
  const commodities = initializeCommodities(currencies);
  const shops = generateInitialShops(next, currencies);
  const primaryCurrId = Object.keys(currencies).find(k => currencies[k].isPrimary) || Object.keys(currencies)[0];

  const economy: WorldEconomy = {
    baseReserveUnitName: "Стандартная золотая мера (RSU)",
    currencies,
    standardCommodities: commodities,
    shops,
    transactions: [],
    macroEvents: [
      {
        id: `macro_init_${Date.now()}`,
        title: "Формирование мировых торговых путей",
        description: "Установление первичных стандартов монетной чеканки и валютных паритетов.",
        trigger: "custom",
        affectedCurrencyIds: Object.keys(currencies),
        rateMultipliers: Object.fromEntries(Object.keys(currencies).map(cId => [cId, 1.0])),
        timestamp: Date.now() - 86400000 * 2,
        dateDisplay: "Начало эпохи"
      }
    ],
    lastRecalculationTimestamp: Date.now()
  };

  next.economy = economy;
  if (next.lore) {
    next.lore.economy = economy;
  }

  // Initialize Player Wallet
  if (!next.player.wallet || Object.keys(next.player.wallet).length === 0) {
    const currKeys = Object.keys(currencies);
    next.player.wallet = {
      [primaryCurrId]: 75,
      ...(currKeys[1] ? { [currKeys[1]]: 15 } : {})
    };
    next.player.primaryCurrencyId = primaryCurrId;
  }

  // Assign shop IDs to their respective locations
  Object.values(shops).forEach(shop => {
    if (next.locations[shop.locationId]) {
      const loc = next.locations[shop.locationId];
      if (!loc.shopIds) loc.shopIds = [];
      if (!loc.shopIds.includes(shop.id)) {
        loc.shopIds.push(shop.id);
      }
    }
  });

  // Ensure key NPCs have modest purses
  Object.values(next.characters || {}).forEach(char => {
    if (!char.wallet || Object.keys(char.wallet).length === 0) {
      char.wallet = {
        [primaryCurrId]: char.isCompanion ? 20 : (Math.floor(Math.random() * 30) + 5)
      };
    }
  });

  // Re-align shops and NPCs to dedicated establishment locations if they exist
  alignShopsAndNpcsToSpecificLocations(next);

  return next;
}

/**
 * STRICT LOCATION REALIGNMENT GUARANTEE:
 * Re-aligns shops and establishment-owner NPCs so that blacksmiths, banks, apothecaries, taverns
 * are NEVER mistakenly attached to Gates/Streets when dedicated establishment locations exist.
 */
export function alignShopsAndNpcsToSpecificLocations(state: GameState): GameState {
  if (!state || !state.locations || !state.economy || !state.economy.shops) return state;

  const locations = Object.values(state.locations);
  const shops = Object.values(state.economy.shops);
  const characters = state.characters || {};

  shops.forEach(shop => {
    let targetLoc: Location | null = null;
    const shopType = (shop.type || "").toLowerCase();
    const shopName = (shop.name || "").toLowerCase();

    // 1. Blacksmith / Forge Shop
    if (shopType === "blacksmith" || shopName.includes("кузн") || shopName.includes("оружейн") || shopName.includes("коваль")) {
      targetLoc = locations.find(l => {
        const lName = (l.name || "").toLowerCase();
        return (lName.includes("кузниц") || lName.includes("кузнечн") || lName.includes("коваль") || lName.includes("плавиль")) && !lName.includes("ворота");
      }) || null;
    }
    // 2. Bank / Money Changer House
    else if (shopType === "bank" || shopName.includes("банк") || shopName.includes("менял")) {
      targetLoc = locations.find(l => {
        const lName = (l.name || "").toLowerCase();
        return (lName.includes("банк") || lName.includes("меняльн") || lName.includes("казначей")) && !lName.includes("ворота");
      }) || null;
    }
    // 3. Apothecary / Herbalist
    else if (shopType === "apothecary" || shopName.includes("трав") || shopName.includes("аптек") || shopName.includes("алхим")) {
      targetLoc = locations.find(l => {
        const lName = (l.name || "").toLowerCase();
        return (lName.includes("травя") || lName.includes("аптек") || lName.includes("алхим") || lName.includes("зель")) && !lName.includes("ворота");
      }) || null;
    }
    // 4. Tavern / Inn
    else if (shopType === "tavern_inn" || shopName.includes("таверн") || shopName.includes("трактир") || shopName.includes("постоялый")) {
      targetLoc = locations.find(l => {
        const lName = (l.name || "").toLowerCase();
        return (lName.includes("таверн") || lName.includes("трактир") || lName.includes("постоялый")) && !lName.includes("ворота");
      }) || null;
    }

    if (targetLoc && targetLoc.id !== shop.locationId) {
      const oldLocId = shop.locationId;
      console.warn(`🔄 [SHOP REALIGNMENT] Moving shop "${shop.name}" from location "${state.locations[oldLocId]?.name || oldLocId}" -> dedicated establishment location "${targetLoc.name}" (${targetLoc.id}).`);

      // Remove shopId from old location's shopIds array
      if (state.locations[oldLocId] && Array.isArray(state.locations[oldLocId].shopIds)) {
        state.locations[oldLocId].shopIds = state.locations[oldLocId].shopIds!.filter(id => id !== shop.id);
      }

      // Assign shop to target location
      shop.locationId = targetLoc.id;
      if (!targetLoc.shopIds) targetLoc.shopIds = [];
      if (!targetLoc.shopIds.includes(shop.id)) {
        targetLoc.shopIds.push(shop.id);
      }
      targetLoc.isCommercialEstablishment = true;

      // Re-align owner NPC
      if (shop.ownerCharacterId && characters[shop.ownerCharacterId]) {
        const ownerNpc = characters[shop.ownerCharacterId];
        ownerNpc.locationId = targetLoc.id;
        ownerNpc.shopLocationId = targetLoc.id;
        ownerNpc.isStreetVendor = false;
        targetLoc.ownerCharacterId = ownerNpc.id;
      }
    }
  });

  return state;
}

/**
 * Calculates item price in a specific currency, applying shop margins and haggle discounts.
 */
export function calculateItemPrice(
  item: Item | MarketCommodity | { value?: number; standardPriceRSU?: number },
  currency: Currency,
  shop?: Shop | null,
  isSelling: boolean = false,
  customDiscountPercent: number = 0
): number {
  const baseValueRSU = (item as any).standardPriceRSU ?? ((item as any).value || 10);
  const currencyRate = currency.baseRate || 1.0;
  
  // Base cost in this currency
  let costInCurrency = baseValueRSU / currencyRate;

  if (isSelling) {
    // Player is selling to merchant -> baseline 50% wholesale appraisal value
    costInCurrency *= 0.55;
    // If player negotiated a successful haggle bonus:
    const discount = (shop?.haggleStatus?.success ? shop.haggleStatus.discountPercent : 0) + customDiscountPercent;
    if (discount > 0) {
      costInCurrency *= (1 + discount / 100);
    }
  } else {
    // Player is buying from shop -> apply haggle discount if any
    const discount = (shop?.haggleStatus?.success ? shop.haggleStatus.discountPercent : 0) + customDiscountPercent;
    if (discount > 0) {
      costInCurrency *= (1 - discount / 100);
    }
  }

  return Math.max(1, Math.round(costInCurrency * 10) / 10);
}

/**
 * Buys an item from a shop for the player.
 */
export function executeBuyItem(
  state: GameState,
  shopId: string,
  itemId: string,
  currencyId: string,
  quantity: number = 1
): { success: boolean; message: string; nextState: GameState } {
  const next: GameState = JSON.parse(JSON.stringify(state));
  if (!next.economy || !next.economy.shops[shopId]) {
    return { success: false, message: "Лавка не найдена.", nextState: state };
  }

  const shop = next.economy.shops[shopId];
  const currency = next.economy.currencies[currencyId];
  if (!currency) {
    return { success: false, message: "Выбранная валюта не поддерживается.", nextState: state };
  }

  const invEntry = shop.inventory.find(inv => inv.itemId === itemId);
  if (!invEntry || invEntry.stockQuantity < quantity) {
    return { success: false, message: "Этого товара нет в наличии в требуемом количестве.", nextState: state };
  }

  const unitPrice = calculateItemPrice(invEntry.item, currency, shop, false);
  const totalPrice = Math.round(unitPrice * quantity);

  // Check player wallet
  const playerBalance = next.player.wallet?.[currencyId] || 0;
  if (playerBalance < totalPrice) {
    return { 
      success: false, 
      message: `Недостаточно средств. Требуется: ${totalPrice} ${currency.symbol} (${currency.name}), у вас имеется: ${playerBalance} ${currency.symbol}.`, 
      nextState: state 
    };
  }

  // Deduct from player wallet
  next.player.wallet = next.player.wallet || {};
  next.player.wallet[currencyId] = playerBalance - totalPrice;

  // Add to merchant purse
  shop.merchantPurse[currencyId] = (shop.merchantPurse[currencyId] || 0) + totalPrice;

  // Reduce shop stock
  invEntry.stockQuantity -= quantity;
  if (invEntry.stockQuantity <= 0) {
    shop.inventory = shop.inventory.filter(i => i.itemId !== itemId);
  }

  // Add item to player inventory
  const boughtItem: Item = {
    ...invEntry.item,
    id: `item_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    quantity: quantity,
    ownerId: next.player.id
  };
  next.items[boughtItem.id] = boughtItem;

  // Log transaction
  const tx: EconomicTransaction = {
    id: `tx_buy_${Date.now()}`,
    timestamp: Date.now(),
    type: "buy",
    shopId: shop.id,
    merchantName: shop.ownerName,
    characterId: next.player.id,
    fromCurrencyId: currencyId,
    amountPaid: totalPrice,
    amountReceived: 0,
    itemId: boughtItem.id,
    itemName: boughtItem.name,
    quantity,
    locationId: shop.locationId,
    locationName: next.locations[shop.locationId]?.name || "Лавка",
    note: `Покупка «${boughtItem.name}» (x${quantity}) за ${totalPrice} ${currency.code}`
  };

  next.economy.transactions.unshift(tx);

  // Record narrative history log
  next.history.push({
    role: "system",
    speakerName: "Торговля",
    content: `💰 Вы приобрели **«${boughtItem.name}»** (x${quantity}) у ${shop.ownerName} за **${totalPrice} ${currency.symbol} (${currency.name})**.`,
    timestamp: Date.now(),
    locationName: next.locations[shop.locationId]?.name
  });

  return {
    success: true,
    message: `Вы успешно приобрели «${boughtItem.name}» (x${quantity}) за ${totalPrice} ${currency.symbol}.`,
    nextState: next
  };
}

/**
 * Sells an item from player's inventory to a shop.
 */
export function executeSellItem(
  state: GameState,
  shopId: string,
  itemId: string,
  currencyId: string,
  quantity: number = 1
): { success: boolean; message: string; nextState: GameState } {
  const next: GameState = JSON.parse(JSON.stringify(state));
  if (!next.economy || !next.economy.shops[shopId]) {
    return { success: false, message: "Лавка не найдена.", nextState: state };
  }

  const shop = next.economy.shops[shopId];
  const currency = next.economy.currencies[currencyId];
  if (!currency) {
    return { success: false, message: "Выбранная валюта не поддерживается.", nextState: state };
  }

  const playerItem = next.items[itemId];
  if (!playerItem) {
    return { success: false, message: "Предмет не найден в вашем инвентаре.", nextState: state };
  }

  if (playerItem.isEquipped) {
    return { success: false, message: "Сначала снимите экипированный предмет, чтобы продать его.", nextState: state };
  }

  const unitSellPrice = calculateItemPrice(playerItem, currency, shop, true);
  const totalSellPrice = Math.round(unitSellPrice * quantity);

  // Check merchant purse capacity
  const merchantFunds = shop.merchantPurse[currencyId] || 0;
  if (merchantFunds < totalSellPrice) {
    return { 
      success: false, 
      message: `У торговца недостаточно монет этой валюты (в кассе лишь ${merchantFunds} ${currency.symbol}).`, 
      nextState: state 
    };
  }

  // Deduct/reduce from player inventory
  if ((playerItem.quantity || 1) > quantity) {
    playerItem.quantity = (playerItem.quantity || 1) - quantity;
  } else {
    delete next.items[itemId];
  }

  // Add money to player wallet
  next.player.wallet = next.player.wallet || {};
  next.player.wallet[currencyId] = (next.player.wallet[currencyId] || 0) + totalSellPrice;

  // Deduct from merchant purse
  shop.merchantPurse[currencyId] = merchantFunds - totalSellPrice;

  // Add item to shop inventory
  const existingShopItem = shop.inventory.find(i => i.item.name === playerItem.name);
  if (existingShopItem) {
    existingShopItem.stockQuantity += quantity;
  } else {
    shop.inventory.push({
      itemId: `shop_item_${Date.now()}`,
      item: { ...playerItem, isEquipped: false, ownerId: undefined },
      priceInPrimaryCurrency: Math.round(calculateItemPrice(playerItem, next.economy.currencies[shop.primaryCurrencyId] || currency, shop, false)),
      stockQuantity: quantity
    });
  }

  // Log transaction
  const tx: EconomicTransaction = {
    id: `tx_sell_${Date.now()}`,
    timestamp: Date.now(),
    type: "sell",
    shopId: shop.id,
    merchantName: shop.ownerName,
    characterId: next.player.id,
    toCurrencyId: currencyId,
    amountPaid: 0,
    amountReceived: totalSellPrice,
    itemId: playerItem.id,
    itemName: playerItem.name,
    quantity,
    locationId: shop.locationId,
    locationName: next.locations[shop.locationId]?.name || "Лавка",
    note: `Продажа «${playerItem.name}» (x${quantity}) за ${totalSellPrice} ${currency.code}`
  };
  next.economy.transactions.unshift(tx);

  next.history.push({
    role: "system",
    speakerName: "Торговля",
    content: `💰 Вы продали **«${playerItem.name}»** (x${quantity}) торговцу ${shop.ownerName} за **${totalSellPrice} ${currency.symbol} (${currency.name})**.`,
    timestamp: Date.now(),
    locationName: next.locations[shop.locationId]?.name
  });

  return {
    success: true,
    message: `Вы продали «${playerItem.name}» за ${totalSellPrice} ${currency.symbol}.`,
    nextState: next
  };
}

/**
 * Exchanges currency in a bank or money-changer stall with commission.
 */
export function executeCurrencyExchange(
  state: GameState,
  bankShopId: string | null,
  fromCurrencyId: string,
  toCurrencyId: string,
  amountToExchange: number
): { success: boolean; message: string; nextState: GameState; amountReceived: number; feeAmount: number } {
  const next: GameState = JSON.parse(JSON.stringify(state));
  if (!next.economy) {
    return { success: false, message: "Экономика не инициализирована.", nextState: state, amountReceived: 0, feeAmount: 0 };
  }

  const fromCurr = next.economy.currencies[fromCurrencyId];
  const toCurr = next.economy.currencies[toCurrencyId];

  if (!fromCurr || !toCurr) {
    return { success: false, message: "Некорректная пара валют для обмена.", nextState: state, amountReceived: 0, feeAmount: 0 };
  }

  if (amountToExchange <= 0) {
    return { success: false, message: "Сумма для обмена должна быть больше нуля.", nextState: state, amountReceived: 0, feeAmount: 0 };
  }

  const playerBalance = next.player.wallet?.[fromCurrencyId] || 0;
  if (playerBalance < amountToExchange) {
    return { success: false, message: `У вас недостаточно ${fromCurr.name} (имеется: ${playerBalance} ${fromCurr.symbol}).`, nextState: state, amountReceived: 0, feeAmount: 0 };
  }

  // Calculate commission
  const shop = bankShopId ? next.economy.shops[bankShopId] : null;
  const commissionPercent = shop?.bankCommissionPercent ?? 5.0; // 5% default money changer commission

  // Calculation:
  // 1 fromCurr = fromCurr.baseRate RSU
  // Total RSU = amountToExchange * fromCurr.baseRate
  // Converted to toCurr = Total RSU / toCurr.baseRate
  const grossAmountInTarget = (amountToExchange * fromCurr.baseRate) / (toCurr.baseRate || 1.0);
  const feeAmount = Math.round((grossAmountInTarget * (commissionPercent / 100)) * 10) / 10;
  const netAmountReceived = Math.max(1, Math.floor(grossAmountInTarget - feeAmount));

  // Deduct from source currency
  next.player.wallet = next.player.wallet || {};
  next.player.wallet[fromCurrencyId] = playerBalance - amountToExchange;

  // Add to target currency
  next.player.wallet[toCurrencyId] = (next.player.wallet[toCurrencyId] || 0) + netAmountReceived;

  // If bank shop exists, add fee to bank purse
  if (shop) {
    shop.merchantPurse[fromCurrencyId] = (shop.merchantPurse[fromCurrencyId] || 0) + amountToExchange;
    if ((shop.merchantPurse[toCurrencyId] || 0) >= netAmountReceived) {
      shop.merchantPurse[toCurrencyId] -= netAmountReceived;
    }
  }

  // Log transaction
  const tx: EconomicTransaction = {
    id: `tx_exch_${Date.now()}`,
    timestamp: Date.now(),
    type: "exchange",
    shopId: shop?.id,
    merchantName: shop?.ownerName || "Меняльная контора",
    characterId: next.player.id,
    fromCurrencyId,
    toCurrencyId,
    amountPaid: amountToExchange,
    amountReceived: netAmountReceived,
    feeAmount,
    locationId: shop?.locationId || next.player.locationId,
    locationName: shop ? (next.locations[shop.locationId]?.name || "Банк") : "Меняла",
    note: `Конвертация ${amountToExchange} ${fromCurr.code} ➔ ${netAmountReceived} ${toCurr.code} (комиссия ${commissionPercent}%)`
  };
  next.economy.transactions.unshift(tx);

  next.history.push({
    role: "system",
    speakerName: "Банк и обмен валют",
    content: `🏦 Вы обменяли **${amountToExchange} ${fromCurr.symbol} (${fromCurr.name})** на **${netAmountReceived} ${toCurr.symbol} (${toCurr.name})** (комиссия банка составила: ${feeAmount} ${toCurr.symbol}).`,
    timestamp: Date.now(),
    locationName: shop ? next.locations[shop.locationId]?.name : undefined
  });

  return {
    success: true,
    message: `Успешный обмен: получено ${netAmountReceived} ${toCurr.symbol} (${toCurr.name}). Комиссия: ${feeAmount} ${toCurr.symbol}.`,
    nextState: next,
    amountReceived: netAmountReceived,
    feeAmount
  };
}

/**
 * Performs a D&D Barter / Haggle Check with d20 roll against shop DC.
 * Now updates the real living NPC Merchant's relationship stats (trust/respect/hostility)
 * and returns rich conversational dialogue responses.
 */
export function performHaggleCheck(
  state: GameState,
  shopId: string,
  approach: "persuasion" | "intimidation" | "deception",
  customSpeech?: string
): { 
  success: boolean; 
  roll: number; 
  total: number; 
  dc: number; 
  discount: number; 
  narrative: string; 
  npcDialogue: string;
  nextState: GameState 
} {
  const next: GameState = JSON.parse(JSON.stringify(state));
  if (!next.economy || !next.economy.shops[shopId]) {
    return { 
      success: false, 
      roll: 10, 
      total: 10, 
      dc: 14, 
      discount: 0, 
      narrative: "Лавка не найдена.", 
      npcDialogue: "Здесь никого нет.",
      nextState: state 
    };
  }

  const shop = next.economy.shops[shopId];
  const dc = shop.haggleDifficulty || 13;
  const owner = shop.ownerCharacterId && next.characters[shop.ownerCharacterId] 
    ? next.characters[shop.ownerCharacterId] 
    : undefined;

  // Derive stat bonus from player stats
  let statMod = 0;
  const stats = next.player.stats || {};
  if (approach === "persuasion") {
    statMod = Math.floor(((stats.charisma ?? stats.харизма ?? stats.diplomacy ?? 12) - 10) / 2);
  } else if (approach === "intimidation") {
    statMod = Math.floor(((stats.strength ?? stats.сила ?? stats.intimidation ?? 12) - 10) / 2);
  } else {
    statMod = Math.floor(((stats.cunning ?? stats.ловкость ?? stats.deception ?? 12) - 10) / 2);
  }

  // Bonus if player has positive relationship with merchant
  if (owner?.relationshipScales) {
    if (owner.relationshipScales.trust >= 25) statMod += 1;
    if (owner.relationshipScales.respect >= 25) statMod += 1;
  }

  // D20 Roll
  const roll = Math.floor(Math.random() * 20) + 1;
  const total = roll + statMod;
  const isCritSuccess = roll === 20;
  const isCritFail = roll === 1;
  const success = isCritSuccess || (!isCritFail && total >= dc);

  let discount = 0;
  let narrative = "";
  let npcDialogue = "";

  const ownerName = owner?.name || shop.ownerName;

  if (isCritSuccess) {
    discount = 25; // 25% crit discount
    narrative = `🎲 **Критический триумф (D20: 20 + ${statMod} = ${total} против СЛ ${dc})!**\nТорговец ${ownerName} искренне восхищён вашей дипломатичностью и делает максимальную королевскую скидку 25% на все товары и поднимает закупочные цены!`;
    npcDialogue = approach === "persuasion" 
      ? `«Ха! Сразу видно благородную душу и истинного ценителя мастерства! Для вас, уважаемый путник, я готов сделать лучшую скидку в городе — забирайте за четверть дешевле!»`
      : approach === "intimidation"
      ? `«П-понял вас... Спорить с таким внушительным воином себе дороже. Вот, берите с 25% скидкой, только давайте обойдёмся без лишнего шума...»`
      : `«Ох, ловко же вы подловили меня на слове! Признаю ваше непревзойдённое чутье на выгоду. Минус 25% — по рукам!»`;
    
    if (owner) {
      if (!owner.relationshipScales) owner.relationshipScales = { trust: 10, affection: 0, respect: 10, hostility: 0 };
      owner.relationshipScales.respect = Math.min(100, (owner.relationshipScales.respect || 0) + 15);
      owner.relationshipScales.trust = Math.min(100, (owner.relationshipScales.trust || 0) + 10);
      owner.relationshipLevel = Math.min(10, (owner.relationshipLevel || 0) + 1);
      owner.relationshipStatus = "Дружелюбный партнер";
    }
  } else if (success) {
    discount = 15; // 15% discount
    narrative = `🎲 **Успешный торг (D20: ${roll} + ${statMod} = ${total} против СЛ ${dc})!**\nВам удалось убедить торговца ${ownerName} снизить цены на 15% для вашей сделки.`;
    npcDialogue = approach === "persuasion" 
      ? `«Ваши доводы звучат вполне резонно. Раз уж вы заглянули именно в мою лавку, я уступлю 15%. С хорошим человеком приятно вести дела.»`
      : approach === "intimidation"
      ? `«Ладно-ладно, не нужно так давить. Сойдемся на 15% уступке, только не создавайте проблем у моего порога.»`
      : `«Хм, в ваших словах есть коммерческий смысл. Сделаю вам скидку в 15%, рассчитывая на будущие совместные сделки.»`;

    if (owner) {
      if (!owner.relationshipScales) owner.relationshipScales = { trust: 10, affection: 0, respect: 10, hostility: 0 };
      owner.relationshipScales.trust = Math.min(100, (owner.relationshipScales.trust || 0) + 5);
      owner.relationshipScales.respect = Math.min(100, (owner.relationshipScales.respect || 0) + 5);
    }
  } else if (isCritFail) {
    discount = 0;
    narrative = `🎲 **Критический провал (D20: 1 + ${statMod} = ${total} против СЛ ${dc})!**\nТорговец ${ownerName} глубоко оскорблён вашей попыткой манипуляции и наотрез отказывается уступать хоть монету!`;
    npcDialogue = `«Да как вы смеете?! Вы считаете меня простаком или вором?! Цены окончательные, и если вам что-то не нравится — дверь прямо за вашей спиной!»`;

    if (owner) {
      if (!owner.relationshipScales) owner.relationshipScales = { trust: 10, affection: 0, respect: 10, hostility: 0 };
      owner.relationshipScales.hostility = Math.min(100, (owner.relationshipScales.hostility || 0) + 10);
      owner.relationshipScales.trust = Math.max(0, (owner.relationshipScales.trust || 0) - 10);
      owner.relationshipStatus = "Недовольный";
    }
  } else {
    discount = 0;
    narrative = `🎲 **Неудача в торге (D20: ${roll} + ${statMod} = ${total} против СЛ ${dc})!**\nТорговец ${ownerName} вежливо, но твёрдо держится своего первоначального прейскуранта.`;
    npcDialogue = `«Я уважаю ваше желание сэкономить, путник, но налоги гильдии и затраты на сырье не оставляют мне права торговаться в убыток. Цены на витрине твёрдые.»`;
  }

  shop.haggleStatus = {
    attempted: true,
    success,
    discountPercent: discount,
    rollResult: `D20: ${roll} + ${statMod} = ${total} (DC ${dc})`
  };

  // Push user roleplay input if provided
  if (customSpeech) {
    next.history.push({
      role: "player",
      speakerName: next.player.name || "Герой",
      content: `[Торг / ${approach === "persuasion" ? "Убеждение" : approach === "intimidation" ? "Запугивание" : "Хитрость"}]: «${customSpeech}»`,
      timestamp: Date.now() - 1,
      locationName: next.locations[shop.locationId]?.name
    });
  }

  next.history.push({
    role: "character",
    speakerName: ownerName,
    content: `${npcDialogue}\n\n*${narrative}*`,
    timestamp: Date.now(),
    locationName: next.locations[shop.locationId]?.name
  });

  return {
    success,
    roll,
    total,
    dc,
    discount,
    narrative,
    npcDialogue,
    nextState: next
  };
}

/**
 * Triggers a macroeconomic event that shifts exchange rates and commodity indices.
 */
export function triggerMacroeconomicEvent(state: GameState, eventData: Partial<MacroeconomicEvent>): GameState {
  const next: GameState = JSON.parse(JSON.stringify(state));
  if (!next.economy) return state;

  const now = Date.now();
  const event: MacroeconomicEvent = {
    id: eventData.id || `macro_${now}`,
    title: eventData.title || "Экономический сдвиг",
    description: eventData.description || "Рыночные котировки и соотношение валют изменились под влиянием мировых событий.",
    trigger: eventData.trigger || "custom",
    affectedCurrencyIds: eventData.affectedCurrencyIds || Object.keys(next.economy.currencies),
    rateMultipliers: eventData.rateMultipliers || {},
    affectedCommodities: eventData.affectedCommodities || {},
    timestamp: now,
    dateDisplay: next.worldDate ? `${next.worldDate.day} ${next.worldDate.monthName}, ${next.worldDate.year} г.` : undefined
  };

  // Apply currency rate shifts
  for (const [currId, mult] of Object.entries(event.rateMultipliers)) {
    if (next.economy.currencies[currId]) {
      const curr = next.economy.currencies[currId];
      const oldRate = curr.baseRate;
      curr.baseRate = Math.max(0.01, Math.round(oldRate * mult * 100) / 100);
      curr.rateHistory.push({
        timestamp: now,
        rate: curr.baseRate,
        eventNote: event.title,
        dateDisplay: event.dateDisplay
      });
    }
  }

  // Recalculate commodity average prices in each currency
  for (const commodity of Object.values(next.economy.standardCommodities || {})) {
    if (event.affectedCommodities?.[commodity.id]) {
      commodity.standardPriceRSU = Math.round(commodity.standardPriceRSU * event.affectedCommodities[commodity.id] * 10) / 10;
      commodity.priceHistory.push({
        timestamp: now,
        priceRSU: commodity.standardPriceRSU,
        reason: event.title
      });
    }

    commodity.currentAveragePrice = {};
    for (const [currId, curr] of Object.entries(next.economy.currencies)) {
      commodity.currentAveragePrice[currId] = Math.max(1, Math.round((commodity.standardPriceRSU / (curr.baseRate || 1.0)) * 10) / 10);
    }
  }

  next.economy.macroEvents.unshift(event);
  next.economy.lastRecalculationTimestamp = now;

  return next;
}

/**
 * Formats a currency amount with symbol and code.
 */
export function formatCurrency(amount: number, currency?: Currency): string {
  if (!currency) return `${amount}`;
  const symbol = currency.symbol || "";
  const code = currency.code || "";
  return `${amount.toLocaleString("ru-RU")} ${symbol || code}`.trim();
}

/**
 * Calculates total player net worth in standard Reserve Units (RSU).
 */
export function getPlayerTotalNetWorthRSU(player: Player, currencies: Record<string, Currency>): number {
  if (!player.wallet) return 0;
  let totalRSU = 0;
  for (const [currId, amount] of Object.entries(player.wallet)) {
    const curr = currencies[currId];
    if (curr && amount > 0) {
      totalRSU += amount * (curr.baseRate || 1.0);
    }
  }
  return Math.round(totalRSU * 10) / 10;
}
